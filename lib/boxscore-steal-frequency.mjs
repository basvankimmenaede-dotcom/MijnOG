// Steal probability per recorded pitch with the runner's next base free.
// Source runner codes are lineup slots, not player IDs. Invalid games are
// excluded from both numerator and denominator, never silently counted as zero.
function int(v){return v!=null&&v!==''&&Number.isSafeInteger(Number(v))&&Number(v)>=0?Number(v):null}

function norm(v){return String(v??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase().replace(/\s+/g,' ')}

function sideOf(v){return v===true||v===1||v==='1'?'home':v===false||v===0||v==='0'?'away':null}

function slotFor(v,side){const x=int(v),prefix=side==='home'?2000:side==='away'?1000:0;return prefix&&x>=prefix+10&&x<=prefix+99?x:null}

function addEvidence(map,code,id){if(code==null||!id)return;const set=map.get(code)||new Set();set.add(id);map.set(code,set)}

function resolveRunnerSlots(raw,plays,side){
  const roster=new Map(),observed=new Map(),ids=new Set(),uniforms=new Map()
  for(const rows of Object.values(raw?.boxScore?.[String(raw.gameData?.[side+'id'])]||{})){
    if(!Array.isArray(rows))continue
    for(const row of rows){
      const id=int(row.playerid),spot=int(row.spot),sub=int(row.sub)
      if(!id)continue
      ids.add(id)
      if(spot>=1&&spot<=9&&sub!=null&&sub<=9)addEvidence(roster,(side==='home'?2000:1000)+spot*10+sub,id)
      const u=int(row.uniform)
      if(u!=null){const key=u+'|'+norm(row.lastname),set=uniforms.get(key)||new Set();set.add(id);uniforms.set(key,set)}
    }
  }
  const own=plays.filter(p=>sideOf(p.home)===side)
  for(const p of own){
    const id=int(p.batterid)
    if(ids.has(id)&&(int(p.pitch_pitches)===1||Number(p.pa)>0||Number(p.ab)>0))addEvidence(observed,slotFor(p.lineupslot,side),id)
  }
  // Pinch runners may never bat. A named substitution followed by the next
  // pitch on that same base is independent evidence, including re-entries.
  const sorted=[...own].sort((a,b)=>Number(a.inning)-Number(b.inning)||Number(a.playorder)-Number(b.playorder)||Number(a.id)-Number(b.id))
  let inning=null,pending=new Map()
  for(const p of sorted){
    if(inning!==String(p.inning)){inning=String(p.inning);pending.clear()}
    const m=String(p.narrative||'').match(/^\s*Pinch Runner:\s*#(\d+)\s+(.+?)\s+for\s+#\d+\s+.+?\s+at\s+(1st|2nd|3rd)\b/i)
    if(m){const set=uniforms.get(Number(m[1])+'|'+norm(m[2]));const base=Number(m[3][0]);if(set?.size===1)pending.set(base,[...set][0]);else pending.delete(base);continue}
    if(int(p.pitch_pitches)===1){
      for(const [base,id] of pending)addEvidence(observed,slotFor(p['runner'+base],side),id)
      pending.clear()
    }else if(pending.size&&[1,2,3].some(b=>int(p['runner'+b])!==int(p['runner'+b+'after'])))pending.clear()
  }
  return {ids,resolve(code){const evidence=observed.get(code)||roster.get(code);return evidence?.size===1?[...evidence][0]:null}}
}

export function playerStealFrequency(raw,plays,playerId,official,attempts,ordinals){
  const id=int(playerId),sb=int(official?.sb),cs=int(official?.cs)
  const invalid=reason=>({valid:false,reason})
  if(!id||sb==null||cs==null)return invalid('Officiële cijfers ontbreken')
  if(attempts.filter(a=>a.result==='SB').length!==sb||attempts.filter(a=>a.result==='CS').length!==cs)return invalid('Niet alle officiële pogingen herleid')
  const candidates=['home','away'].map(side=>({side,...resolveRunnerSlots(raw,plays,side)})).filter(s=>s.ids.has(id))
  if(candidates.length!==1)return invalid('Speelster niet uniek in lineup')
  const {side,resolve}=candidates[0],byEvent=new Map()
  const buckets=Array.from({length:4},()=>({opportunities:0,attempts:0}))
  let opportunities=0,eligibleAttempts=0,unknownPitch=0,excludedAttempts=0,seenPitches=0
  for(const p of plays){
    if(sideOf(p.home)!==side||int(p.pitch_pitches)!==1)continue
    if(int(p.outs)==null||int(p.outs)>2)return invalid('Onbekend aantal outs')
    seenPitches++
    const codes=[p.runner1,p.runner2,p.runner3].map(int)
    if(codes.some(c=>c==null))return invalid('Onbekende honkbezetting')
    const runners=codes.map(c=>c===0?0:resolve(slotFor(c,side)))
    if(runners.some(x=>x==null)||new Set(runners.filter(Boolean)).size!==runners.filter(Boolean).length)return invalid('Honkloopster niet uniek herleid')
    const base=runners.indexOf(id)
    if(base<0)continue
    const eligible=base===2||codes[base+1]===0
    const ordinal=ordinals.get(String(p.id))
    const bucket=Number.isSafeInteger(ordinal)&&ordinal>0?Math.min(ordinal,4)-1:null
    byEvent.set(String(p.id),{base,eligible,bucket})
    if(!eligible)continue
    opportunities++
    if(bucket==null)unknownPitch++;else buckets[bucket].opportunities++
  }
  if(!seenPitches)return invalid('Geen pitches van dit team')
  const source=new Map(plays.map(p=>[String(p.id),p])),used=new Set()
  for(const a of attempts){
    const key=String(a.event_id),p=source.get(key),target={'2nd':0,'3rd':1,home:2}[a.base]
    if(!p)return invalid('Stealpoging zonder bronactie')
    if(int(p.pitch_pitches)!==1||target==null){excludedAttempts++;continue}
    const e=byEvent.get(key)
    if(!e||e.base!==target||used.has(key))return invalid('Stealpoging niet gekoppeld aan juiste honkloopster')
    used.add(key)
    if(!e.eligible){excludedAttempts++;continue}
    eligibleAttempts++
    if(e.bucket!=null)buckets[e.bucket].attempts++
  }
  return {valid:true,opportunities,attempts:eligibleAttempts,unknownPitch,excludedAttempts,buckets}
}

export function summarizeStealFrequency(games,expectedGames=games.length){
  const valid=games.filter(g=>g?.valid===true),buckets=Array.from({length:4},(_,i)=>({label:['1','2','3','4+'][i],opportunities:0,attempts:0}))
  let opportunities=0,attempts=0,unknownPitch=0,excludedAttempts=0
  for(const g of valid){opportunities+=g.opportunities;attempts+=g.attempts;unknownPitch+=g.unknownPitch;excludedAttempts+=g.excludedAttempts;g.buckets.forEach((b,i)=>{buckets[i].opportunities+=b.opportunities;buckets[i].attempts+=b.attempts})}
  return {opportunities,attempts,unknownPitch,excludedAttempts,buckets,validGames:valid.length,expectedGames,rate:opportunities?attempts/opportunities:null}
}
