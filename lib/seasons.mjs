// The club season and the calendar date are separate concepts.
export function seasonNumber(value){
  const found=String(value??'').match(/(?:^|\D)(20\d{2})(?=\D|$)/)
  return found?Number(found[1]):null
}
export function dateYear(value){return seasonNumber(String(value??'').slice(0,4))}
export function teamSeason(team){return seasonNumber(team?.season_year??team?.seasons?.name)}
export function activeSeason(teams=[],seasons=[]){
  const active=teams.filter(t=>t.is_active!==false&&t.seasons?.is_active!==false)
  const players=active.filter(t=>t.member_role==='player')
  const years=(players.length?players:active).map(teamSeason).filter(Boolean)
  const club=seasons.filter(s=>s.is_active===true).map(s=>seasonNumber(s.name)).filter(Boolean)
  return years.length?Math.max(...years):club.length?Math.max(...club):null
}
export function selectedTeamSeason(teamIds=[],teams=[],seasons=[]){
  if(!teamIds.length)return {year:null,conflict:false}
  const picked=teamIds.map(id=>teams.find(t=>String(t.id)===String(id))).filter(Boolean)
  const years=[...new Set(picked.map(teamSeason).filter(Boolean))]
  if(years.length>1)return {year:null,conflict:true}
  return {year:years[0]??(picked.length===teamIds.length?activeSeason([],seasons):null),conflict:false}
}
export function competitionsForSeason(rows=[],teamIds=[],year,existingId){
  if(!year||!teamIds.length)return []
  return rows.filter(c=>Number(c.season_year)===Number(year)&&(c.is_active!==false||String(c.id)===String(existingId))&&(!c.team_id||teamIds.some(id=>String(id)===String(c.team_id))))
}
export function statYear(row,competitions=[],teams=[]){
  const comp=row?.competition_id!=null?competitions.find(c=>String(c.id)===String(row.competition_id)):null
  const team=teams.find(t=>String(t.id)===String(row?.team_id))
  return seasonNumber(comp?.season_year)||teamSeason(row?.teams)||teamSeason(team)||dateYear(row?.game_date)
}
export function eventYear(event,competitions=[],teams=[]){
  if(!event)return null
  const comp=event.competitionId!=null?competitions.find(c=>String(c.id)===String(event.competitionId)):null
  const ids=event.teamIds?.length?event.teamIds:[event.teamId]
  const linked=[...(event.teams||[]),...teams.filter(t=>ids.some(id=>String(id)===String(t.id)))]
  const years=[...new Set(linked.map(teamSeason).filter(Boolean))]
  return seasonNumber(comp?.season_year)||(event.source==='foys'?dateYear(event.start):null)||(years.length===1?years[0]:null)||dateYear(event.start)
}
export function attendanceGameYear(row,event,competitions=[],teams=[]){
  return eventYear(event,competitions,teams)||teamSeason(teams.find(t=>String(t.id)===String(row?.team_id)))||dateYear(row?.event_start)
}
export function matchingGame(row,events=[]){
  return events.find(e=>e.source==='supabase'&&row.event_key==='event:'+e.id||row.event_key==='foys:'+(e.uid||e.title+'|'+e.start))
}
export function playerSeasonOptions({teams=[],seasons=[],games=[],pitching=[],competitions=[],attendance=[],gameAttendance=[],trainingEvents=[],calendarEvents=[],personId}={}){
  const current=activeSeason(teams,seasons)
  const trainingIds=new Set(attendance.filter(r=>r.profile_id===personId).map(r=>String(r.event_id)))
  const relevantEvents=[...trainingEvents.filter(e=>trainingIds.has(String(e.id))),...calendarEvents.filter(e=>(e.teamIds?.length?e.teamIds:[e.teamId]).some(id=>teams.some(t=>String(t.id)===String(id)))||e.guestProfileIds?.includes(personId))]
  const years=[current,...teams.map(teamSeason),...games.filter(r=>r.profile_id===personId).map(r=>statYear(r,competitions,teams)),...pitching.filter(r=>r.profile_id===personId).map(r=>statYear(r,competitions,teams)),...relevantEvents.map(e=>eventYear(e,competitions,teams)),...gameAttendance.filter(r=>r.profile_id===personId).map(r=>attendanceGameYear(r,matchingGame(r,calendarEvents),competitions,teams))].filter(Boolean)
  const options=[...new Set(years)].sort((a,b)=>b-a)
  const fallback=current||options[0]||new Date().getFullYear()
  return {current:fallback,years:options.length?options:[fallback]}
}
export function playerTeamsForProfile(teams=[],memberships=[],personId,primary){
  const found=teams.filter(t=>memberships.some(m=>String(m.team_id)===String(t.id)&&m.profile_id===personId&&m.member_role==='player'))
  if(primary&&!found.some(t=>String(t.id)===String(primary.id)))found.push(primary)
  return found.map(t=>({...t,member_role:'player'}))
}
export function seasonTeamOptions(rows=[],teams=[],year){
  const seen=new Map(teams.filter(t=>teamSeason(t)===year).map(t=>[String(t.id),{...t,id:String(t.id)}]))
  for(const row of rows){
    if(row.team_id==null)continue
    const id=String(row.team_id)
    if(!seen.has(id))seen.set(id,{...row.teams,id,name:row.teams?.name||teams.find(t=>String(t.id)===id)?.name||'Team '+id})
  }
  return [...seen.values()].sort((a,b)=>a.name.localeCompare(b.name,'nl',{numeric:true}))
}
