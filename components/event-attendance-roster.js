'use client'

import {useEffect,useState} from 'react'
import {supabase} from '../lib/supabase'
import {personName} from '../lib/people'
import {attendanceGroupDefinitions,groupAttendanceRoster} from '../lib/attendance-roster.mjs'
import {Icon} from './ui'

export function EventAttendanceRoster({event,revision='',busy=false,previewProfileId=null,onManage}){
  const eventId=event?.id
  const key=String(eventId)+'|'+String(previewProfileId||'')
  const [result,setResult]=useState(null)
  const [reload,setReload]=useState(0)
  useEffect(()=>{
    let live=true
    if(!eventId)return
    if(busy)return
    setResult(old=>old?.key===key&&old.state==='ready'?{...old,refreshing:true}:{key,state:'loading',rows:[]})
    Promise.resolve(supabase.rpc('event_attendance_roster',{p_event_id:Number(eventId),p_preview_profile:previewProfileId||null}))
      .then(({data,error})=>{
        if(!live)return
        if(error){setResult({key,state:'error',rows:[]});return}
        setResult({key,state:'ready',rows:Array.isArray(data)?data:[],refreshing:false})
      }).catch(()=>{if(live)setResult({key,state:'error',rows:[]})})
    return()=>{live=false}
  },[key,eventId,previewProfileId,revision,reload,busy])
  const state=result?.key===key?result:null
  const loading=!state||state.state==='loading'
  const groups=groupAttendanceRoster(state?.rows||[],Boolean(previewProfileId))
  const total=Object.values(groups).reduce((sum,rows)=>sum+rows.length,0)
  const hasReasons=!previewProfileId&&state?.rows?.some(row=>row.absence_reason||row.status==='injured')
  return <section className="og-event-roster" aria-label="Aanwezigheid deelnemers">
    <header className="og-roster-heading"><div><h3>Aanwezigheid</h3>{state?.state==='ready'&&<small>{total} deelnemers</small>}</div><div className="og-roster-actions">{onManage&&<button type="button" className="og-small-action" onClick={onManage}><Icon name="edit"/> Beheren</button>}<button type="button" className="og-small-action" disabled={loading||state?.refreshing||busy} onClick={()=>setReload(n=>n+1)}>Vernieuwen</button></div></header>
    {loading?<p className="og-roster-empty" role="status">Aanwezigheid ophalen…</p>:state.state==='error'?<p className="og-roster-error" role="alert">Aanwezigheid kon niet worden opgehaald. Probeer opnieuw te vernieuwen.</p>:<>
      <div className="og-roster-counts" aria-label="Aantallen per aanwezigheidsstatus">{attendanceGroupDefinitions.map(group=><div key={group.key} className={'og-roster-count '+group.key}><strong>{groups[group.key].length}</strong><span>{group.label}</span></div>)}</div>
      {state.refreshing&&<small className="muted" role="status">Bezig met vernieuwen…</small>}
      {total===0?<p className="og-roster-empty">Er zijn nog geen deelnemers gekoppeld.</p>:<div className="og-roster-groups">{attendanceGroupDefinitions.map(group=><section className={'og-roster-group '+group.key} key={group.key} aria-label={group.label}>
        <h4><span className="og-roster-symbol" aria-hidden="true">{group.symbol}</span>{group.label}<span className="og-roster-group-count">{groups[group.key].length}</span></h4>
        {groups[group.key].length?<ul>{groups[group.key].map(person=><li key={person.profile_id}><span>{personName(person)}{person.status==='late'&&<small className="og-roster-status-detail"> · Te laat</small>}{person.status==='injured'&&<small className="og-roster-status-detail"> · Geblesseerd</small>}</span>{person.absence_reason&&<small className="og-roster-reason"><Icon name="lock"/><span>{person.absence_reason}</span></small>}</li>)}</ul>:<p className="og-roster-empty">Niemand</p>}
      </section>)}</div>}
      {hasReasons&&<p className="og-roster-privacy"><Icon name="lock"/> Afmeldredenen zijn alleen zichtbaar voor bevoegde teambeheerders.</p>}
    </>}
  </section>
}

export function ActivityHeaderActions({onEdit,onClose}){
  return <div className="og-activity-header-actions">{onEdit&&<button type="button" className="og-small-action og-edit-action" onClick={onEdit} aria-label="Activiteit aanpassen"><Icon name="edit"/><span>Aanpassen</span></button>}<button type="button" className="sheet-icon-button" onClick={onClose} aria-label="Sluiten"><Icon name="close"/></button></div>
}

export function ActivityExtraActions({children}){
  return <details className="og-event-extra"><summary><Icon name="more"/><span>Meer opties</span><Icon name="chevron"/></summary><div className="og-event-extra-body">{children}</div></details>
}
