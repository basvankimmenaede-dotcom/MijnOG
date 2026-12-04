// Boxscore read-only scouting helpers. Source codes are not measured coordinates.
function hand(v){const h=String(v??'').trim().toUpperCase();return ['L','R','S'].includes(h)?h:null}

export function scoutingRoster(raw) {
  const g=raw?.gameData||{},roster=new Map()
  for(const side of ['home','away']){
    const slots=raw?.boxScore?.[String(g[side+'id'])]
    for(const rows of Object.values(slots||{})){
      if(!Array.isArray(rows))continue
      for(const row of rows){
        const id=Number(row?.playerid)
        if(!Number.isSafeInteger(id)||id<=0)continue
        const current=roster.get(id)||{name:null,team:g[side+'label']||null,side,bats:new Set(),throws:new Set()}
        if(current.side!==side){current.team=null;current.side=null}
        const name=[row.firstname,row.lastname].filter(Boolean).join(' ').trim()
        if(name&&!current.name)current.name=name
        const b=hand(row.player?.bats),t=hand(row.player?.throws)
        if(b)current.bats.add(b)
        if(t)current.throws.add(t)
        roster.set(id,current)
      }
    }
  }
  return roster
}

export function eventContext(p,roster,g) {
  const b=roster.get(Number(p.batterid)),a=roster.get(Number(p.pitcherid))
  const one=s=>s?.size===1?[...s][0]:null
  return {batter_name:b?.name||null,batter_team:b?.team||null,batter_bats:one(b?.bats),pitcher_name:a?.name||null,pitcher_team:a?.team||null,pitcher_throws:one(a?.throws),game_date:g?.start||null,home_team:g?.homelabel||null,away_team:g?.awaylabel||null}
}

export function classifyContact(p){
  if(Number(p.homerun)>0)return 'Homerun'
  if(Number(p.triple)>0)return 'Triple'
  if(Number(p.double)>0)return 'Double'
  if(Number(p.h)>0)return 'Single'
  const first=String(p.narrative||'').split('.')[0]
  if(/\b(?:fielder(?:s['’]?|['’]s)? choice)\b/i.test(first))return "Fielder's choice"
  if(/\b(?:reaches|safe)\b.*\berror\b/i.test(first))return 'Error'
  if(Number(p.flyout)>0||Number(p.groundout)>0||Number(p.runner0out)>0||Number(p.outbyrule)>0||Number(p.sac)>0||Number(p.sf)>0)return 'Out'
  if(/\b(?:flies|flied|grounds|grounded|lines|lined|pops|popped|fouls|fouled)\s+out\b|\bhits into a (?:double|triple) play\b|\bout (?:on sacrifice|at first|at 1st|by rule)\b/i.test(first))return 'Out'
  return 'Onbekend'
}

// Boxscore balls/strikes are the pre-pitch count, not the result of the pitch.
export function prePitchCount(p){
  if(Number(p?.pitch_pitches)!==1||p.balls==null||p.strikes==null||p.balls===''||p.strikes==='')return null
  const balls=Number(p.balls),strikes=Number(p.strikes)
  if(!Number.isInteger(balls)||!Number.isInteger(strikes)||balls<0||balls>3||strikes<0||strikes>2)return null
  return balls+'-'+strikes
}

// Both charts represent the same matchup and perspective. Chart-only
// outcome filters are deliberately applied after this shared selection.
export function selectMatchup(events,{player,role='batter',opponent='all',against='all',hand='all',count='all'}={}){
  return events.filter(p=>{
    const batting=role==='batter'
    if(String(batting?(p.batter_key??p.batterid):(p.pitcher_key??p.pitcherid))!==String(player))return false
    const team=batting?p.pitcher_team:p.batter_team
    const id=String(batting?(p.pitcher_key??p.pitcherid):(p.batter_key??p.batterid))
    const handedness=(batting?p.pitcher_throws:p.batter_bats)||'unknown'
    return (opponent==='all'||team===opponent)&&(against==='all'||id===against)&&(hand==='all'||handedness===hand)&&(count==='all'||(prePitchCount(p)||'unknown')===count)
  })
}

export const fenceFeet=70/0.3048
export function distanceConflict(p){const d=Number(p.hitdistance);return Number.isFinite(d)&&d>0&&classifyContact(p)!=='Homerun'&&d>fenceFeet&&Math.abs(Number(p.hitpull))<=45}

export function displayDistance(p){return distanceConflict(p)?fenceFeet-1:Number(p.hitdistance)}
export const contactColors={Out:'#ff3038',Single:'#bdfac7',Double:'#00c8ee',Triple:'#9b39ff',Homerun:'#ff8a00',"Fielder's choice":'#f4cc62',Error:'#f472b6',Onbekend:'#9ca3af'}

// Display names for the existing Boxscore contact-type codes.
export const contactTypeLabels=Object.freeze({1:'Grondbal',2:'Line drive',3:'Fly ball',4:'Pop-up'})
export const contactTypeLabel=value=>Object.hasOwn(contactTypeLabels,String(value))?contactTypeLabels[String(value)]:'Onbekend'
