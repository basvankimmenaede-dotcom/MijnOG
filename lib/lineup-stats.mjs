import { buildPlayerIndex, normalizePlayerName } from './boxscore-player-identity.mjs'

const n=value=>Number.isFinite(Number(value))?Number(value):0
const div=(a,b)=>b>0?a/b:null
export function lineupRates(rows=[]){
  const total={pa:0,ab:0,h:0,bb:0,hbp:0,sf:0,tb:0,so:0,sb:0,cs:0}
  let obpN=0,obpD=0,partial=false
  for(const row of rows){
    for(const k of Object.keys(total))total[k]+=n(row[k])
    const short=Boolean(row.partial_batting)
    partial||=short
    obpN+=n(row.h)+n(row.bb)+(short?0:n(row.hbp))
    obpD+=n(row.ab)+n(row.bb)+(short?0:n(row.hbp)+n(row.sf))
  }
  return {avg:div(total.h,total.ab),obp:div(obpN,obpD),slg:partial?null:div(total.tb,total.ab),pa:partial?null:total.pa,ab:total.ab,kRate:partial?null:div(total.so,total.pa),bbRate:partial?null:div(total.bb,total.pa),sb:rows.length&&!partial?total.sb:null,sbRate:partial?null:div(total.sb,total.sb+total.cs),partial}
}
export const lineupRate=v=>v==null?'—':Number(v).toFixed(3).replace(/^0/,'')
export const lineupPct=v=>v==null?'—':(100*v).toFixed(1)+'%'
export function lineupBatters(lineup){
  const field=Object.values(lineup?.field_positions||{}).filter(Boolean)
  const {DP,FLEX}=lineup?.special_roles||{}
  const starters=[...new Set([...field,DP].filter(Boolean))].filter(id=>id!==FLEX)
  const saved=[...new Set(lineup?.batting_order||[])].filter(id=>starters.includes(id))
  return [...saved,...starters.filter(id=>!saved.includes(id))]
}
export function lineupSummary(lineup,rows=[]){
  const ids=lineupBatters(lineup)
  const withData=ids.filter(id=>rows.some(r=>r.profile_id===id&&n(r.ab)+n(r.bb)+n(r.hbp)>0))
  return {...lineupRates(rows.filter(r=>ids.includes(r.profile_id))),coverage:withData.length,count:ids.length}
}
// Conservative exact-name matches, rejecting collisions in either source.
export function matchBoxscoreProfiles(games,profiles,season){
  const {playerMap}=buildPlayerIndex(games.map(g=>({...g,competition:season})))
  const counts=new Map()
  for(const p of profiles){const key=normalizePlayerName([p.first_name,p.last_name].filter(Boolean).join(' '));counts.set(key,(counts.get(key)||0)+1)}
  const ids=new Map()
  for(const p of profiles){
    const key=normalizePlayerName([p.first_name,p.last_name].filter(Boolean).join(' '))
    const match=playerMap.get('name:'+key)
    if(key&&counts.get(key)===1&&match&&!match.ambiguous&&match.aliases.has(season))ids.set(p.id,match.aliases.get(season))
  }
  return ids
}
export function boxscoreLineupRows(games,ids,phase=''){
  const reverse=new Map([...ids].map(([profile,id])=>[id,profile]))
  return games.filter(g=>!phase||g.phase===phase).flatMap(g=>(g.players||[]).filter(p=>reverse.has(Number(p.id))).map(p=>{
    const s=p.stats||{}
    return {...s,profile_id:reverse.get(Number(p.id)),game_date:g.game_date,tb:n(s.h)+n(s.double)+2*n(s.triple)+3*n(s.hr),partial_batting:false}
  }))
}
export function lineupMatchup(plays,sourceId,pitcherId,phase=''){
  const rows=plays.filter(p=>Number(p.batterid)===sourceId&&(!pitcherId||Number(p.pitcherid)===pitcherId)&&(!phase||p.phase===phase)&&(n(p.pa)>0||n(p.ab)>0))
  const converted=rows.map(p=>({...p,so:n(p.strikeout),tb:n(p.h)+n(p.double)+2*n(p.triple)+3*n(p.homerun)}))
  return lineupRates(converted)
}
