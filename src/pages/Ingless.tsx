import { useEffect, useRef, useState } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { Check, CreditCard, Shield, ArrowRight, Loader2, Trophy } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { toast } from 'sonner';
import Ferramentammmr from './Ferramentammmr';
import logo from '@/assets/logo-mro.png';
import { INGLESS_PLANS, type InglessPlanKey } from '../../server/src/ingless/plans';
import { inglessCall, type InglessSettings } from '@/lib/inglessClient';
import { InglessVideo } from '@/components/ingless/InglessVideo';
import { trackFacebookEvent } from '@/lib/facebookTracking';

export default function Ingless() {
  const [settings,setSettings]=useState<InglessSettings>({});
  const [plan,setPlan]=useState<InglessPlanKey|null>(null);
  const [email,setEmail]=useState(''),[username,setUsername]=useState(''),[phone,setPhone]=useState('');
  const [busy,setBusy]=useState(false),[paid,setPaid]=useState<string|null>(null);
  const [params]=useSearchParams();
  const visitId=useRef(crypto.randomUUID());
  const ready=useRef<Promise<unknown>>(Promise.resolve());
  const verified=useRef<string|null>(null);
  useEffect(()=>{
    ready.current=inglessCall({action:'visit',visit_id:visitId.current}).catch(()=>{});
    void inglessCall({action:'get_settings'}).then(data=>setSettings(data.settings)).catch(()=>{});
    void trackFacebookEvent('PageView',{content_name:'MRO Ingless',currency:'USD'});
    const timer=setInterval(()=>{ if(document.visibilityState==='visible') void ready.current.then(()=>inglessCall({action:'heartbeat',visit_id:visitId.current})).catch(()=>{}); },20000);
    const title=document.title,lang=document.documentElement.lang;
    document.title='MRO Ingless — Complete Instagram Tool'; document.documentElement.lang='en';
    const description=document.querySelector('meta[name="description"]');const oldDescription=description?.getAttribute('content');
    description?.setAttribute('content','MRO Instagram automation and AI content creation. Monthly $67 or annual $397, with secure Stripe checkout.');
    return ()=>{clearInterval(timer);document.title=title;document.documentElement.lang=lang;if(oldDescription)description?.setAttribute('content',oldDescription);};
  },[]);
  const verify=async(sid:string)=>{
    setBusy(true);
    try {
      const result=await inglessCall({action:'verify',session_id:sid});
      if(result.status==='completed') {
        setPaid(result.username);
        // The server sends CAPI; the browser mirrors only the same deterministic Pixel event.
        const key=`ingless-purchase:${result.event_id}`;
        if(!localStorage.getItem(key) && window.fbq){ window.fbq('track','Purchase',{value:result.amount,currency:'USD',content_name:'MRO Ingless'},{eventID:result.event_id});localStorage.setItem(key,'1'); }
      } else toast.info('Payment is still pending. You can check again shortly.');
    } catch(error){toast.error(error instanceof Error?error.message:'Unable to verify payment.');}finally{setBusy(false);}
  };
  useEffect(()=>{const sid=params.get('session_id');if(params.get('success')==='true'&&sid&&verified.current!==sid){verified.current=sid;void verify(sid);}},[params]);
  const checkout=async(e:React.FormEvent)=>{
    e.preventDefault();if(!plan)return;
    if(!/^[a-z]{4,20}$/.test(username)){toast.error('Use 4–20 lowercase letters for your username.');return;}
    setBusy(true);
    try {
      const result=await inglessCall({action:'checkout',plan,email:email.trim().toLowerCase(),username,phone});
      void trackFacebookEvent('CompleteRegistration',{content_name:`MRO Ingless ${plan}`,currency:'USD',value:INGLESS_PLANS[plan].price,email,phone});
      void trackFacebookEvent('InitiateCheckout',{content_name:`MRO Ingless ${plan}`,currency:'USD',value:INGLESS_PLANS[plan].price,email,phone});
      window.location.assign(result.payment_url);
    }catch(error){toast.error(error instanceof Error?error.message:'Unable to open Stripe.');}finally{setBusy(false);}
  };
  const branding=<><div className="flex justify-center items-center gap-3 mb-5"><img src={logo} alt="MRO — Mais Resultados Online" className="h-16 md:h-20 w-auto object-contain"/><span role="img" aria-label="Brazil" className="text-xl">🇧🇷</span></div><p className="text-primary text-xs sm:text-sm font-bold mb-8 flex justify-center items-center gap-2"><Trophy className="w-4 h-4 shrink-0"/>TOP 1 IN BRAZIL · THE MOST COMPLETE INSTAGRAM TOOL</p></>;
  const pricing=<div className="max-w-5xl mx-auto"><h2 className="mro-sales-title text-3xl md:text-5xl text-center mb-3">CHOOSE YOUR <span className="text-primary">PLAN</span></h2><p className="text-muted-foreground text-center mb-10">Two plans. Full MRO power. Secure payment in US dollars.</p><div className="grid md:grid-cols-2 gap-6">{Object.values(INGLESS_PLANS).map(p=><article key={p.key} className="border border-border bg-card rounded-lg p-6 sm:p-8 flex flex-col"><div className="flex items-center justify-between gap-3"><h3 className="text-2xl font-bold">{p.name}</h3>{p.key==='annual'&&<span className="text-primary text-xs font-bold">BEST VALUE</span>}</div><p className="text-primary text-5xl font-black mt-6">${p.price}<span className="text-lg text-muted-foreground font-medium">/{p.key==='monthly'?'month':'year'}</span></p><p className="text-muted-foreground text-sm mt-3 mb-6">{p.recurring?'Billed monthly · Cancel future renewals anytime':'One payment · 365 days of access'}</p><ul className="space-y-3 flex-1 mb-8">{[`${p.accounts} Instagram ${p.accounts===1?'account':'accounts'}`,'Complete Instagram tool','AI strategy and content creation','Automatic carousels and scheduled posts','Kanban CRM and AI customer service','Step-by-step tutorials and VIP group','30-day money-back guarantee'].map(item=><li key={item} className="flex gap-3 text-sm text-muted-foreground"><Check className="w-4 h-4 text-primary shrink-0 mt-0.5"/>{item}</li>)}</ul><Button size="lg" onClick={()=>{setPlan(p.key);void trackFacebookEvent('Lead',{content_name:`MRO Ingless ${p.name}`,currency:'USD'});}} className="w-full gap-2 font-bold">GET {p.name.toUpperCase()}<ArrowRight className="w-4 h-4"/></Button><p className="text-xs text-muted-foreground mt-4 flex items-center justify-center gap-2"><Shield className="w-4 h-4"/>Secure checkout with Stripe</p></article>)}</div></div>;
  return <div lang="en"><Ferramentammmr lang="en" branding={branding} showWhatsApp={false} showServiceBonus pricingContent={pricing} heroVideo={<InglessVideo slot="hero" url={settings.hero_video_url} hls={settings.hero_hls_url} visitId={visitId.current} ready={ready.current}/>} contentVideo={<InglessVideo slot="content" url={settings.content_video_url} hls={settings.content_hls_url} visitId={visitId.current} ready={ready.current}/>}>
    {params.get('success')==='true'&&!paid&&<div className="fixed bottom-4 left-4 right-4 z-40 mx-auto max-w-md border border-border bg-card rounded-lg p-4 text-center"><p className="text-sm mb-3">{busy?'Checking your Stripe payment…':'Your payment confirmation is pending.'}</p><Button disabled={busy} onClick={()=>{const sid=params.get('session_id');if(sid)void verify(sid);}}>Check payment</Button></div>}
    <Dialog open={!!plan} onOpenChange={open=>{if(!busy&&!open)setPlan(null);}}><DialogContent className="mro-intelligent-sales max-w-md max-h-[90dvh] overflow-y-auto"><DialogHeader><DialogTitle>{plan?INGLESS_PLANS[plan].name:''} plan</DialogTitle><DialogDescription>Secure Stripe checkout · US dollars</DialogDescription></DialogHeader><form onSubmit={checkout} className="space-y-4"><label className="block text-sm">Email<Input type="email" required value={email} onChange={e=>setEmail(e.target.value)} autoComplete="email" className="mt-2"/></label><label className="block text-sm">Phone (optional)<Input type="tel" value={phone} onChange={e=>setPhone(e.target.value)} autoComplete="tel" className="mt-2"/></label><label className="block text-sm">Username<Input aria-label="Username" required minLength={4} maxLength={20} pattern="[a-z]{4,20}" value={username} onChange={e=>setUsername(e.target.value.toLowerCase().replace(/[^a-z]/g,''))} autoComplete="username" className="mt-2"/><span className="block text-xs text-muted-foreground mt-2">4–20 lowercase letters. This is also your initial password.</span></label><Button type="submit" disabled={busy} className="w-full gap-2">{busy?<Loader2 className="w-4 h-4 animate-spin"/>:<CreditCard className="w-4 h-4"/>}Pay ${plan?INGLESS_PLANS[plan].price:''} with Stripe</Button><p className="text-xs text-muted-foreground text-center">{plan==='monthly'?'$67 charged every month until canceled.':'$397 charged once for one year of access.'}</p></form></DialogContent></Dialog>
    <Dialog open={!!paid} onOpenChange={open=>{if(!open)setPaid(null);}}><DialogContent className="mro-intelligent-sales"><DialogHeader><DialogTitle>Payment confirmed. Welcome to MRO!</DialogTitle><DialogDescription>Your access is ready.</DialogDescription></DialogHeader><p className="break-all">Username: <strong>{paid}</strong><br/>Initial password: <strong>{paid}</strong></p><Button asChild><Link to="/dashboard">Open dashboard<ArrowRight className="w-4 h-4 ml-2"/></Link></Button></DialogContent></Dialog>
  </Ferramentammmr></div>;
}
