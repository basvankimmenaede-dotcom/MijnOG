'use client'

import { useEffect, useRef, useState } from 'react'
import {stableSnapshot} from '../lib/ui-layout.mjs'
import { eventKeyCandidates, eventTeamMatches, eventTransportKey } from '../lib/events'
import { formatClock, formatLongDate, formatMessageDate, formatShortDate, formatTimeRange } from '../lib/format'
import { cleanPosition, comparePlayersByJersey, personMatchesSearch, personName, playerSportLine, teamDisplayName } from '../lib/people'
import { battingObpForRows, coreStatsForPlayer, statPercent, statRate } from '../lib/stats'
import { supabase } from '../lib/supabase'
import { Icon, PersonSearch, ProfileAvatar, SettingsModal } from './ui'

export function CoachStatsModal({team,players=[],attendance=[],gameAttendance=[],trainingEvents=[],calendarEvents=[],gameStats=[],measurements=[],onPlayer,onAddGame,onAddMeasurement,onClose}){
  const [attendanceDetailOpen,setAttendanceDetailOpen]=useState(false)
  const sortedPlayers=[...players].sort(comparePlayersByJersey)
  const rows=sortedPlayers.map(person=>({person,stats:coreStatsForPlayer(person.id,team,attendance,gameAttendance,trainingEvents,calendarEvents,gameStats,measurements)}))
  const teamGames=gameStats.filter(r=>Number(r.team_id)===Number(team?.id))
  const sum=teamGames.reduce((a,r)=>{['ab','h','rbi','bb','hbp','sf','tb','sb'].forEach(k=>a[k]=(a[k]||0)+Number(r[k]||0));return a},{})
  const teamHasPartial=teamGames.some(r=>Boolean(r.partial_batting))
  const avg=sum.ab?sum.h/sum.ab:null, obp=battingObpForRows(teamGames)
  const ev=rows.map(r=>Number(r.stats.exit?.value)).filter(Number.isFinite), h1=rows.map(r=>Number(r.stats.home1?.value)).filter(Number.isFinite)
  const pastTraining=trainingEvents.filter(event=>event.type==='training'&&(event.teamIds||[event.teamId]).map(Number).includes(Number(team?.id))&&new Date(event.end||event.start).getTime()<Date.now())
  const pastGames=[...trainingEvents.filter(event=>event.type!=='training'),...calendarEvents].filter(event=>eventTeamMatches(event,[team]).includes(Number(team?.id))&&new Date(event.end||event.start).getTime()<Date.now())
  const sessions=[...pastTraining,...pastGames].sort((a,b)=>new Date(b.start)-new Date(a.start))
  function eligible(person,event){return event.type!=='training'||event.audienceMode!=='selected'||event.guestProfileIds?.includes(person.id)}
  function statusFor(person,event){if(!eligible(person,event))return 'not_invited';return event.type==='training'?attendance.find(row=>String(row.event_id)===String(event.id)&&row.profile_id===person.id)?.status||'none':gameAttendance.find(row=>row.event_key===eventTransportKey(event)&&row.profile_id===person.id)?.status||'none'}
  const attendanceRows=sortedPlayers.map(person=>{const statuses=sessions.map(event=>statusFor(person,event));const present=statuses.filter(value=>value==='present'||value==='late').length, absent=statuses.filter(value=>value==='absent'||value==='injured').length, late=statuses.filter(value=>value==='late').length, total=present+absent;return {person,statuses,present,absent,late,percentage:total?Math.round(present/total*100):null}})
  const teamRegistered=attendanceRows.reduce((total,row)=>total+row.present+row.absent,0), teamPresent=attendanceRows.reduce((total,row)=>total+row.present,0)
  const cards=[['AVG',statRate(avg)],['OB%',statPercent(obp)],['AB',sum.ab||0],['Hits',sum.h||0],['BB',sum.bb||0],['RBI',teamHasPartial?'—':(sum.rbi||0)],['SB',teamHasPartial?'—':(sum.sb||0)],['Aanwezig',teamRegistered?`${Math.round(teamPresent/teamRegistered*100)}%`:'—']]
  const statusMark=status=>status==='present'?['✓','Aanwezig']:status==='late'?['T','Te laat']:status==='absent'?['×','Afwezig']:status==='injured'?['G','Geblesseerd']:status==='maybe'?['?','Misschien']:status==='not_invited'?['–','Niet uitgenodigd']:['','Niet geregistreerd']
  return <SettingsModal title={`${team?.name||'Team'} stats`} onClose={onClose}><div className="coach-stats-modal">
    <div className="coach-stats-actions"><button className="secondary orange-outline" onClick={onAddMeasurement}>+ Meting</button></div><p className="settings-modal-intro">Wedstrijdstats registreer je vanuit <strong>Agenda → Gespeeld</strong>. Zo blijven team, competitie, invallers en wedstrijd altijd aan dezelfde registratie gekoppeld.</p>
    <p className="eyebrow orange">TEAMSTATISTIEKEN</p><div className="coach-team-stat-grid">{cards.map(([l,v])=><div key={l}><span>{l}</span><strong>{v}</strong></div>)}</div>
    <div className="coach-stats-player-head"><strong>Aanwezigheid totaal</strong><small>{sessions.length} afgelopen activiteiten</small></div>
    <div className="attendance-total-table"><div className="attendance-total-head"><span>Speelster</span><span>Aanw.</span><span>Afgemeld</span><span>Te laat</span><span>%</span></div>{attendanceRows.map(row=><div className="attendance-total-row" key={row.person.id}><span><ProfileAvatar person={row.person} size="small"/><strong>{teamDisplayName(row.person)}</strong></span><span>{row.present}</span><span>{row.absent}</span><span>{row.late}</span><strong>{row.percentage==null?'—':`${row.percentage}%`}</strong></div>)}</div>
    <button type="button" className="secondary orange-outline attendance-detail-button" onClick={()=>setAttendanceDetailOpen(true)}>Bekijk aanwezigheid per activiteit <Icon name="chevron"/></button>
    <div className="coach-stats-player-head"><strong>Persoonlijke stats</strong><small>Tik op een speelster</small></div>
    <div className="coach-stats-players">{rows.map(({person,stats})=><button key={person.id} onClick={()=>onPlayer(person)}><span className="coach-stats-person"><ProfileAvatar person={person} size="small"/><span><strong>{teamDisplayName(person)}</strong><small className="player-number-position">{person.jersey_number&&<span className="jersey-number">#{person.jersey_number}</span>}{person.jersey_number&&<span aria-hidden="true"> · </span>}<span className="player-position-code">{cleanPosition(person.primary_position) || 'Geen positie'}</span></small></span></span><span className="coach-stats-mini"><strong>{statRate(stats.avg)}</strong><small>AVG</small></span><span className="coach-stats-mini"><strong>{statPercent(stats.obp)}</strong><small>OB%</small></span><span className="coach-stats-mini"><strong>{stats.attendance.percentage==null?'—':`${stats.attendance.percentage}%`}</strong><small>Aanw.</small></span><Icon name="chevron"/></button>)}</div>
  </div>{attendanceDetailOpen&&<SettingsModal title="Aanwezigheid per activiteit" onClose={()=>setAttendanceDetailOpen(false)}><div className="attendance-detail-modal"><p className="settings-modal-intro">T = training · W = wedstrijd. Veeg horizontaal om eerdere activiteiten te bekijken.</p><div className="attendance-matrix-wrap"><table className="attendance-matrix"><thead><tr><th>Speelster</th>{sessions.map(event=><th key={event.uid||`${event.type}-${event.id}`} title={`${event.title} · ${formatLongDate(event.start)}`}><span>{formatShortDate(event.start)}</span><small>{event.type==='game'?'W':'T'}</small></th>)}</tr></thead><tbody>{attendanceRows.map(row=><tr key={row.person.id}><th>{teamDisplayName(row.person)}</th>{row.statuses.map((status,index)=>{const [mark,label]=statusMark(status);return <td key={`${row.person.id}-${index}`} className={`attendance-cell ${status}`} title={label}>{mark}</td>})}</tr>)}</tbody></table>{!sessions.length&&<p className="muted">Nog geen afgelopen trainingen of wedstrijden.</p>}</div></div></SettingsModal>}</SettingsModal>
}

export function CoachStatEntryModal({mode,team,players=[],onClose,onSaved}){
  const [busy,setBusy]=useState(false),[feedback,setFeedback]=useState('')
  const [playerId,setPlayerId]=useState(players[0]?.id||'')
  const [game,setGame]=useState({date:new Date().toISOString().slice(0,10),opponent:'',ab:'',h:'',rbi:'',bb:'',hbp:'',sf:'',tb:'',sb:''})
  const [metric,setMetric]=useState({type:'exit_velocity',value:'',date:new Date().toISOString().slice(0,10)})
  async function save(){
    if(!playerId)return setFeedback('Kies een speelster.')
    setBusy(true);setFeedback('')
    try{
      if(mode==='game'){
        if(!game.date||!game.opponent.trim())throw new Error('Vul datum en tegenstander in.')
        const key=`manual-${team.id}-${game.date}-${game.opponent.trim().toLowerCase().replace(/\s+/g,'-')}`
        const payload={profile_id:playerId,team_id:Number(team.id),game_key:key,game_date:game.date,opponent:game.opponent.trim(),source:'manual'}
        ;['ab','h','rbi','bb','hbp','sf','tb','sb'].forEach(k=>payload[k]=Number(game[k]||0))
        const {error}=await supabase.from('player_game_stats').upsert(payload,{onConflict:'profile_id,game_key'});if(error)throw error
      }else{
        if(!metric.value)throw new Error('Vul een meting in.')
        const {error}=await supabase.from('player_measurements').insert({profile_id:playerId,team_id:Number(team.id),metric_type:metric.type,value:Number(String(metric.value).replace(',','.')),unit:metric.type==='exit_velocity'?'km/u':'sec',measured_at:`${metric.date}T12:00:00`});if(error)throw error
      }
      await onSaved()
    }catch(e){setFeedback(`Opslaan mislukt: ${e.message}`)}finally{setBusy(false)}
  }
  return <SettingsModal title={mode==='game'?'Wedstrijdstats invoeren':'Meting toevoegen'} onClose={onClose}><div className="form-stack coach-stat-entry"><label>Speelster<select value={playerId} onChange={e=>setPlayerId(e.target.value)}>{players.map(p=><option key={p.id} value={p.id}>{personName(p)}{p.jersey_number?` (#${p.jersey_number})`:''}</option>)}</select></label>{mode==='game'?<><label>Datum<input type="date" value={game.date} onChange={e=>setGame({...game,date:e.target.value})}/></label><label>Tegenstander<input value={game.opponent} onChange={e=>setGame({...game,opponent:e.target.value})}/></label><div className="stat-entry-grid">{['ab','h','rbi','bb','hbp','sf','tb','sb'].map(k=><label key={k}>{k.toUpperCase()}<input type="number" min="0" value={game[k]} onChange={e=>setGame({...game,[k]:e.target.value})}/></label>)}</div></>:<><label>Type<select value={metric.type} onChange={e=>setMetric({...metric,type:e.target.value})}><option value="exit_velocity">Exit velocity</option><option value="home_to_first">Home → 1</option></select></label><label>Waarde<input inputMode="decimal" value={metric.value} onChange={e=>setMetric({...metric,value:e.target.value})} placeholder={metric.type==='exit_velocity'?'92':'3,21'}/></label><label>Datum<input type="date" value={metric.date} onChange={e=>setMetric({...metric,date:e.target.value})}/></label></>}{feedback&&<div className="push-feedback">{feedback}</div>}<button className="primary" disabled={busy} onClick={save}>{busy?'Opslaan…':'Opslaan'}</button></div></SettingsModal>
}

export function PlayerRequestDetailModal({ request, selectedTeam, allTeams = [], profiles = [], candidates = [], onConfirm, onNominate, onDelete, onClose }) {
  const requestingTeam = allTeams.find(t => Number(t.id) === Number(request.requesting_team_id))
  const targetTeam = allTeams.find(t => Number(t.id) === Number(request.target_team_id))
  const isTargetCoach = Number(selectedTeam?.id) === Number(request.target_team_id)
  const isRequestingCoach = Number(selectedTeam?.id) === Number(request.requesting_team_id)
  const statusLabel = value => value === 'confirmed' ? 'Bevestigd' : value === 'available' ? 'Kan meedoen' : value === 'unavailable' ? 'Kan niet' : 'Uitgenodigd'
  const ordered = [...candidates].sort((a,b) => ['confirmed','available','invited','unavailable'].indexOf(a.response) - ['confirmed','available','invited','unavailable'].indexOf(b.response))
  return <SettingsModal title="Invallerverzoek" onClose={onClose}><div className="request-detail-modal">
    <div className="request-detail-hero"><span className="coach-session-type">{request.status === 'filled' ? 'PLEK INGEVULD' : 'OPEN VERZOEK'}</span><h3>{request.position||`${request.slots_needed||1} invaller${Number(request.slots_needed)===1?'':'s'} gezocht`}</h3><p>{request.event_title}</p><small>{formatLongDate(request.event_start)} · {formatTimeRange(request.event_start,request.event_end)}</small></div>
    <div className="request-detail-grid"><div><span>Van team</span><strong>{requestingTeam?.name || 'Onbekend team'}</strong></div><div><span>Naar team</span><strong>{targetTeam?.name || 'Onbekend team'}</strong></div><div><span>Aantal nodig</span><strong>{request.slots_needed}</strong></div><div><span>Status</span><strong>{request.status === 'filled' ? 'Ingevuld' : request.status === 'closed' ? 'Gesloten' : 'Open'}</strong></div></div>
    {(request.event_meet_at||request.event_location||request.event_address)&&<div className="request-detail-grid">{request.event_meet_at&&<div><span>Verzamelen</span><strong>{formatClock(request.event_meet_at)}</strong></div>}{request.event_location&&<div><span>Locatie</span><strong>{request.event_location}</strong></div>}{request.event_address&&<div><span>Adres</span><strong>{request.event_address}</strong></div>}</div>}
    {request.note && <div className="request-detail-note"><span>Opmerking</span><p>{request.note}</p></div>}
    <div className="request-detail-heading"><strong>Speelsters</strong><span>{candidates.length} voorgedragen</span></div>
    <div className="request-detail-candidates">{ordered.length ? ordered.map(candidate => { const person=profiles.find(p=>p.id===candidate.profile_id); return <article key={candidate.id}><span className="request-person"><ProfileAvatar person={person} size="small"/><span><strong>{person?.first_name || personName(person)}</strong><small>{playerSportLine(person)}</small></span></span><span className={`request-status ${candidate.response}`}>{statusLabel(candidate.response)}</span>{['invited','available'].includes(candidate.response) && (isRequestingCoach||isTargetCoach) && <button className="mini-action" onClick={()=>onConfirm(candidate)}>Bevestigen</button>}</article> }) : <p className="muted">Er zijn nog geen speelsters voorgedragen.</p>}</div>
    {isTargetCoach && request.status === 'open' && <button className="primary" onClick={onNominate}>Speelsters voordragen</button>}
    {isRequestingCoach && <button className="danger-solid destructive-block-button" onClick={onDelete}><Icon name="trash"/> Verzoek verwijderen</button>}
  </div></SettingsModal>
}

export function CoachMessageModal({ session, team, messages = [], onClose, onChanged, onMessage }) {
  const [busy,setBusy]=useState(false)
  const [feedback,setFeedback]=useState('')
  const [form,setForm]=useState({kind:'general',title:'',body:'',push:true})
  async function send(){
    if(!form.title.trim()||!form.body.trim()) return setFeedback('Vul een titel en bericht in.')
    setBusy(true); setFeedback('')
    try {
      const {error}=await supabase.from('team_messages').insert({team_id:Number(team.id),kind:form.kind,title:form.title.trim(),body:form.body.trim(),created_by:session.user.id,push_sent:false})
      if(error) throw error
      if(form.push){
        const response=await fetch('/api/push/team-message',{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${session.access_token}`},body:JSON.stringify({teamId:Number(team.id),title:form.title.trim(),body:form.body.trim()})})
        const payload=await response.json().catch(()=>({}))
        if(!response.ok) throw new Error(payload.error||'Pushmelding kon niet worden verstuurd.')
        setFeedback(payload.sent ? `Bericht geplaatst · push naar ${payload.sent} apparaat${payload.sent===1?'':'en'}.` : 'Bericht geplaatst. Niemand in dit team heeft pushmeldingen ingeschakeld.')
      } else setFeedback('Bericht geplaatst.')
      await onChanged()
      onClose()
    } catch(error) { setFeedback(`Versturen mislukt: ${error.message}`) }
    finally { setBusy(false) }
  }
  async function removeMessage(message){
    if(!window.confirm(`Teambericht “${message.title}” verwijderen?`))return
    setBusy(true);setFeedback('')
    const {error}=await supabase.from('team_messages').delete().eq('id',message.id)
    if(error)setFeedback(`Verwijderen mislukt: ${error.message}`)
    else{setFeedback('Teambericht verwijderd ✓');await onChanged()}
    setBusy(false)
  }
  return <SettingsModal title="Teambericht" onClose={onClose}><div className="form-stack"><p className="settings-modal-intro">Aan <strong>{team?.name}</strong></p><label>Soort<select value={form.kind} onChange={e=>setForm({...form,kind:e.target.value})}><option value="rain">Regen / locatie</option><option value="gear">Speciale spullen</option><option value="change">Wijziging</option><option value="cancel">Annulering</option><option value="general">Algemeen</option></select></label><label>Titel<input value={form.title} onChange={e=>setForm({...form,title:e.target.value})} placeholder="Bijv. Neem binnenschoenen mee"/></label><label>Bericht<textarea rows="4" value={form.body} onChange={e=>setForm({...form,body:e.target.value})}/></label><label className="repeat-toggle"><span><strong>Stuur als pushmelding</strong><small>Direct naar spelers van dit team</small></span><input type="checkbox" checked={form.push} onChange={e=>setForm({...form,push:e.target.checked})}/></label><button className="primary" disabled={busy} onClick={send}>{busy?'Versturen…':'Bericht versturen'}</button>{feedback&&<div className="push-feedback" role="status">{feedback}</div>}{messages.length>0&&<section className="coach-message-history"><div className="player-card-editor-head"><strong>Eerdere berichten</strong><span>{messages.length}</span></div>{messages.map(message=><article key={message.id}><span><strong>{message.title}</strong><small>{formatMessageDate(message.created_at)} · {message.body}</small></span><button type="button" className="sheet-icon-button" disabled={busy} onClick={()=>removeMessage(message)} aria-label="Teambericht verwijderen"><Icon name="trash"/></button></article>)}</section>}</div></SettingsModal>
}

export function FinalizeAttendanceModal({ event, team, players, attendance, gameAttendance, onClose, onSaved, onMessage }) {
  const isGame=event.type==='game'
  const isPast=new Date(event.start).getTime() < Date.now()
  const key=eventTransportKey(event)
  const initial=Object.fromEntries(players.map(p=>{
    const keys=isGame?eventKeyCandidates(event):[]
    const r=isGame?gameAttendance.find(a=>keys.includes(a.event_key)&&a.profile_id===p.id):attendance.find(a=>String(a.event_id)===String(event.id)&&a.profile_id===p.id)
    return [p.id,r?.status||'']
  }))
  const [statuses,setStatuses]=useState(initial), [busy,setBusy]=useState(false), [feedback,setFeedback]=useState('')
  const [loading,setLoading]=useState(true),[readError,setReadError]=useState('')
  const savedStatuses=useRef(stableSnapshot(initial))
  useEffect(()=>{
    let live=true;setLoading(true);setReadError('')
    const query=isGame?supabase.from('game_attendance').select('event_key,profile_id,status,updated_at').in('event_key',eventKeyCandidates(event)):supabase.from('attendance').select('profile_id,status,updated_at').eq('event_id',event.id)
    Promise.resolve(query).then(({data,error})=>{if(!live)return;if(error){setReadError(error.message);return}const sorted=[...(data||[])].sort((a,b)=>String(b.updated_at||'').localeCompare(String(a.updated_at||'')));const next={};for(const row of sorted)if(!(row.profile_id in next))next[row.profile_id]=row.status;savedStatuses.current=stableSnapshot(next);setStatuses(next)}).catch(e=>{if(live)setReadError(e.message)}).finally(()=>{if(live)setLoading(false)})
    return()=>{live=false}
  },[key,isGame,event.id])
  async function save(){
    if(busy||loading||readError)return
    const selectedPlayers=players.filter(p=>statuses[p.id])
    if(!selectedPlayers.length){setFeedback('Kies minimaal voor één speelster een status.');return}
    setBusy(true);setFeedback('')
    try{
      if(isGame){
        const rows=selectedPlayers.map(p=>({event_key:key,team_id:Number(team.id),profile_id:p.id,status:statuses[p.id],event_title:event.title,event_start:event.start,updated_at:new Date().toISOString()}))
        const {data,error}=await supabase.from('game_attendance').upsert(rows,{onConflict:'event_key,profile_id'}).select('profile_id,status'); if(error)throw error
        if(!rows.every(row=>data?.some(saved=>saved.profile_id===row.profile_id&&saved.status===row.status)))throw Error('Niet alle statussen konden worden bevestigd.')
      }else{
        const rows=selectedPlayers.map(p=>({event_id:event.id,profile_id:p.id,status:statuses[p.id],updated_at:new Date().toISOString()}))
        const {data,error}=await supabase.from('attendance').upsert(rows,{onConflict:'event_id,profile_id'}).select('profile_id,status'); if(error)throw error
        if(!rows.every(row=>data?.some(saved=>saved.profile_id===row.profile_id&&saved.status===row.status)))throw Error('Niet alle statussen konden worden bevestigd.')
      }
      savedStatuses.current=stableSnapshot(statuses)
      const refreshed=await onSaved()
      if(refreshed===false){setFeedback('Aanwezigheid is opgeslagen. Vernieuwen van het overzicht is mislukt.');return}
      setFeedback('Aanwezigheid opgeslagen ✓')
      onClose()
    }catch(e){setFeedback(`Opslaan mislukt: ${e.message}`)}finally{setBusy(false)}
  }
  const options=isPast
    ? [['present','Aanwezig'],['absent','Afwezig'],['injured','Geblesseerd'],['late','Te laat']]
    : isGame
      ? [['present','Aanwezig'],['absent','Afwezig'],['late','Te laat']]
      : [['present','Aanwezig'],['maybe','Misschien'],['absent','Afwezig'],['late','Te laat']]
  return <SettingsModal title={isPast?'Aanwezigheid afronden':'Aanwezigheid beheren'} onClose={onClose} wide busy={busy} dirty={!loading&&stableSnapshot(statuses)!==savedStatuses.current} footer={<button className="primary" disabled={busy||loading||!!readError} onClick={save}>{busy?'Opslaan…':'Registratie opslaan'}</button>}><div className="finalize-session-head"><strong>{event.title}</strong><span>{formatLongDate(event.start)} · {team?.name}</span>{!isPast&&<small>Als coach kun je vooraf de status voor speelsters invullen of corrigeren.</small>}</div>{loading&&<p className="muted">Actuele aanwezigheid ophalen…</p>}{readError&&<div className="notice error">Aanwezigheid ophalen mislukt: {readError}. Sluit en open opnieuw.</div>}<div className="finalize-roster">{!loading&&!readError&&players.map(p=><article key={p.id}><span className="finalize-person"><ProfileAvatar person={p} size="small"/><span><strong>{p.first_name||personName(p)}</strong>{p.is_placeholder&&<small>Nog geen Mijn OG-account</small>}</span></span><div className="finalize-status-grid">{options.map(([value,label])=><button type="button" key={value} aria-pressed={statuses[p.id]===value} className={value+(statuses[p.id]===value?' active':'')} disabled={busy} onClick={()=>setStatuses(current=>({...current,[p.id]:value}))}>{label}</button>)}</div></article>)}</div>{feedback&&<div className="push-feedback" role="status">{feedback}</div>}</SettingsModal>
}

export function PlayerRequestModal({ session, team, calendarEvents, trainingEvents, onClose, onSaved, onMessage }) {
  const [busy,setBusy]=useState(false), [otherTeams,setOtherTeams]=useState([]), [feedback,setFeedback]=useState('')
  useEffect(()=>{supabase.from('teams').select('id,name,sport,is_active,seasons(is_active)').eq('is_active',true).then(({data})=>setOtherTeams((data||[]).filter(t=>t.seasons?.is_active!==false&&Number(t.id)!==Number(team.id))))},[team.id])
  const future=[...calendarEvents,...trainingEvents].filter(e=>new Date(e.start)>new Date()).sort((a,b)=>new Date(a.start)-new Date(b.start))
  const teamEvents=future.filter(e=>e.type==='training'?(e.teamIds||[e.teamId]).map(Number).includes(Number(team.id)):eventTeamMatches(e,[team]).includes(Number(team.id)))
  const [form,setForm]=useState({eventKey:'',targetTeamId:'',position:'',slots:'1',note:''})
  function eventKeyFor(e){return e.type==='game'?eventTransportKey(e):`event:${e.id}`}
  async function submit(){
    const ev=teamEvents.find(e=>eventKeyFor(e)===form.eventKey)
    if(!ev||!form.targetTeamId)return setFeedback('Kies een activiteit en ontvangend team.')
    setBusy(true);setFeedback('')
    try{
      const {data:rpcData,error}=await supabase.rpc('create_player_request',{
        p_requesting_team_id:Number(team.id),
        p_target_team_id:Number(form.targetTeamId),
        p_event_key:form.eventKey,
        p_event_title:ev.title,
        p_event_start:ev.start,
        p_event_end:ev.end||null,
        p_event_meet_at:ev.meetAt||null,
        p_event_location:ev.location||'',
        p_event_address:ev.locationAddress||'',
        p_position:form.position.trim()||'',
        p_slots_needed:Math.max(1,Number(form.slots||1)),
        p_note:form.note.trim()||''
      });if(error)throw error
      const req=Array.isArray(rpcData)?rpcData[0]:rpcData
      if(!req?.id)throw new Error('Verzoek is opgeslagen, maar het verzoek-ID ontbreekt.')
      const response=await fetch('/api/push/coach-request',{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${session.access_token}`},body:JSON.stringify({requestId:req.id})})
      const payload=await response.json().catch(()=>({}))
      if(!response.ok) throw new Error(payload.error||'Verzoek is opgeslagen, maar de coachmelding kon niet worden verstuurd.')
      setFeedback(payload.sent?`Verzoek verstuurd naar ${payload.sent} coachapparaat${payload.sent===1?'':'en'}.`:'Verzoek geplaatst. De coaches van dit team hebben push nog niet ingeschakeld.')
      await onSaved()
    }catch(e){setFeedback(`Invallerverzoek mislukt: ${e.message}`)}finally{setBusy(false)}
  }
  const selectedEvent=teamEvents.find(e=>eventKeyFor(e)===form.eventKey)
  return <SettingsModal title="Invaller aanvragen" onClose={onClose}><div className="form-stack"><p className="settings-modal-intro">Stuur het verzoek eerst naar de coach van een ander team. De ontvangende coach krijgt altijd direct een pushmelding als meldingen zijn ingeschakeld.</p><label>Activiteit<select value={form.eventKey} onChange={e=>setForm({...form,eventKey:e.target.value})}><option value="">Kies wedstrijd of training</option>{teamEvents.map(e=><option key={eventKeyFor(e)} value={eventKeyFor(e)}>{formatShortDate(e.start)} · {e.title}</option>)}</select></label>{selectedEvent&&<div className="request-detail-grid"><div><span>Datum</span><strong>{formatLongDate(selectedEvent.start)}</strong></div><div><span>Tijd</span><strong>{formatTimeRange(selectedEvent.start,selectedEvent.end)}</strong></div>{selectedEvent.meetAt&&<div><span>Verzamelen</span><strong>{formatClock(selectedEvent.meetAt)}</strong></div>}{selectedEvent.location&&<div><span>Locatie</span><strong>{selectedEvent.location}</strong></div>}</div>}<label>Verzoek aan team<select value={form.targetTeamId} onChange={e=>setForm({...form,targetTeamId:e.target.value})}><option value="">Kies ander team</option>{otherTeams.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}</select></label><div className="form-two equal-fields"><label>Positie / rol (optioneel)<input value={form.position} onChange={e=>setForm({...form,position:e.target.value})} placeholder="Bijv. SS / 2B"/></label><label>Aantal nodig<input type="number" min="1" max="9" value={form.slots} onChange={e=>setForm({...form,slots:e.target.value})}/></label></div><label>Opmerking voor coaches<textarea rows="3" value={form.note} onChange={e=>setForm({...form,note:e.target.value})} placeholder="Alleen zichtbaar voor betrokken coaches"/></label>{feedback&&<div className="push-feedback" role="status">{feedback}</div>}<button className="primary" disabled={busy} onClick={submit}>{busy?'Versturen…':'Verzoek naar coach sturen'}</button></div></SettingsModal>
}

export function NominatePlayersModal({ session, request, team, profiles, memberships, onClose, onSaved }) {
  const [selected,setSelected]=useState([]), [busy,setBusy]=useState(false), [feedback,setFeedback]=useState(''), [search,setSearch]=useState('')
  const playerIds=memberships.filter(m=>Number(m.team_id)===Number(team.id)&&m.member_role==='player').map(m=>m.profile_id)
  const candidates=profiles.filter(p=>playerIds.includes(p.id)&&personMatchesSearch(p,search,playerSportLine(p)))
  async function submit(){
    if(!selected.length)return setFeedback('Selecteer minimaal één geschikte speelster.')
    setBusy(true);setFeedback('')
    try{
      const rows=selected.map(profile_id=>({request_id:request.id,profile_id,response:'invited'}))
      const {error}=await supabase.from('player_request_candidates').upsert(rows,{onConflict:'request_id,profile_id'});if(error)throw error
      const response=await fetch('/api/push/player-invite',{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${session.access_token}`},body:JSON.stringify({requestId:request.id,profileIds:selected,title:'Uitnodiging om mee te spelen',body:`${request.event_title}${request.position?` · gevraagd: ${request.position}`:''}`})})
      const payload=await response.json().catch(()=>({}));if(!response.ok)throw new Error(payload.error||'Uitnodigingen konden niet worden verstuurd.')
      setFeedback(payload.sent?`${selected.length} speelster${selected.length===1?'':'s'} voorgedragen. Push verstuurd.`:`${selected.length} speelster${selected.length===1?'':'s'} voorgedragen. Geen actieve pushinschrijving gevonden.`)
      await onSaved()
    }catch(e){setFeedback(`Voordragen mislukt: ${e.message}`)}finally{setBusy(false)}
  }
  return <SettingsModal title="Speelsters voordragen" onClose={onClose}><div className="form-stack"><p className="settings-modal-intro"><strong>{request.position}</strong> gevraagd voor {request.event_title}. Selecteer alleen speelsters die volgens jou geschikt zijn.</p><PersonSearch value={search} onChange={setSearch} placeholder="Zoek speelster, positie of slagzijde" /><div className="candidate-select-list">{candidates.map(p=>{const checked=selected.includes(p.id);return <button type="button" key={p.id} className={checked?'selected':''} onClick={()=>setSelected(checked?selected.filter(id=>id!==p.id):[...selected,p.id])}><ProfileAvatar person={p} size="small"/><span><strong>{personName(p)}{p.jersey_number?` · #${p.jersey_number}`:''}</strong><small>{playerSportLine(p)}</small></span><span className="candidate-check">{checked?'✓':'+'}</span></button>})}</div>{feedback&&<div className="push-feedback" role="status">{feedback}</div>}<button className="primary" disabled={busy} onClick={submit}>{busy?'Voordragen…':`Draag ${selected.length||''} speelster${selected.length===1?'':'s'} voor`}</button></div></SettingsModal>
}
