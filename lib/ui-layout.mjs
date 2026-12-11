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
