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
  if(Number(p.flyout)>0||Number(p.groundout)>0||Number(p.runner0out)>0||Number(p.outbyrule)>0)return 'Out'
  const first=String(p.narrative||'').split('.')[0]
  if(/\b(?:flies|flied|grounds|grounded|lines|lined|pops|popped|fouls|fouled)\s+out\b|\bhits into a (?:double|triple) play\b/i.test(first))return 'Out'
  return 'Overig / geen hit'
}

export const fenceFeet=70/0.3048
export function distanceConflict(p){const d=Number(p.hitdistance);return Number.isFinite(d)&&d>0&&classifyContact(p)!=='Homerun'&&d>fenceFeet&&Math.abs(Number(p.hitpull))<=45}

export function displayDistance(p){return distanceConflict(p)?fenceFeet-1:Number(p.hitdistance)}
export const contactColors={Out:'#87939d',Single:'#f7f7f2',Double:'#60c3ff',Triple:'#c59aff',Homerun:'#ff932c','Overig / geen hit':'#e0c779'}
