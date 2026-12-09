import { battingTotals } from './boxscore-import.mjs'
import { prePitchCount } from './boxscore-scouting.mjs'

const n=v=>Number.isFinite(Number(v))?Number(v):0
export const pitchOutcomeColors={'In play':'#8de1a3','Called strike':'#ff9b35','Swing & miss':'#ef4444','Foutbal':'#c084fc','Ball':'#60a5fa','HBP':'#fde68a','Strike onbekend':'#b0a7a0','Onbekend':'#94a3b8'}
export function pitchOutcome(p){
  const first=String(p.narrative||'').split('.')[0].replace(/<[^>]*>/g,' ')
  if(n(p.hbp)>0)return 'HBP'
  if(/\b(?:called strike|strikes out looking|struck out looking)\b/i.test(first))return 'Called strike'
  if(/\b(?:swinging strike|strikes out swinging|struck out swinging)\b/i.test(first))return 'Swing & miss'
  if(/^\s*(?:foul\b|dropped foul\b)|\b(?:bunt foul|foul bunt)\b/i.test(first))return 'Foutbal'
  if(n(p.strikeout)>0)return 'Strike onbekend'
  if(n(p.pitch_balls)>0||/^\s*ball\b/i.test(first))return 'Ball'
  if(n(p.hittype)>0||n(p.hitdistance)>0||n(p.h)>0||n(p.ab)>0||n(p.sac)>0||n(p.sf)>0)return 'In play'
  return n(p.pitch_strikes)>0?'Strike onbekend':'Onbekend'
}

// First-pitch rates use single pitches recorded at 0-0. Unclassified outcomes are excluded from rate denominators.
export function firstPitchStats(events){
  const first=events.filter(p=>prePitchCount(p)==='0-0');
  const outcomes=first.map(pitchOutcome);
  const known=outcomes.filter(k=>['In play','Called strike','Swing & miss','Foutbal','Ball','HBP'].includes(k)).length;
  const inPlay=outcomes.filter(k=>k==='In play').length;
  const contact=inPlay+outcomes.filter(k=>k==='Foutbal').length;
  const swings=contact+outcomes.filter(k=>k==='Swing & miss').length;
  return {total:first.length,known,unknown:first.length-known,swings,contact,inPlay};
}

export function baseMask(p){
  const values=[p.runner1,p.runner2,p.runner3]
  if(values.some(v=>v==null||v===''||!Number.isSafeInteger(Number(v))||Number(v)<0))return null
  return values.reduce((mask,v,i)=>mask|(Number(v)>0?1<<i:0),0)
}
export function eventBatting(events){
  const rows=events.filter(p=>n(p.pa)>0||n(p.ab)>0).map(p=>({stats:{pa:n(p.pa),ab:n(p.ab),h:n(p.h),bb:n(p.bb),hbp:n(p.hbp),sf:n(p.sf),sh:n(p.sac),so:n(p.strikeout),hr:n(p.homerun),double:n(p.double),triple:n(p.triple),rbi:n(p.rbi)}}))
  return battingTotals(rows)
}
export function situationSplits(events){
  const rows=events.filter(p=>n(p.pa)>0||n(p.ab)>0)
  const known=rows.filter(p=>baseMask(p)!==null)
  const definitions=[
    ['Alle slagbeurten',()=>true],
    ['Honken leeg',p=>baseMask(p)===0],
    ['Lopers op de honken',p=>baseMask(p)>0],
    ['Runner in scoring position',p=>(baseMask(p)&6)>0],
    ['Runner op 1B, geen RISP',p=>baseMask(p)===1],
    ['Bases loaded',p=>baseMask(p)===7]
  ]
  return {unknown:rows.length-known.length,rows:definitions.map(([label,filter],i)=>({label,...eventBatting((i===0?rows:known).filter(filter))}))}
}
export function countSplits(events){
  return Array.from({length:12},(_,i)=>Math.floor(i/3)+'-'+i%3).map(label=>({label,...eventBatting(events.filter(p=>prePitchCount(p)===label))}))
}
const dayMs=86400000
const day=value=>{const s=String(value||'').slice(0,10);if(!/^\d{4}-\d{2}-\d{2}$/.test(s))return null;const t=Date.parse(s+'T00:00:00Z');return Number.isFinite(t)&&new Date(t).toISOString().slice(0,10)===s?t:null}
const iso=t=>new Date(t).toISOString().slice(0,10)
export function latestGameDate(rows){
  const dates=rows.map(r=>day(r.game?.game_date)).filter(v=>v!==null)
  return dates.length?iso(Math.max(...dates)):''
}
export function recentForm(rows,endDate){
  const end=day(endDate)
  if(end===null)return null
  const get=(start,finish,label)=>{
    const selected=rows.filter(r=>{const d=day(r.game?.game_date);return d!==null&&d>=start&&d<=finish})
    return {label,from:iso(start),to:iso(finish),games:selected.length,stats:battingTotals(selected)}
  }
  return {recent:get(end-20*dayMs,end,'Laatste 21 dagen'),previous:get(end-41*dayMs,end-21*dayMs,'Voorgaande 21 dagen'),weeks:[2,1,0].map(i=>get(end-(i*7+6)*dayMs,end-i*7*dayMs,'Week '+(3-i)))}
}
