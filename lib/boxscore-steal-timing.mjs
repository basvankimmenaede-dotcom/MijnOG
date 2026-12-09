// Steal timing from named play-by-play clauses and original pitch sequence.
// This is an attempt distribution, not a steal probability per opportunity.
const normal=v=>String(v??'').normalize('NFC').trim().toLowerCase().replace(/\s+/g,' ')
export function stealClauses(narrative){
  const found=[]
  for(const clause of normal(narrative).split(/\.\s*/).filter(Boolean)){
    const sb=clause.match(/^(.+?) (?:to (2nd|3rd|home)|scores) on stolen base$/)
    const out=clause.match(/^(.+?) out at (1st|2nd|3rd|home) cs\s*[0-9][a-z0-9]*$/)
    const reached=clause.match(/^(.+?) (?:to (1st|2nd|3rd|home)|scores) on cs\s*[0-9][a-z0-9]*$/)
    if(sb)found.push({name:sb[1],result:'SB',base:sb[2]||'home',action:'Gestolen'})
    else if(out)found.push({name:out[1],result:'CS',base:out[2],action:'Uit'})
    else if(reached)found.push({name:reached[1],result:'CS',base:reached[2]||'home',action:'CS-registratie'})
  }
  return found
}

function runnerNames(raw){
  const names=new Map(),sides=new Map()
  for(const side of ['home','away']){
    for(const slot of Object.values(raw?.boxScore?.[String(raw.gameData?.[side+'id'])]||{})){
      if(!Array.isArray(slot))continue
      for(const row of slot){
        const id=Number(row.playerid)
        if(!Number.isSafeInteger(id)||id<=0)continue
        if(!sides.has(id))sides.set(id,side)
        else if(sides.get(id)!==side)sides.set(id,null)
        for(const name of new Set([normal([row.lastname,row.firstname].filter(Boolean).join(' ')),normal([row.firstname,row.lastname].filter(Boolean).join(' '))])){
          if(!name||!row.firstname||!row.lastname)continue
          const ids=names.get(name)||new Set()
          ids.add(id);names.set(name,ids)
        }
      }
    }
  }
  return {names,sides}
}

function recordedCount(p){
  if(Number(p?.pitch_pitches)!==1||p.balls==null||p.strikes==null||p.balls===''||p.strikes==='')return null
  const b=Number(p.balls),s=Number(p.strikes)
  return Number.isInteger(b)&&Number.isInteger(s)&&b>=0&&b<=3&&s>=0&&s<=2?b+'-'+s:null
}

export function pitchOrdinals(plays){
  const halves=new Map(),out=new Map()
  for(const p of plays){
    if(p.inning==null||p.home==null||p.playorder==null||p.playorder===''||!Number.isFinite(Number(p.playorder)))continue
    const key=p.inning+'|'+p.home
    const list=halves.get(key)||[];list.push(p);halves.set(key,list)
  }
  for(const rows of halves.values()){
    rows.sort((a,b)=>Number(a.playorder)-Number(b.playorder)||Number(a.id)-Number(b.id))
    let batter=null,expected='0-0',ordinal=0,broken=false
    for(const p of rows){
      const id=String(p.batterid??'')
      const terminal=Number(p.pa)>0||Number(p.ab)>0
      if(Number(p.pitch_pitches)>0){
        if(batter!==id){batter=id;expected='0-0';ordinal=0;broken=false}
        const count=recordedCount(p)
        if(!count||count!==expected||!id||id==='0')broken=true
        ordinal++
        if(!broken)out.set(String(p.id),ordinal)
        if(count){
          const [b,s]=count.split('-').map(Number)
          const ball=Number(p.pitch_balls)===1,strike=Number(p.pitch_strikes)===1
          if(ball&&!strike)expected=(b+1)+'-'+s
          else if(strike&&!ball)expected=b+'-'+Math.min(2,s+1)
          else if(!ball&&!strike&&s===2&&/^\s*(?:foul\b|dropped foul\b)/i.test(String(p.narrative||'')))expected=count
          else broken=true
        }
      }
      if(terminal){batter=null;expected='0-0';ordinal=0;broken=false}
    }
  }
  return out
}

function stealPitchOutcome(p){
  if(Number(p.pitch_pitches)!==1)return null
  const first=String(p.narrative||'').split('.')[0]
  if(/\b(?:called strike|strikes out looking|struck out looking)\b/i.test(first))return 'Called strike'
  if(/\b(?:swinging strike|strikes out swinging|struck out swinging)\b/i.test(first))return 'Swing & miss'
  if(/^\s*(?:foul\b|dropped foul\b)|\b(?:bunt foul|foul bunt)\b/i.test(first))return 'Foutbal'
  if(Number(p.pitch_balls)>0||/^\s*ball\b/i.test(first))return 'Ball'
  if(Number(p.hbp)>0)return 'HBP'
  if(Number(p.hittype)>0||Number(p.hitdistance)>0)return 'In play'
  return Number(p.pitch_strikes)>0?'Strike onbekend':null
}

export function playerStealTiming(raw,plays,playerId,official){
  const id=Number(playerId),sb=Number(official?.sb),cs=Number(official?.cs)
  if(official?.sb==null||official?.cs==null||![sb,cs].every(v=>Number.isSafeInteger(v)&&v>=0))return []
  if(sb+cs===0)return []
  const {names,sides}=runnerNames(raw)
  if(!sides.get(id))return []
  const candidates=[],seen=new Set()
  const ordinals=pitchOrdinals(plays)
  for(const p of plays){
    if(!/stolen base|\bcs\s*\d/i.test(String(p.narrative||'')))continue
    const battingSide=sides.get(Number(p.batterid))||(p.home===true||p.home===1||p.home==='1'?'home':p.home===false||p.home===0||p.home==='0'?'away':null)
    for(const attempt of stealClauses(p.narrative)){
      const ids=[...(names.get(attempt.name)||[])].filter(v=>!battingSide||sides.get(v)===battingSide)
      if(ids.length!==1||ids[0]!==id)continue
      const key=[p.id,attempt.result,attempt.base].join('|')
      if(seen.has(key))continue
      seen.add(key)
      candidates.push({event_id:p.id,game_date:p.game_date||raw.gameData?.start||null,inning:p.inning,result:attempt.result,base:attempt.base,action:attempt.action,count:recordedCount(p),pitchNumber:ordinals.get(String(p.id))??null,pitchOutcome:stealPitchOutcome(p),pitcher_name:p.pitcher_name||null,pitcher_team:p.pitcher_team||null})
    }
  }
  // Never claim more attempts than the official individual game boxscore.
  // If a category overmatches, suppress it rather than selecting arbitrarily.
  const allowed={SB:candidates.filter(a=>a.result==='SB').length<=sb,CS:candidates.filter(a=>a.result==='CS').length<=cs}
  return candidates.filter(a=>allowed[a.result])
}
