import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Globe, Eye, Users, Video, Upload, Save, LogOut, RefreshCw, Loader2, CreditCard, Lock, X, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Progress } from '@/components/ui/progress';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '@/components/ui/select';
import { getAdminSessionToken, logoutAdmin } from '@/lib/adminConfig';
import { inglessCall, inglessLogin, type InglessSettings } from '@/lib/inglessClient';
import { uploadVideoInChunks } from '@/lib/chunkedVideoUpload';
import { describeJobState, type VideoJob } from '@/lib/videoJobStatus';
import { VIDEO_SERVER } from '@/components/ingless/InglessVideo';
import { toast } from 'sonner';
import { videoProgress } from '../../server/src/ingless/analytics';
interface View { slot:string; video_key:string; watched:number; position:number; duration:number }
interface Visit { id:string; ip:string; country:string|null; region:string|null; city:string|null; created_at:string; last_seen_at:string; videos:View[] }
interface Country {country:string;visits:number;unique_ips:number;hero_viewers:number;content_viewers:number;hero_percent:number|null;content_percent:number|null}
interface Order {id:string;email:string;username:string;plan_type:string;amount:number;status:string;created_at:string;expires_at:string|null}
interface Stats {totals:{visits:number;unique_ips:number;active:number;today:number};visits:Visit[];countries:Country[];orders:Order[]}
const date=(value:string)=>new Date(value).toLocaleString('en-GB',{timeZone:'America/Sao_Paulo'});
const duration=(seconds:number)=>`${Math.floor(seconds/60)}:${String(Math.floor(seconds%60)).padStart(2,'0')}`;
const emptySettings={hero_video_url:'',hero_hls_url:'',content_video_url:'',content_hls_url:''};
function JobStatus({id}:{id:string}) {
  const [job,setJob]=useState<VideoJob|null>(null),[error,setError]=useState(''),[retry,setRetry]=useState(0);
  const state=describeJobState(job);
  useEffect(()=>{
    let alive=true,timer:ReturnType<typeof setTimeout>;
    const load=async()=>{
      try{const response=await fetch(`${VIDEO_SERVER}/api/video/job/${encodeURIComponent(id)}`);if(!response.ok)throw new Error();const result=await response.json();if(alive){setJob(result);setError('');if(!['done','error'].includes(describeJobState(result).kind))timer=setTimeout(load,3000);}}
      catch{if(alive){setError('Unable to read video processing status. Retrying…');timer=setTimeout(load,5000);}}
    };void load();return()=>{alive=false;clearTimeout(timer);};
  },[id,retry]);
  const labels={unknown:'Checking video server…',waiting:'Queued',processing:'Processing',done:'Ready',error:'Processing failed',stalled:'Processing may have stalled'};
  return <div className="border border-border rounded-lg p-3 space-y-2"><p className="font-medium text-sm">{labels[state.kind]}</p>{state.percent!==null&&<><Progress value={state.percent}/><p className="text-xs text-muted-foreground">{state.percent}%</p></>}{job?.stage&&<p className="text-xs text-muted-foreground">Stage: {job.stage}</p>}{error&&<p className="text-xs text-destructive">{error}</p>}{(state.kind==='error'||state.kind==='stalled')&&job?.can_retry&&<Button variant="outline" size="sm" onClick={async()=>{try{const r=await fetch(`${VIDEO_SERVER}/api/video/job/${encodeURIComponent(id)}/retry`,{method:'POST'});if(!r.ok)throw new Error();setRetry(n=>n+1);}catch{toast.error('Unable to restart processing.');}}}><RotateCcw className="w-4 h-4 mr-2"/>Retry processing</Button>}</div>;
}
export default function InglessAdmin() {
  const [session,setSession]=useState(()=>getAdminSessionToken());
  const [email,setEmail]=useState(''),[password,setPassword]=useState(''),[loginBusy,setLoginBusy]=useState(false);
  const [settings,setSettings]=useState<InglessSettings>(emptySettings),[stats,setStats]=useState<Stats|null>(null);
  const [error,setError]=useState(''),[refreshing,setRefreshing]=useState(false),[last,setLast]=useState<Date|null>(null);
  const [country,setCountry]=useState('all'),[search,setSearch]=useState('');
  const [uploading,setUploading]=useState<string|null>(null),[progress,setProgress]=useState(0),[saving,setSaving]=useState(false);
  const [jobs,setJobs]=useState<Record<string,string>>({});
  const controller=useRef<AbortController|null>(null),settingsRef=useRef(settings);
  settingsRef.current=settings;
  const load=async()=>{
    setRefreshing(true);
    try{const data=await inglessCall({action:'stats'},true);setStats(data);setError('');setLast(new Date());}
    catch(e){const text=e instanceof Error?e.message:'Unable to load analytics.';setError(text);if(text==='Unauthorized'){void logoutAdmin();setSession(null);}}
    finally{setRefreshing(false);}
  };
  useEffect(()=>{
    if(!session)return;
    void load();void inglessCall({action:'get_settings'},true).then(data=>setSettings({hero_video_url:data.settings.hero_video_url||'',hero_hls_url:data.settings.hero_hls_url||'',content_video_url:data.settings.content_video_url||'',content_hls_url:data.settings.content_hls_url||''})).catch(()=>{});
    const timer=setInterval(()=>{if(document.visibilityState==='visible')void load();},10000);
    return()=>clearInterval(timer);
  },[session]);
  useEffect(()=>()=>controller.current?.abort(),[]);
  const login=async(e:React.FormEvent)=>{e.preventDefault();setLoginBusy(true);try{await inglessLogin(email,password);setPassword('');setSession(getAdminSessionToken());}catch(err){toast.error(err instanceof Error?err.message:'Login failed');}finally{setLoginBusy(false);}};
  const save=async(next=settingsRef.current)=>{
    setSaving(true);
    try{await inglessCall({action:'save_settings',...emptySettings,...next},true);setSettings(next);toast.success('English videos saved.');}
    catch(e){toast.error(e instanceof Error?e.message:'Unable to save videos.');throw e;}finally{setSaving(false);}
  };
  const upload=async(slot:'hero'|'content',file:File)=>{
    if(file.type!=='video/mp4'&&!/\.mp4$/i.test(file.name)){toast.error('Choose an MP4 video.');return;}
    if(file.size===0){toast.error('This file is empty.');return;}
    setUploading(slot);setProgress(0);controller.current=new AbortController();
    try{
      const result=await uploadVideoInChunks({serverUrl:VIDEO_SERVER,file,signal:controller.current.signal,onProgress:setProgress});
      if(!result.success||!result.hls_url)throw new Error('Video upload failed.');
      const next={...settingsRef.current,[`${slot}_video_url`]:result.video_url || '',[`${slot}_hls_url`]:result.hls_url};
      await save(next);
      const job=result.job_id || result.hls_url.match(/\/videos\/hls\/(.+?)\/master\.m3u8/)?.[1];if(job)setJobs(previous=>({...previous,[slot]:job}));
    }catch(e){toast.error(e instanceof DOMException&&e.name==='AbortError'?'Upload canceled.':'Unable to upload or save this video. Please try again.');}finally{setUploading(null);controller.current=null;}
  };
  const field=(key:keyof InglessSettings,value:string)=>setSettings(previous=>({...previous,[key]:value}));
  if(!session)return <main className="mro-intelligent-sales min-h-screen bg-background text-foreground grid place-items-center px-4"><form onSubmit={login} className="w-full max-w-sm space-y-5"><Lock className="w-9 h-9 text-primary"/><h1 className="text-3xl font-bold">Ingless Admin</h1><label className="block text-sm">Administrator email<Input type="email" autoComplete="username" required value={email} onChange={e=>setEmail(e.target.value)} className="mt-2"/></label><label className="block text-sm">Password<Input type="password" autoComplete="current-password" required value={password} onChange={e=>setPassword(e.target.value)} className="mt-2"/></label><Button type="submit" disabled={loginBusy} className="w-full">{loginBusy&&<Loader2 className="w-4 h-4 mr-2 animate-spin"/>}Sign in</Button><Button asChild variant="ghost"><Link to="/ingless"><ArrowLeft className="w-4 h-4 mr-2"/>Back to Ingless</Link></Button></form></main>;
  const visits=(stats?.visits || []).filter(v=>(country==='all'||(v.country || 'Unknown')===country)&&`${v.ip} ${v.country} ${v.region} ${v.city}`.toLowerCase().includes(search.toLowerCase()));
  return <main lang="en" className="mro-intelligent-sales min-h-screen bg-background text-foreground"><header className="border-b border-border px-4 sm:px-6 py-5"><div className="max-w-7xl mx-auto flex flex-wrap justify-between items-center gap-4"><div><p className="text-xs text-primary font-bold mb-1">MRO · ENGLISH / USD</p><h1 className="text-2xl font-bold">Ingless Admin</h1></div><div className="flex gap-2"><Button variant="outline" size="icon" title="Refresh" onClick={()=>void load()} disabled={refreshing}><RefreshCw className={`w-4 h-4 ${refreshing?'animate-spin':''}`}/></Button><Button asChild variant="outline"><Link to="/ingless">Open page</Link></Button><Button variant="ghost" size="icon" title="Sign out" onClick={()=>{void logoutAdmin();setSession(null);}}><LogOut className="w-4 h-4"/></Button></div></div></header><div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-7">
    <p className="text-xs text-muted-foreground">{last?`Updated ${last.toLocaleTimeString('en-GB')} · Refreshes every 10 seconds`:'Loading analytics…'} · Times shown in Brasília (UTC−3). IP locations are approximate.</p>{error&&<p role="alert" className="text-destructive">{error}</p>}
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">{[{label:'Visits',value:stats?.totals.visits,icon:Eye},{label:'Unique IPs',value:stats?.totals.unique_ips,icon:Users},{label:'Active · last 5 min',value:stats?.totals.active,icon:Globe},{label:'Today',value:stats?.totals.today,icon:Eye}].map(item=><article key={item.label} className="border border-border rounded-lg p-5 bg-card"><item.icon className="w-5 h-5 text-primary mb-3"/><p className="text-3xl font-bold">{item.value??'—'}</p><p className="text-xs text-muted-foreground mt-2">{item.label}</p></article>)}</div>
    <Tabs defaultValue="visits"><TabsList className="mb-6"><TabsTrigger value="visits"><Globe className="w-4 h-4 mr-2"/>Visits</TabsTrigger><TabsTrigger value="videos"><Video className="w-4 h-4 mr-2"/>Videos</TabsTrigger><TabsTrigger value="orders"><CreditCard className="w-4 h-4 mr-2"/>Sales</TabsTrigger></TabsList>
    <TabsContent value="visits" className="space-y-8"><section><h2 className="text-xl font-bold mb-4">Countries & video retention</h2><div className="overflow-x-auto"><table className="w-full text-sm text-left"><thead className="text-muted-foreground"><tr>{['Country','Visits','Unique IPs','Presentation watched','Content video watched'].map(h=><th key={h} className="py-3 pr-5 whitespace-nowrap">{h}</th>)}</tr></thead><tbody>{stats?.countries.map(c=><tr key={c.country} className="border-t border-border"><td className="py-3 pr-5 font-semibold">{c.country}</td><td>{c.visits}</td><td>{c.unique_ips}</td><td>{c.hero_percent===null?'—':`${c.hero_percent}% avg · ${c.hero_viewers} viewers`}</td><td>{c.content_percent===null?'—':`${c.content_percent}% avg · ${c.content_viewers} viewers`}</td></tr>)}</tbody></table></div><p className="text-xs text-muted-foreground mt-3">Average percentage actually watched, excluding skips. No viewing data is shown as —.</p></section>
    <section><div className="flex flex-wrap items-center justify-between gap-4 mb-5"><h2 className="text-xl font-bold">Recent visitors</h2><div className="flex flex-wrap gap-3"><Input aria-label="Search IP or region" placeholder="Search IP or region" value={search} onChange={e=>setSearch(e.target.value)} className="w-52"/><Select value={country} onValueChange={setCountry}><SelectTrigger className="w-44" aria-label="Country"><SelectValue/></SelectTrigger><SelectContent><SelectItem value="all">All countries</SelectItem>{stats?.countries.map(c=><SelectItem key={c.country} value={c.country}>{c.country}</SelectItem>)}</SelectContent></Select></div></div><div className="overflow-x-auto"><table className="w-full text-sm text-left"><thead className="text-muted-foreground"><tr>{['IP / status','Country / region','First visit','Last seen','Video watched'].map(h=><th key={h} className="pr-5 py-3 whitespace-nowrap">{h}</th>)}</tr></thead><tbody>{visits.map(v=><tr key={v.id} className="border-t border-border"><td className="py-4 pr-4 font-mono whitespace-nowrap">{v.ip||'Unknown'}<span className="block text-xs text-primary font-sans">{Date.now()-Date.parse(v.last_seen_at)<300000?'Active':'Offline'}</span></td><td className="pr-4 min-w-36">{[v.city,v.region,v.country].filter(Boolean).join(', ')||'Unknown'}</td><td className="pr-4 whitespace-nowrap text-xs">{date(v.created_at)}</td><td className="pr-4 whitespace-nowrap text-xs">{date(v.last_seen_at)}</td><td className="min-w-56 py-4">{v.videos.length?v.videos.map(w=>{const p=videoProgress(Number(w.position),Number(w.watched),Number(w.duration));return <div key={`${w.slot}:${w.video_key}`} className="mb-3"><p className="text-xs mb-1">{w.slot==='hero'?'Presentation':'Content'} · {duration(p.watched)} / {duration(Number(w.duration))} · {p.percent}%</p><Progress value={p.percent}/><p className="text-xs text-muted-foreground mt-1">Reached {duration(p.position)}</p></div>;}):<span className="text-muted-foreground">Not watched</span>}</td></tr>)}</tbody></table></div>{!visits.length&&!refreshing&&<p className="text-muted-foreground py-6">No visits match this view yet.</p>}<p className="text-xs text-muted-foreground mt-4">Latest 300 visits. Totals and country breakdown include all saved visits.</p></section></TabsContent>
    <TabsContent value="videos" className="space-y-6"><h2 className="text-xl font-bold">English videos</h2><div className="grid md:grid-cols-2 gap-6">{(['hero','content'] as const).map(slot=><section key={slot} className="space-y-4 border-t border-border pt-5"><h3 className="font-bold">{slot==='hero'?'Tool presentation':'AI content creation'}</h3><label className="block text-sm">MP4 URL<Input value={settings[`${slot}_video_url`]||''} onChange={e=>field(`${slot}_video_url`,e.target.value)} className="mt-2" placeholder="https://…"/></label><label className="block text-sm">HLS URL<Input value={settings[`${slot}_hls_url`]||''} onChange={e=>field(`${slot}_hls_url`,e.target.value)} className="mt-2" placeholder="https://…/master.m3u8"/></label><div className="flex gap-2"><Button asChild disabled={!!uploading}><label className="cursor-pointer"><Upload className="w-4 h-4 mr-2"/>Upload MP4<input type="file" accept="video/mp4,.mp4" className="sr-only" aria-label={`Upload ${slot} MP4`} disabled={!!uploading} onChange={e=>{const file=e.target.files?.[0];if(file)void upload(slot,file);e.target.value='';}}/></label></Button>{uploading===slot&&<Button variant="outline" size="icon" title="Cancel upload" onClick={()=>controller.current?.abort()}><X className="w-4 h-4"/></Button>}</div>{uploading===slot&&<div><Progress value={progress}/><p className="text-xs mt-2">Uploading · {progress}%</p></div>}{jobs[slot]&&<JobStatus id={jobs[slot]}/>}</section>)}</div><Button disabled={saving||!!uploading} onClick={()=>void save().catch(()=>{})}><Save className="w-4 h-4 mr-2"/>{saving?'Saving…':'Save videos'}</Button></TabsContent>
    <TabsContent value="orders"><h2 className="text-xl font-bold mb-4">Ingless sales · USD</h2><div className="overflow-x-auto"><table className="w-full text-sm text-left"><thead className="text-muted-foreground"><tr>{['User / email','Plan','Amount','Status','Purchase date','Access until'].map(h=><th key={h} className="py-3 pr-4 whitespace-nowrap">{h}</th>)}</tr></thead><tbody>{stats?.orders.map(o=><tr key={o.id} className="border-t border-border"><td className="py-4 pr-4"><strong>{o.username}</strong><p className="text-xs text-muted-foreground">{o.email}</p></td><td className="pr-4">{o.plan_type}</td><td className="pr-4">${Number(o.amount)} USD</td><td className="pr-4">{o.status}</td><td className="pr-4 whitespace-nowrap">{date(o.created_at)}</td><td className="whitespace-nowrap">{o.expires_at?date(o.expires_at):'—'}</td></tr>)}</tbody></table></div>{!stats?.orders.length&&<p className="text-muted-foreground py-5">No orders yet.</p>}</TabsContent>
    </Tabs>
  </div></main>;
}
