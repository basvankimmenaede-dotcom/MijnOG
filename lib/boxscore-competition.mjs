// Read-only competition summaries from official per-game Boxscore rows.
const fields=['pa','ab','h','bb','hbp','sf','sh','so','hr','double','triple','rbi','r','sb','cs','pitch_appear','pitch_bf','pitch_h','pitch_bb','pitch_hbp','pitch_so','pitch_er','pitch_r','pitch_hr','pitch_wp','pitch_pitches','pitch_strikes','pitch_gs','field_po','field_a','field_e','field_sba','field_csb','field_pb']
const required=['sb','cs','pitch_ip','pitch_h','pitch_bb','pitch_er','pitch_bf','pitch_so','field_po','field_a','field_e','field_sba','field_csb','field_pb']
const number=v=>Number.isFinite(Number(v))?Number(v):0
const validId=v=>Number.isSafeInteger(Number(v))&&Number(v)>0
const blank=()=>Object.fromEntries([...fields,'pitch_outs'].map(k=>[k,0]))
const add=(a,b)=>{for(const k of [...fields,'pitch_outs'])a[k]+=number(b[k]);return a}
export function inningsToOuts(value){
  const m=String(value??'').match(/^(\d+)(?:\.([012]))?$/)
  if(!m)throw Error('Ongeldige inningsregistratie.')
  return Number(m[1])*3+Number(m[2]||0)
}
export const formatIP=outs=>Math.floor(outs/3)+'.'+outs%3
const divide=(a,b)=>b>0?a/b:null
export function rates(s){
  const tb=s.h+s.double+2*s.triple+3*s.hr
  const avg=divide(s.h,s.ab),obp=divide(s.h+s.bb+s.hbp,s.ab+s.bb+s.hbp+s.sf),slg=divide(tb,s.ab)
  return {...s,avg,obp,slg,ops:obp!=null&&slg!=null?obp+slg:null,kRate:divide(s.so,s.pa),bbRate:divide(s.bb,s.pa),sbRate:divide(s.sb,s.sb+s.cs),attempts:s.sb+s.cs,csRate:divide(s.field_csb,s.field_sba+s.field_csb),catchAttempts:s.field_sba+s.field_csb,era:divide(s.pitch_er*21,s.pitch_outs),whip:divide((s.pitch_h+s.pitch_bb)*3,s.pitch_outs),pitchKRate:divide(s.pitch_so,s.pitch_bf),pitchBBRate:divide(s.pitch_bb,s.pitch_bf),strikeRate:divide(s.pitch_strikes,s.pitch_pitches),fieldPct:divide(s.field_po+s.field_a,s.field_po+s.field_a+s.field_e)}
}

// Use the JSON projection returned by PostgREST; never expose original player
// objects (e.g. birth years) or complete raw game data in this response.
export function compactGame(row){
  const source=row.box_score,g=row.game_data
  if(!source||!g||!validId(row.game_id)||Number(g.id)!==Number(row.game_id))throw Error('Boxscore ontbreekt voor wedstrijd '+row.game_id)
  const players=[],seen=new Set()
  for(const side of ['home','away']){
    const teamId=Number(g[side+'id']),team=row[side+'_team']
    const slots=source[String(teamId)]
    if(!validId(teamId)||!team||!slots||typeof slots!=='object')throw Error('Team-boxscore ontbreekt voor wedstrijd '+row.game_id)
    const byId=new Map()
    for(const slot of Object.values(slots)){
      if(!Array.isArray(slot))continue
      for(const r of slot){
        if(!validId(r.id)||!validId(r.playerid))throw Error('Ongeldige spelersregel.')
        if(seen.has(Number(r.id)))continue
        seen.add(Number(r.id))
        if(required.some(k=>r[k]==null||r[k]===''))throw Error('Statistieken ontbreken voor wedstrijd '+row.game_id)
        const id=Number(r.playerid),p=byId.get(id)||{id,name:[r.firstname,r.lastname].filter(Boolean).join(' '),team,team_id:teamId,catcher:false,pitcher:false,stats:blank()}
        const values=Object.fromEntries(fields.map(k=>[k,number(r[k])]))
        values.pitch_outs=inningsToOuts(r.pitch_ip)
        add(p.stats,values)
        p.catcher=p.catcher||String(r.pos||'').split('/').includes('C')||values.field_sba+values.field_csb+values.field_pb>0
        p.pitcher=p.pitcher||values.pitch_appear>0||values.pitch_outs>0||values.pitch_bf>0||values.pitch_pitches>0
        byId.set(id,p)
      }
    }
    players.push(...byId.values())
  }
  if(!players.length)throw Error('Geen spelers in wedstrijd '+row.game_id)
  return {game_id:Number(row.game_id),game_date:row.game_date,phase:row.phase,home_team:row.home_team,away_team:row.away_team,home_runs:number(row.home_runs),away_runs:number(row.away_runs),players}
}

export function competitionSummary(games,phase='',team=''){
  const teams=new Map(),players=new Map(),opponents=new Map()
  const init=(name)=>({name,games:0,wins:0,losses:0,ties:0,rf:0,ra:0,stats:blank()})
  for(const g of games){
    if(phase&&g.phase!==phase)continue
    for(const side of ['home','away']){
      const other=side==='home'?'away':'home',name=g[side+'_team'],opponent=g[other+'_team']
      if(team&&name!==team)continue
      const runs=number(g[side+'_runs']),against=number(g[other+'_runs'])
      const t=teams.get(name)||init(name)
      const opp=opponents.get(opponent)||init(opponent)
      for(const entry of [t,...(team?[opp]:[])]){
        entry.games++;entry.rf+=runs;entry.ra+=against
        if(runs>against)entry.wins++;else if(runs<against)entry.losses++;else entry.ties++
      }
      for(const p of g.players.filter(p=>p.team===name)){
        add(t.stats,p.stats);if(team)add(opp.stats,p.stats)
        // IDs are season-specific; team is retained for mid-season transfers.
        const key=p.id+':'+p.team_id
        const a=players.get(key)||{key,id:p.id,name:p.name,team:p.team,games:0,catchGames:0,pitchGames:0,stats:blank()}
        a.games++;if(p.catcher)a.catchGames++;if(p.pitcher)a.pitchGames++
        add(a.stats,p.stats);players.set(key,a)
      }
      teams.set(name,t);if(team)opponents.set(opponent,opp)
    }
  }
  const finalize=t=>({...t,...rates(t.stats),winRate:divide(t.wins+t.ties*.5,t.games),runDiff:t.rf-t.ra,rpg:divide(t.rf,t.games),rapg:divide(t.ra,t.games)})
  return {teams:[...teams.values()].map(finalize),players:[...players.values()].map(p=>({...p,...rates(p.stats)})),opponents:[...opponents.values()].map(finalize)}
}
