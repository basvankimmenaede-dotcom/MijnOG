// UI-only helpers: no changes to attendance or batting calculations.
export function homeActivityPlan(events=[],now=Date.now(),limit=3){
  const upcoming=events.filter(e=>new Date(e.end||e.start).getTime()>=now).sort((a,b)=>new Date(a.start)-new Date(b.start))
  const next=upcoming.find(e=>e.status!=='cancelled')||upcoming[0]||null
  return {next,upcoming:upcoming.filter(e=>e!==next).slice(0,limit)}
}
export function stableSnapshot(value){
  function canonical(v){if(Array.isArray(v))return v.map(canonical);if(v&&typeof v==='object')return Object.fromEntries(Object.keys(v).sort().map(key=>[key,canonical(v[key])]));return v}
  return JSON.stringify(canonical(value))
}
export function validPreference(value,choices,fallback){
  return choices.some(choice=>String(choice)===String(value))?String(value):String(fallback)
}
export function numericColumn(rows,key){
  const nonempty=rows.map(row=>row[key]).filter(value=>value!==null&&value!==undefined&&value!=='')
  return nonempty.length>0&&nonempty.every(value=>typeof value==='number'&&Number.isFinite(value))
}

// Player Stats are temporarily hidden while the coach module stays available.
export function appNavigation(isCoachUser,hasOperations=false){
  if(hasOperations)return isCoachUser?['Home','Agenda','Coach','Beheer','Team','Meer']:['Home','Agenda','Beheer','Team','Meer']
  return isCoachUser ? ['Home','Agenda','Coach','Team','Meer'] : ['Home','Agenda','Team','Meer']
}
export function appTab(requestedTab,isCoachUser,hasOperations=false){
  if(requestedTab==='Beheer'&&!hasOperations)return 'Home'
  if ((requestedTab==='Stats'||requestedTab==='Coach')&&!isCoachUser) return 'Home'
  return requestedTab
}
export function appTitle(teams=[],selectedTeam=null,isAdmin=false){
  const team=teams.find(t=>selectedTeam&&String(t.id)===String(selectedTeam.id))||(isAdmin?selectedTeam:null)||teams[0]
  return team?.name?.trim() ? 'Mijn OG | '+team.name.trim() : 'Mijn OG'
}
