import { describe, expect, it, mock, beforeEach } from 'bun:test';
import { INGLESS_PLANS, inglessExpiry, inglessEventId, matchesInglessPayment, resolveInglessPlan } from '../server/src/ingless/plans';
import { addPlaybackRange, videoProgress } from '../server/src/ingless/analytics';
import { createAdminSession } from '../server/src/admin-session';
import type { Request,Response } from 'express';

describe('Ingless official plans',()=>{
  it('monthly is exactly US$67, 1 account and 30 days',()=>{expect(INGLESS_PLANS.monthly.price).toBe(67);expect(INGLESS_PLANS.monthly.currency).toBe('usd');expect(INGLESS_PLANS.monthly.accounts).toBe(1);expect(INGLESS_PLANS.monthly.days).toBe(30);expect(INGLESS_PLANS.monthly.recurring).toBe(true);});
  it('annual is exactly US$397, 4 accounts and 365 days',()=>{expect(INGLESS_PLANS.annual.price).toBe(397);expect(INGLESS_PLANS.annual.currency).toBe('usd');expect(INGLESS_PLANS.annual.accounts).toBe(4);expect(INGLESS_PLANS.annual.days).toBe(365);});
  it('has only the two requested plans and rejects lifetime',()=>{expect(Object.keys(INGLESS_PLANS)).toEqual(['monthly','annual']);expect(()=>resolveInglessPlan('lifetime')).toThrow();});
  it('renewals preserve remaining access days',()=>{expect(inglessExpiry('2027-01-08T00:00:00Z',30,Date.parse('2026-12-09T00:00:00Z'))).toBe('2027-02-07T00:00:00.000Z');});
  it('verifies amount, USD, paid status and product/order ownership',()=>{
    const valid={payment_status:'paid',currency:'usd',amount_total:6700,metadata:{product:'mro_ingless',order_id:'id'}};
    expect(matchesInglessPayment(valid,INGLESS_PLANS.monthly,'id')).toBe(true);
    for(const changed of [{currency:'eur'},{amount_total:1},{payment_status:'unpaid'},{metadata:{product:'mro_instagram_euro',order_id:'id'}}])expect(matchesInglessPayment({...valid,...changed},INGLESS_PLANS.monthly,'id')).toBe(false);
  });
  it('browser and server have one deterministic Purchase event id',()=>{expect(inglessEventId('in_payment')).toBe('ingless_in_payment');});
});
describe('Per-visitor video retention',()=>{
  it('does not count a seek across unwatched content or repeated playback twice',()=>{
    let ranges=addPlaybackRange([],0,10);ranges=addPlaybackRange(ranges,60,70);ranges=addPlaybackRange(ranges,0,10);
    const watched=ranges.reduce((n,r)=>n+r.end-r.start,0);
    expect(watched).toBe(20);expect(videoProgress(70,watched,100).percent).toBe(20);expect(videoProgress(70,watched,100).position).toBe(70);
  });
  it('bounds progress to the real duration and leaves missing duration at zero',()=>{expect(videoProgress(150,200,100)).toEqual({position:100,watched:100,percent:100});expect(videoProgress(0,0,0).percent).toBe(0);});
});
const id='11111111-1111-4111-8111-111111111111';
let sqlCalls:string[]=[],stripeFields:URLSearchParams|null=null;
let testOrder:Record<string,unknown>|null=null;
let transaction:((fn:(client:any)=>Promise<any>)=>Promise<any>)|null=null;
const adminQuery=mock(async(sql:string)=>{sqlCalls.push(sql);if(sql.startsWith('SELECT * FROM public.ingless_orders'))return testOrder?[testOrder]:[];if(sql.startsWith('SELECT id FROM public.mro_tool_users'))return [];if(sql.startsWith('INSERT INTO public.ingless_orders'))return [{id}];return [];});
mock.module('../server/src/db.js',()=>({adminQuery,withSession:mock(async(_session:unknown,fn:any)=>{if(transaction)return transaction(fn);throw new Error('Unexpected provisioning');}),SERVICE_SESSION:{role:'service_role',claims:null}}));
const {handleIngless}=await import('../server/src/ingless/api');
function request(body:unknown,token?:string){return {method:'POST',body:Buffer.from(JSON.stringify(body)),ip:'127.0.0.1',header:(name:string)=>name==='x-admin-token'?token:undefined} as unknown as Request;}
function response(){const value={status:200,body:null as any};const res={status:(status:number)=>{value.status=status;return res;},json:(body:unknown)=>{value.body=body;return res;}};return {res:res as unknown as Response,value};}
describe('Ingless native API isolation',()=>{
  beforeEach(()=>{sqlCalls=[];stripeFields=null;testOrder=null;transaction=null;});
  it('rejects unauthenticated analytics before querying private rows',async()=>{const r=response();await handleIngless(request({action:'stats'}),r.res);expect(r.value.status).toBe(401);expect(sqlCalls).toHaveLength(0);});
  it('rejects forged admin tokens',async()=>{const r=response();await handleIngless(request({action:'stats'},'forged'),r.res);expect(r.value.status).toBe(401);expect(sqlCalls).toHaveLength(0);});
  it('accepts the existing signed main admin session',async()=>{const r=response();await handleIngless(request({action:'stats'},createAdminSession('admin@example.test').token),r.res);expect(r.value.status).toBe(200);expect(sqlCalls.some(s=>s.includes('ingless_visits'))).toBe(true);expect(sqlCalls.some(s=>s.includes('euro_page_visits'))).toBe(false);});
  it('invalid plans cannot create orders or contact Stripe',async()=>{const r=response();await handleIngless(request({action:'checkout',plan:'lifetime',email:'buyer@example.test',username:'buyer'}),r.res);expect(r.value.status).toBe(400);expect(sqlCalls).toHaveLength(0);});
  it('forces monthly US$67 at Stripe despite a forged client amount',async()=>{
    const originalFetch=globalThis.fetch;const previousKey=process.env.STRIPE_SECRET_KEY;
    process.env.STRIPE_SECRET_KEY='test-only';
    globalThis.fetch=mock(async(_url:unknown,options:any)=>{stripeFields=new URLSearchParams(options.body);return new Response(JSON.stringify({id:'cs_test_checkout',url:'https://checkout.stripe.com/test'}),{status:200});}) as typeof fetch;
    try{const r=response();await handleIngless(request({action:'checkout',plan:'monthly',email:'buyer@example.test',username:'buyer',amount:1}),r.res);expect(r.value.status).toBe(200);const fields=stripeFields as URLSearchParams|null;expect(fields?.get('line_items[0][price_data][unit_amount]')).toBe('6700');expect(fields?.get('line_items[0][price_data][currency]')).toBe('usd');expect(fields?.get('mode')).toBe('subscription');expect(fields?.get('line_items[0][price_data][recurring][interval]')).toBe('month');expect(fields?.get('success_url')).toContain('/ingless?success=true');}
    finally{globalThis.fetch=originalFetch;if(previousKey)process.env.STRIPE_SECRET_KEY=previousKey;else delete process.env.STRIPE_SECRET_KEY;}
  });
  it('forces annual US$397 as a one-time USD payment',async()=>{
    const originalFetch=globalThis.fetch;const previousKey=process.env.STRIPE_SECRET_KEY;
    process.env.STRIPE_SECRET_KEY='test-only';
    globalThis.fetch=mock(async(_url:unknown,options:any)=>{stripeFields=new URLSearchParams(options.body);return new Response(JSON.stringify({id:'cs_test_checkout',url:'https://checkout.stripe.com/test'}),{status:200});}) as typeof fetch;
    try{const r=response();await handleIngless(request({action:'checkout',plan:'annual',email:'buyer@example.test',username:'buyer',amount:1}),r.res);expect(r.value.status).toBe(200);const fields=stripeFields as URLSearchParams|null;expect(fields?.get('line_items[0][price_data][unit_amount]')).toBe('39700');expect(fields?.get('mode')).toBe('payment');expect(fields?.get('line_items[0][price_data][currency]')).toBe('usd');expect(fields?.has('line_items[0][price_data][recurring][interval]')).toBe(false);}
    finally{globalThis.fetch=originalFetch;if(previousKey)process.env.STRIPE_SECRET_KEY=previousKey;else delete process.env.STRIPE_SECRET_KEY;}
  });
  it('paid annual checkout provisions four accounts once across repeated verification',async()=>{
    testOrder={id,email:'buyer@example.test',username:'buyer',plan_type:'annual',amount:397,stripe_session_id:'cs_test_checkout'};
    let payment:any=null,createdUsers=0,accounts=0;
    transaction=async(fn)=>fn({query:async(sql:string,values:any[])=>{
      if(sql.startsWith('SELECT * FROM public.ingless_payments'))return {rows:payment?[payment]:[]};
      if(sql.startsWith('SELECT id,email,source'))return {rows:[]};
      if(sql.startsWith('INSERT INTO public.mro_tool_users')){createdUsers++;accounts=values[3];}
      if(sql.startsWith('INSERT INTO public.ingless_payments')){payment={payment_key:values[0],order_id:values[1],meta_sent:true};return {rows:[payment]};}
      return {rows:[]};
    }});
    const originalFetch=globalThis.fetch,previousKey=process.env.STRIPE_SECRET_KEY;process.env.STRIPE_SECRET_KEY='test-only';
    globalThis.fetch=mock(async()=>new Response(JSON.stringify({payment_status:'paid',currency:'usd',amount_total:39700,payment_intent:'pi_test_payment',metadata:{product:'mro_ingless',order_id:id}}),{status:200})) as typeof fetch;
    try{for(let i=0;i<2;i++){const r=response();await handleIngless(request({action:'verify',session_id:'cs_test_checkout'}),r.res);expect(r.value.status).toBe(200);expect(r.value.body.status).toBe('completed');expect(r.value.body.event_id).toBe('ingless_pi_test_payment');}expect(createdUsers).toBe(1);expect(accounts).toBe(4);}
    finally{globalThis.fetch=originalFetch;if(previousKey)process.env.STRIPE_SECRET_KEY=previousKey;else delete process.env.STRIPE_SECRET_KEY;}
  });
});
