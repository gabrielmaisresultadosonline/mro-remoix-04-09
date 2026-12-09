export function videoProgress(position: number, watched: number, duration: number) {
  const total = Math.max(0, Number(duration) || 0);
  return {
    position: Math.min(total, Math.max(0, Number(position) || 0)),
    watched: Math.min(total, Math.max(0, Number(watched) || 0)),
    percent: total ? Math.min(100, Math.round(Math.max(0, watched) / total * 100)) : 0,
  };
}
export interface PlaybackRange { start:number; end:number }
export function addPlaybackRange(ranges:PlaybackRange[],start:number,end:number):PlaybackRange[] {
  if(!Number.isFinite(start)||!Number.isFinite(end)||start<0||end<=start) return ranges;
  const sorted=[...ranges,{start,end}].sort((a,b)=>a.start-b.start);
  const merged:PlaybackRange[]=[];
  for(const range of sorted){ const last=merged[merged.length-1]; if(last && range.start<=last.end) last.end=Math.max(last.end,range.end); else merged.push({...range}); }
  return merged;
}
