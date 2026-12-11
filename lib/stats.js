import { eventKeyCandidates, eventTeamMatches } from './events.js'
import { supabase } from './supabase.js'
import {eventYear,attendanceGameYear} from './seasons.mjs'

export function normalizeIScoreText(value){return String(value??'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]/g,'')}

export function iScorePlayerKey(row){return `${String(row?.['#']??'').trim()}|${normalizeIScoreText(row?.Name)}`}

export function iScoreInningsOuts(value){const [whole='0',part='0']=String(value??0).replace(',','.').split('.');return (Number(whole)||0)*3+Math.min(2,Number(part)||0)}

export function iScoreRows(XLSX,workbook,sheetName){
  const sheet=workbook.Sheets[sheetName];if(!sheet)return []
  const grid=XLSX.utils.sheet_to_json(sheet,{header:1,defval:null,raw:true})
  const headerIndex=grid.findIndex(row=>row.some(cell=>String(cell??'').trim()==='Name')&&row.some(cell=>String(cell??'').trim()==='#'))
  if(headerIndex<0)return []
  const headers=grid[headerIndex].map(cell=>String(cell??'').trim())
  return grid.slice(headerIndex+1).map(row=>Object.fromEntries(headers.map((key,index)=>[key,row[index]]))).filter(row=>row.Name&&String(row.Name).trim().toUpperCase()!=='TOTALS')
}

export async function competitionIdForGame(event, competitions = []) {
  if (event?.competitionId) return Number(event.competitionId)
  if (event?.source === 'foys') {
    const year = new Date(event.start).getFullYear()
    const known = competitions.find(c => c.source==='foys' && Number(c.season_year)===Number(year) && !c.team_id)
    if (known?.id) return Number(known.id)
    const { data, error } = await supabase.rpc('ensure_knbsb_competition', { p_year: year })
    if (error) throw error
    return Number(data)
  }
  return null
}

export function statSeasonYear(row) { return Number(String(row?.game_date || '').slice(0,4)) || null }

export function competitionNameForStat(row, competitions = []) {
  const found = competitions.find(c => Number(c.id)===Number(row?.competition_id))
  if (found) return found.name
  const year=statSeasonYear(row)
  if (String(row?.game_key||'').startsWith('foys:') && year) return `KNBSB Seizoen ${year}`
  return 'Niet ingedeeld'
}

export function competitionKeyForStat(row, competitions = []) {
  if (row?.competition_id) return `id:${row.competition_id}`
  const year=statSeasonYear(row)
  if (String(row?.game_key||'').startsWith('foys:') && year) return `knbsb:${year}`
  return 'unassigned'
}

export function battingObpForRows(rows = []) {
  // Volledige regels gebruiken de officiele OBP-formule. Historische partial_batting
  // regels bevatten wel H, AB en BB; daarvoor gebruiken we de best beschikbare
  // berekening (H + BB) / (AB + BB) in plaats van de hele selectie op '—' te zetten.
  const parts=rows.reduce((acc,row)=>{
    const ab=Number(row.ab||0), h=Number(row.h||0), bb=Number(row.bb||0)
    if(Boolean(row.partial_batting)){
      acc.num+=h+bb
      acc.den+=ab+bb
    }else{
      const hbp=Number(row.hbp||0), sf=Number(row.sf||0)
      acc.num+=h+bb+hbp
      acc.den+=ab+bb+hbp+sf
    }
    return acc
  },{num:0,den:0})
  return parts.den?parts.num/parts.den:null
}

export function coreStatsForPlayer(personId, team, attendance=[], gameAttendance=[], trainingEvents=[], calendarEvents=[], gameStats=[], measurements=[]) {
  const games=gameStats.filter(r=>r.profile_id===personId && (!team || Number(r.team_id)===Number(team.id)))
  const sums=games.reduce((a,r)=>{['ab','h','rbi','bb','hbp','sf','tb','sb'].forEach(k=>a[k]=(a[k]||0)+Number(r[k]||0));return a},{})
  const hasPartial=games.some(r=>Boolean(r.partial_batting))
  const avg=sums.ab?sums.h/sums.ab:null
  const obp=battingObpForRows(games)
  const slg=!hasPartial&&sums.ab?(sums.tb||0)/sums.ab:null
  const ops=obp!=null&&slg!=null?obp+slg:null
  const own=measurements.filter(r=>r.profile_id===personId && (!team || Number(r.team_id)===Number(team.id)))
  const latest=type=>[...own].filter(r=>r.metric_type===type).sort((a,b)=>new Date(b.measured_at)-new Date(a.measured_at))[0]
  const att=attendanceStatsForPerson(personId,team,attendance,gameAttendance,trainingEvents,calendarEvents)
  return {avg,obp,ab:sums.ab||0,h:sums.h||0,bb:sums.bb||0,rbi:hasPartial?null:(sums.rbi||0),sb:hasPartial?null:(sums.sb||0),hasPartial,exit:latest('exit_velocity'),home1:latest('home_to_first'),attendance:att}
}

export function statRate(v){return v==null?'—':Number(v).toFixed(3).replace(/^0/,'')}

export function statPercent(v){return v==null?'—':`${Math.round(Number(v)*100)}%`}

export function pitchingStatsForPlayer(personId,team,pitchingStats=[]){
  const rows=pitchingStats.filter(row=>row.profile_id===personId&&(!team||Number(row.team_id)===Number(team.id)))
  const totals=rows.reduce((sum,row)=>{['innings_outs','batters_faced','pitches','strikes','balls','first_pitch_strikes','h','r','er','bb','hbp','k'].forEach(key=>sum[key]=(sum[key]||0)+Number(row[key]||0));return sum},{})
  const outs=totals.innings_outs||0,innings=outs/3
  const rate=value=>Number.isFinite(value)?Number(value).toFixed(2).replace('.',','):'—'
  const percent=(part,total)=>total?`${Math.round((part/total)*100)}%`:'—'
  return {
    hasData:rows.length>0,
    ip:outs?`${Math.floor(outs/3)}.${outs%3}`:'—',
    era:innings?rate((totals.er||0)*7/innings):'—',
    whip:innings?rate(((totals.bb||0)+(totals.h||0))/innings):'—',
    k:rows.length?totals.k||0:'—',
    bb:rows.length?totals.bb||0:'—',
    strikePct:percent(totals.strikes||0,totals.pitches||0),
    fpsPct:percent(totals.first_pitch_strikes||0,totals.batters_faced||0)
  }
}

export function battingRates(rows = []) {
  const x=rows.reduce((acc,row)=>{['ab','h','rbi','bb','hbp','sf','tb','sb'].forEach(k=>acc[k]=(acc[k]||0)+Number(row[k]||0));return acc},{})
  const hasPartial=rows.some(row=>Boolean(row.partial_batting))
  const avg=x.ab?x.h/x.ab:null
  const obp=battingObpForRows(rows)
  const slg=!hasPartial&&x.ab?(x.tb||0)/x.ab:null
  return {...x,avg,obp,slg,ops:obp!=null&&slg!=null?obp+slg:null,hasPartial}
}

export function playerCompetitionOptions(rows = [], competitions = []) {
  const seen=new Map()
  rows.forEach(row=>{const key=competitionKeyForStat(row,competitions);if(!seen.has(key))seen.set(key,competitionNameForStat(row,competitions))})
  return [...seen.entries()].map(([key,name])=>({key,name})).sort((a,b)=>a.name.localeCompare(b.name,'nl'))
}

export function playerTeamOptions(rows = [], teams = []) {
  const seen=new Map()
  rows.forEach(row=>{
    const id=Number(row.team_id)
    if(!Number.isFinite(id)||seen.has(id)) return
    const team=teams.find(t=>Number(t.id)===id)
    seen.set(id,row.teams?.name||team?.name||`Team ${id}`)
  })
  return [...seen.entries()].map(([id,name])=>({id:String(id),name})).sort((a,b)=>a.name.localeCompare(b.name,'nl',{numeric:true}))
}

export function statTeamName(row, teams = []) {
  const team=teams.find(t=>Number(t.id)===Number(row?.team_id))
  return row?.teams?.name || team?.name || (row?.team_id!=null ? `Team ${row.team_id}` : 'Onbekend team')
}

export function attendanceStatsForPerson(personId, team, attendance = [], gameAttendance = [], trainingEvents = [], calendarEvents = [], seasonYear = null, seasonContext = null) {
  const finalStatuses = new Set(['present','absent','injured','late'])
  const contextTeams=seasonContext?.teams||[]
  const contextCompetitions=seasonContext?.competitions||[]
  const inYear=value=>!seasonYear || new Date(value).getFullYear()===Number(seasonYear)
  const eventInYear=ev=>!seasonYear||(seasonContext?eventYear(ev,contextCompetitions,contextTeams)===Number(seasonYear):inYear(ev.start))
  const trainingIds = new Set(trainingEvents.filter(ev => {
    if(!eventInYear(ev)) return false
    if (!team) return true
    const ids = ev.teamIds?.length ? ev.teamIds : (ev.teamId != null ? [ev.teamId] : [])
    return ids.map(Number).includes(Number(team.id))
  }).map(ev => String(ev.id)))
  const gameKeys = new Set(calendarEvents.filter(ev => eventInYear(ev) && (!team || eventTeamMatches(ev,[team]).includes(Number(team.id)))).flatMap(ev=>eventKeyCandidates(ev)))
  const trainingRows = attendance.filter(row => row.profile_id === personId && finalStatuses.has(row.status) && trainingIds.has(String(row.event_id)))
  const gameRows = gameAttendance.filter(row => row.profile_id === personId && finalStatuses.has(row.status) && (!seasonYear||(seasonContext?attendanceGameYear(row,calendarEvents.find(ev=>eventKeyCandidates(ev).includes(row.event_key)),contextCompetitions,contextTeams)===Number(seasonYear):inYear(row.event_start))) && (!team || gameKeys.has(row.event_key)))
  const rows=[...trainingRows,...gameRows]
  const counts={present:0,absent:0,injured:0,late:0}
  rows.forEach(row=>{ if(counts[row.status] != null) counts[row.status]++ })
  const total=rows.length, attended=counts.present+counts.late
  return {...counts,total,attended,missed:counts.absent+counts.injured,percentage:total?Math.round((attended/total)*100):null}
}

export const playerCardTemplates = [
  { key:'catching', title:'Catching', icon:'timer', metrics:[['Poptijd','sec','lower','catcher_pop_time'],['Gooisnelheid naar 2','km/u','higher','catcher_throw_velocity'],['Tijd bal uit handschoen','sec','lower','catcher_exchange_time']] },
  { key:'running', title:'Honklopen', icon:'stats', metrics:[['Thuisplaat → 1e honk','sec','lower','home_to_first'],['Thuisplaat → 2e honk','sec','lower','home_to_second'],['Thuisplaat → 3e honk','sec','lower','home_to_third'],['Thuisplaat → thuisplaat','sec','lower','home_to_home']] },
  { key:'hitting', title:'Slagkracht', icon:'swing', metrics:[['Exit velocity','km/u','higher','exit_velocity'],['Bat speed','km/u','higher','bat_speed'],['Afstand verste slag','m','higher','max_hit_distance']] },
  { key:'throwing', title:'Gooien', icon:'target', metrics:[['Gooisnelheid','km/u','higher','throw_velocity'],['Nauwkeurigheid','%','higher','throw_accuracy']] }
]

export function metricKeyFromLabel(label='', suffix=''){
  const key=String(label).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,'_').replace(/^_|_$/g,'')
  return key || `custom_${suffix||Date.now()}`
}

export function formatCardValue(value, unit) {
  if (value == null || value === '') return '—'
  const decimals = unit === 'sec' ? 2 : Number(value) % 1 ? 1 : 0
  return `${Number(value).toFixed(decimals).replace('.',',')} ${unit || ''}`.trim()
}
