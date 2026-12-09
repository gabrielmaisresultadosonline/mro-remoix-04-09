import crypto from 'node:crypto';
import type { Request, Response } from 'express';
import { z } from 'zod';
import { adminQuery, withSession, SERVICE_SESSION } from '../db.js';
import { hasValidAdminSession } from '../admin-session.js';
import { INGLESS_PLANS, resolveInglessPlan, matchesInglessPayment, inglessEventId, inglessExpiry } from './plans.js';
import { videoProgress } from './analytics.js';

const uuid = z.string().uuid();
const videoUrl = z.string().max(1000).refine(v => !v || v.startsWith('/videos/') || /^https:\/\//.test(v), 'Use HTTPS or a video-server path');
const checkoutSchema = z.object({ email: z.string().trim().toLowerCase().email().max(254), username: z.string().regex(/^[a-z]{4,20}$/), phone: z.string().max(30).optional(), plan: z.enum(['monthly','annual']) });
const settingsSchema = z.object({ hero_video_url: videoUrl, hero_hls_url: videoUrl, content_video_url: videoUrl, content_hls_url: videoUrl });
const trackSchema = z.object({ visit_id: uuid, action: z.enum(['visit','heartbeat','video_progress']), slot: z.enum(['hero','content']).optional(), video_key: z.string().min(1).max(1000).optional(), position: z.number().min(0).max(86400).optional(), watched: z.number().min(0).max(86400).optional(), duration: z.number().positive().max(86400).optional() });
function bodyOf(req: Request) { try { return Buffer.isBuffer(req.body) ? JSON.parse(req.body.toString('utf8')) : req.body; } catch { return null; } }
function ipOf(req: Request) { return (req.header('cf-connecting-ip') || req.header('x-real-ip') || req.ip || '').replace(/^::ffff:/,'').slice(0,64); }
const geoCache = new Map<string,{ country: string | null; region: string | null; city: string | null; at: number }>();
async function geoOf(req: Request, ip: string) {
  const known = { country: req.header('cf-ipcountry')?.slice(0,64) || null, region: req.header('cf-region')?.slice(0,100) || null, city: req.header('cf-ipcity')?.slice(0,100) || null };
  if ((known.region && known.city) || !ip || /^(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|::1$|fc|fd|fe80:)/.test(ip)) return known;
  const cached = geoCache.get(ip);
  if (cached && Date.now()-cached.at < 86400000) return { ...cached, country: known.country || cached.country };
  try {
    const response = await fetch(`https://ipwho.is/${encodeURIComponent(ip)}`, { signal: AbortSignal.timeout(1500) });
    const result = await response.json();
    if (response.ok && result.success) {
      const geo = { country: String(result.country_code || '').slice(0,64) || known.country, region: String(result.region || '').slice(0,100) || null, city: String(result.city || '').slice(0,100) || null, at: Date.now() };
      if (geoCache.size > 5000) geoCache.clear();
      geoCache.set(ip,geo); return geo;
    }
  } catch { /* Geo lookup must never prevent tracking. */ }
  return known;
}
async function stripe(path: string, fields?: URLSearchParams) {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) throw new Error('Stripe is not configured on this server');
  const response = await fetch(`https://api.stripe.com/v1/${path}`, { method: fields ? 'POST':'GET', headers: { Authorization: `Bearer ${key}`, ...(fields ? { 'Content-Type':'application/x-www-form-urlencoded' }: {}) }, body: fields, signal: AbortSignal.timeout(20000) });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error?.message || 'Stripe request failed');
  return result;
}
async function sendPurchase(payment: { payment_key: string; order_id: string; meta_sent: boolean }, order: { email: string; phone: string | null; amount: number; plan_type: string }) {
  if (payment.meta_sent) return;
  const token = process.env.META_CONVERSIONS_API_TOKEN;
  if (!token) return;
  const hash = (s: string) => crypto.createHash('sha256').update(s).digest('hex');
  const response = await fetch(`https://graph.facebook.com/v18.0/569414052132145/events`, {
    method: 'POST', headers: { 'Content-Type':'application/json' }, signal: AbortSignal.timeout(10000),
    body: JSON.stringify({ access_token: token, data: [{ event_name:'Purchase', event_id: inglessEventId(payment.payment_key), event_time: Math.floor(Date.now()/1000), action_source:'website', event_source_url:'https://maisresultadosonline.com.br/ingless', user_data: { em:[hash(order.email.trim().toLowerCase())], ...(order.phone ? { ph:[hash(order.phone.replace(/\D/g,''))] } : {}) }, custom_data: { currency:'USD', value: Number(order.amount), content_name:`MRO Ingless ${order.plan_type}` } }] }),
  });
  if (!response.ok) throw new Error('Meta Purchase delivery pending; payment and access remain saved');
  await adminQuery('UPDATE public.ingless_payments SET meta_sent=true WHERE payment_key=$1', [payment.payment_key]);
}
// All payment paths retrieve Stripe data independently, then lock payment and user together.
async function fulfill(sessionId: string) {
  if (!/^cs_[A-Za-z0-9_]{5,200}$/.test(sessionId)) throw new Error('Invalid Stripe session');
  const session = await stripe(`checkout/sessions/${encodeURIComponent(sessionId)}`);
  const orderId = session.metadata?.order_id;
  if (!uuid.safeParse(orderId).success || session.metadata?.product !== 'mro_ingless') throw new Error('Not an Ingless order');
  const orders = await adminQuery<any>('SELECT * FROM public.ingless_orders WHERE id=$1 AND (stripe_session_id=$2 OR stripe_session_id IS NULL)', [orderId,sessionId]);
  const order = orders[0];
  if (!order) throw new Error('Order not found');
  const plan = resolveInglessPlan(order.plan_type);
  if (session.payment_status !== 'paid') return { status:'pending' };
  if (!matchesInglessPayment(session,plan,order.id)) throw new Error('Payment amount, currency or product mismatch');
  if (!order.stripe_session_id) await adminQuery('UPDATE public.ingless_orders SET stripe_session_id=$1 WHERE id=$2 AND stripe_session_id IS NULL',[sessionId,order.id]);
  let invoiceId = typeof session.invoice === 'string' ? session.invoice : null;
  if (session.subscription && !invoiceId) {
    const subscription = await stripe(`subscriptions/${encodeURIComponent(session.subscription)}`);
    invoiceId = typeof subscription.latest_invoice === 'string' ? subscription.latest_invoice : subscription.latest_invoice?.id;
  }
  const paymentKey = invoiceId || session.payment_intent || session.id;
  let periodEnd: number | undefined;
  if (invoiceId && plan.recurring) {
    const invoice = await stripe(`invoices/${encodeURIComponent(invoiceId)}`);
    periodEnd = invoice.lines?.data?.[0]?.period?.end;
  }
  return completePayment(order, paymentKey, session.subscription || null, periodEnd);
}
async function completePayment(order: any, paymentKey: string, subscriptionId: string | null, periodEnd?: number) {
  const plan = resolveInglessPlan(order.plan_type);
  const payment = await withSession(SERVICE_SESSION, async client => {
    await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`ingless:${order.username}`]);
    const prior = await client.query('SELECT * FROM public.ingless_payments WHERE payment_key=$1', [paymentKey]);
    if (prior.rows[0]) return prior.rows[0];
    const userResult = await client.query('SELECT id,email,source,expires_at,expiration_days,plan_accounts FROM public.mro_tool_users WHERE username=$1 FOR UPDATE', [order.username]);
    const user = userResult.rows[0];
    if (user && (user.source !== 'ingless' || String(user.email).toLowerCase() !== order.email.toLowerCase())) throw new Error('Username is already owned by another access');
    const billedUntil = typeof periodEnd === 'number' && periodEnd * 1000 > Date.now() ? periodEnd * 1000 : null;
    const expiry = user?.expiration_days >= 999999 ? null
      : billedUntil ? new Date(Math.max(billedUntil, user?.expires_at ? new Date(user.expires_at).getTime() : 0)).toISOString()
      : inglessExpiry(user?.expires_at || null,plan.days);
    if (user) {
      await client.query('UPDATE public.mro_tool_users SET expires_at=$1, expiration_days=$2, is_active=true, plan_accounts=GREATEST(plan_accounts,$3), expired_email_sent_at=null WHERE id=$4', [expiry, expiry ? plan.days : 999999,plan.accounts,user.id]);
    } else {
      const hash = crypto.createHash('sha256').update(order.username).digest('hex');
      await client.query('INSERT INTO public.mro_tool_users(username,email,password_hash,password_plain,plan_accounts,expiration_days,expires_at,is_active,source) VALUES($1,$2,$3,$1,$4,$5,$6,true,$7)', [order.username,order.email,hash,plan.accounts,plan.days,expiry,'ingless']);
    }
    await client.query("UPDATE public.ingless_orders SET status='completed', paid_at=COALESCE(paid_at,now()), expires_at=$1, stripe_subscription_id=COALESCE($2,stripe_subscription_id) WHERE id=$3", [expiry,subscriptionId,order.id]);
    const saved = await client.query('INSERT INTO public.ingless_payments(payment_key,order_id,event_id,amount) VALUES($1,$2,$3,$4) RETURNING *',[paymentKey,order.id,inglessEventId(paymentKey),plan.price]);
    return saved.rows[0];
  });
  let metaPending = false;
  try { await sendPurchase(payment,order); } catch { metaPending = true; }
  return { status:'completed', username:order.username, event_id:inglessEventId(paymentKey), amount:plan.price, currency:'USD', meta_pending:metaPending };
}
async function webhook(req: Request, res: Response) {
  // Do not rely on an endpoint-specific new secret. Verify payment directly with Stripe.
  const body = bodyOf(req);
  if (!body || typeof body.type !== 'string') return res.status(400).json({ error:'Invalid event' });
  if (['checkout.session.completed','checkout.session.async_payment_succeeded'].includes(body.type)) {
    const id = body.data?.object?.id;
    if (typeof id !== 'string') return res.status(400).json({ error:'Invalid session' });
    const session = await stripe(`checkout/sessions/${encodeURIComponent(id)}`);
    if (session.metadata?.product !== 'mro_ingless') return res.json({ received:true, ignored:true });
    const result = await fulfill(id);
    return res.status('meta_pending' in result && result.meta_pending ? 503 : 200).json({ received:true, ...result });
  }
  if (body.type === 'invoice.paid') {
    const id = body.data?.object?.id;
    if (typeof id !== 'string' || !/^in_[A-Za-z0-9_]{5,200}$/.test(id)) return res.status(400).json({ error:'Invalid invoice' });
    const invoice = await stripe(`invoices/${encodeURIComponent(id)}`);
    const sub = invoice.subscription || invoice.parent?.subscription_details?.subscription;
    if (!sub || invoice.status !== 'paid') return res.json({ received:true, ignored:true });
    const orders = await adminQuery<any>('SELECT * FROM public.ingless_orders WHERE stripe_subscription_id=$1 LIMIT 1',[sub]);
    const order = orders[0];
    if (!order) return res.json({ received:true, ignored:true }); // checkout callback owns the first invoice
    const plan = resolveInglessPlan(order.plan_type);
    if (!plan.recurring || invoice.currency !== 'usd' || invoice.amount_paid !== plan.price*100) throw new Error('Renewal payment mismatch');
    const result = await completePayment(order,id,sub,invoice.lines?.data?.[0]?.period?.end);
    return res.status(result.meta_pending ? 503 : 200).json({ received:true, ...result });
  }
  return res.json({ received:true, ignored:true });
}
export async function handleIngless(req: Request, res: Response, isWebhook = false): Promise<boolean> {
  if (req.method !== 'POST') { res.status(405).json({ error:'POST required' }); return true; }
  try {
    if (isWebhook) { await webhook(req,res); return true; }
    const body = bodyOf(req);
    if (!body || typeof body.action !== 'string') { res.status(400).json({ error:'Invalid body' }); return true; }
    const action = body.action;
    if (action === 'get_settings') {
      const rows = await adminQuery('SELECT hero_video_url,hero_hls_url,content_video_url,content_hls_url FROM public.ingless_settings WHERE id=1');
      res.json({ success:true, settings:rows[0] || {} }); return true;
    }
    if (['visit','heartbeat','video_progress'].includes(action)) {
      const data = trackSchema.parse(body); const ip = ipOf(req);
      if (action === 'visit') {
        const geo = await geoOf(req,ip);
        await adminQuery('INSERT INTO public.ingless_visits(id,ip,country,region,city,user_agent) VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT(id) DO UPDATE SET last_seen_at=now() WHERE ingless_visits.ip=EXCLUDED.ip',[data.visit_id,ip,geo.country,geo.region,geo.city,(req.header('user-agent') || '').slice(0,300)]);
      } else {
        const rows = await adminQuery<{ created_at: Date }>('UPDATE public.ingless_visits SET last_seen_at=now() WHERE id=$1 AND ip=$2 RETURNING created_at',[data.visit_id,ip]);
        if (!rows[0]) { res.status(404).json({ error:'Visit not found' }); return true; }
        if (action === 'video_progress') {
          if (!data.slot || !data.video_key || !data.duration) { res.status(400).json({ error:'Video details required' }); return true; }
          const progress = videoProgress(data.position || 0, Math.min(data.watched || 0,(Date.now()-new Date(rows[0].created_at).getTime())/1000),data.duration);
          await adminQuery('INSERT INTO public.ingless_video_views(visit_id,slot,video_key,position_seconds,watched_seconds,duration_seconds) VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT(visit_id,slot,video_key) DO UPDATE SET position_seconds=GREATEST(ingless_video_views.position_seconds,EXCLUDED.position_seconds),watched_seconds=GREATEST(ingless_video_views.watched_seconds,EXCLUDED.watched_seconds),duration_seconds=EXCLUDED.duration_seconds,last_seen_at=now()', [data.visit_id,data.slot,data.video_key,progress.position,progress.watched,data.duration]);
        }
      }
      res.json({ success:true }); return true;
    }
    if (action === 'checkout') {
      const data = checkoutSchema.parse(body); const plan = INGLESS_PLANS[data.plan];
      const existing = await adminQuery('SELECT id FROM public.mro_tool_users WHERE username=$1',[data.username]);
      if (existing.length) { res.status(409).json({ error:'This username is already in use. Choose another.' }); return true; }
      const inserted = await adminQuery<{id:string}>('INSERT INTO public.ingless_orders(email,username,phone,plan_type,amount) VALUES($1,$2,$3,$4,$5) RETURNING id',[data.email,data.username,data.phone || null,data.plan,plan.price]);
      const order = inserted[0]; if (!order) throw new Error('Unable to save order');
      const origin = req.header('origin');
      const site = origin && /^https:\/\/(maisresultadosonline\.com\.br|[a-z0-9-]+\.lovable\.app)$/.test(origin) ? origin : 'https://maisresultadosonline.com.br';
      const fields = new URLSearchParams({ mode:plan.recurring ? 'subscription':'payment', customer_email:data.email, 'line_items[0][price_data][currency]':'usd', 'line_items[0][price_data][unit_amount]':String(plan.price*100), 'line_items[0][price_data][product_data][name]':`MRO Ingless ${plan.name}`, 'line_items[0][quantity]':'1', success_url:`${site}/ingless?success=true&session_id={CHECKOUT_SESSION_ID}`, cancel_url:`${site}/ingless?canceled=true`, 'metadata[product]':'mro_ingless', 'metadata[order_id]':order.id, 'metadata[plan]':data.plan, locale:'en' });
      if (plan.recurring) fields.set('line_items[0][price_data][recurring][interval]','month');
      const session = await stripe('checkout/sessions',fields);
      await adminQuery('UPDATE public.ingless_orders SET stripe_session_id=$1 WHERE id=$2',[session.id,order.id]);
      res.json({ success:true, payment_url:session.url }); return true;
    }
    if (action === 'verify') {
      const data = z.object({ session_id:z.string().regex(/^cs_[A-Za-z0-9_]{5,200}$/) }).parse(body);
      res.json({ success:true, ...await fulfill(data.session_id) }); return true;
    }
    if (!hasValidAdminSession(req)) { res.status(401).json({ error:'Unauthorized' }); return true; }
    if (action === 'save_settings') {
      const data = settingsSchema.parse(body);
      await adminQuery('UPDATE public.ingless_settings SET hero_video_url=$1,hero_hls_url=$2,content_video_url=$3,content_hls_url=$4,updated_at=now() WHERE id=1',[data.hero_video_url || null,data.hero_hls_url || null,data.content_video_url || null,data.content_hls_url || null]);
      res.json({ success:true }); return true;
    }
    if (action === 'stats') {
      const totals = await adminQuery(`SELECT count(*)::int visits,count(DISTINCT ip)::int unique_ips,count(*) FILTER(WHERE last_seen_at>now()-interval '5 minutes')::int active,count(*) FILTER(WHERE created_at::date=current_date)::int today FROM public.ingless_visits`);
      const visits = await adminQuery(`SELECT v.*,COALESCE((SELECT json_agg(json_build_object('slot',w.slot,'video_key',w.video_key,'position',w.position_seconds,'watched',w.watched_seconds,'duration',w.duration_seconds)) FROM public.ingless_video_views w WHERE w.visit_id=v.id),'[]'::json) videos FROM public.ingless_visits v ORDER BY v.last_seen_at DESC LIMIT 300`);
      const countries = await adminQuery(`SELECT COALESCE(v.country,'Unknown') country,count(*)::int visits,count(DISTINCT v.ip)::int unique_ips, count(*) FILTER(WHERE w.hero>0)::int hero_viewers,count(*) FILTER(WHERE w.content>0)::int content_viewers,round(avg(w.hero)::numeric,1) hero_percent,round(avg(w.content)::numeric,1) content_percent FROM public.ingless_visits v LEFT JOIN LATERAL(SELECT max(LEAST(100,100*watched_seconds/NULLIF(duration_seconds,0))) FILTER(WHERE slot='hero') hero,max(LEAST(100,100*watched_seconds/NULLIF(duration_seconds,0))) FILTER(WHERE slot='content') content FROM public.ingless_video_views WHERE visit_id=v.id) w ON true GROUP BY v.country ORDER BY visits DESC`);
      const orders = await adminQuery('SELECT id,email,username,plan_type,amount,currency,status,created_at,paid_at,expires_at FROM public.ingless_orders ORDER BY created_at DESC LIMIT 300');
      res.json({ success:true, totals:totals[0], visits, countries, orders }); return true;
    }
    res.status(400).json({ error:'Unknown action' }); return true;
  } catch (error) {
    if (error instanceof z.ZodError) res.status(400).json({ error:error.issues.map(x=>x.message).join('; ') });
    else { console.error('[ingless]', error instanceof Error ? error.message : 'Request failed'); res.status(500).json({ error:'Unable to complete the request. Please try again.' }); }
    return true;
  }
}
