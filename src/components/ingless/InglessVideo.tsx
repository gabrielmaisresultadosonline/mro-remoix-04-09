import { useEffect, useRef, useState } from 'react';
import Hls from 'hls.js';
import { Video } from 'lucide-react';
import { inglessCall } from '@/lib/inglessClient';
import logo from '@/assets/logo-mro.png';
import { addPlaybackRange, type PlaybackRange } from '../../../server/src/ingless/analytics';

export const VIDEO_SERVER = 'https://video.maisresultadosonline.com.br';
export function InglessVideo({ slot, url, hls, visitId, ready }: { slot:'hero'|'content'; url?:string|null; hls?:string|null; visitId:string; ready:Promise<unknown> }) {
  const ref = useRef<HTMLVideoElement>(null);
  const ranges = useRef<PlaybackRange[]>([]);
  const [failed,setFailed] = useState(false);
  const source = hls || url;
  useEffect(() => {
    const video = ref.current;
    setFailed(false); ranges.current=[];
    if (!video || !source) return;
    const full = (value:string) => value.startsWith('/') ? `${VIDEO_SERVER}${value}` : value;
    let player:Hls|null=null;
    const direct = () => { if (url && url !== hls) video.src=full(url); else setFailed(true); };
    if (source.includes('.m3u8') && Hls.isSupported()) {
      player = new Hls({startLevel:0,capLevelToPlayerSize:true}); player.loadSource(full(source)); player.attachMedia(video);
      player.on(Hls.Events.ERROR,(_,data)=>{ if(data.fatal){player?.destroy();direct();} });
    } else video.src=full(source);
    return () => {player?.destroy();};
  },[source,url,hls]);
  useEffect(() => {
    const video=ref.current; if(!video || !source) return;
    let lastPosition=video.currentTime, lastWall=performance.now(), lastSent=0;
    let furthest=0;
    const send=()=>{
      if(!Number.isFinite(video.duration) || video.duration<=0) return;
      const watched=ranges.current.reduce((n,r)=>n+r.end-r.start,0);
      const body={action:'video_progress',visit_id:visitId,slot,video_key:source,position:furthest,watched,duration:video.duration};
      void ready.then(()=>inglessCall(body)).catch(()=>{});
    };
    const time=()=>{
      const now=performance.now(), delta=video.currentTime-lastPosition, wall=(now-lastWall)/1000;
      if(!video.paused && !video.seeking && document.visibilityState==='visible' && delta>0 && delta<=wall*1.5+0.5){
        ranges.current=addPlaybackRange(ranges.current,lastPosition,video.currentTime);
        furthest=Math.max(furthest,video.currentTime);
      }
      lastPosition=video.currentTime; lastWall=now;
      if(now-lastSent>10000){lastSent=now;send();}
    };
    const reset=()=>{lastPosition=video.currentTime;lastWall=performance.now();};
    video.addEventListener('timeupdate',time); video.addEventListener('seeking',reset); video.addEventListener('seeked',reset); video.addEventListener('play',reset); video.addEventListener('pause',send); video.addEventListener('ended',send);
    return ()=>{send();video.removeEventListener('timeupdate',time);video.removeEventListener('seeking',reset);video.removeEventListener('seeked',reset);video.removeEventListener('play',reset);video.removeEventListener('pause',send);video.removeEventListener('ended',send);};
  },[source,slot,visitId,ready]);
  if(!source || failed) return <div className="aspect-video border border-border rounded-lg bg-card flex flex-col items-center justify-center gap-4 p-6"><img src={logo} alt="MRO" className="w-32 h-auto object-contain"/><Video className="h-8 w-8 text-primary"/><p className="text-muted-foreground text-sm text-center">{failed ? 'Video unavailable. Please try again later.' : slot==='hero' ? 'English presentation video coming soon' : 'English content creation video coming soon'}</p></div>;
  return <video ref={ref} controls playsInline preload="metadata" aria-label={slot==='hero'?'MRO presentation in English':'AI content creation in English'} className="w-full aspect-video rounded-lg bg-background border border-border" onError={()=>setFailed(true)}/>;
}
