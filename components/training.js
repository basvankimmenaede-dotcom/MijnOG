'use client'

import { useEffect, useState } from 'react'
import { eventTypeLabel, sortOgTeams } from '../lib/events'
import { capitalize, combineDateTime, formatClock, formatLongDate, formatShortDate, formatTimeRange, normalizeMatchText, toDateInput, toTimeInput } from '../lib/format'
import { initials, personMatchesSearch, personName, playerSportLine, staffRoleLabel } from '../lib/people'
import { supabase } from '../lib/supabase'
import { Icon, PersonSearch, SettingsModal } from './ui'

export function TrainingEditor({ profile, teams, competitions = [], profiles, memberships, event, onClose, onSaved }) {
  const [directoryTeams, setDirectoryTeams] = useState([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [guestSearch, setGuestSearch] = useState('')
  const [repeat, setRepeat] = useState(false)
  const [repeatEvery, setRepeatEvery] = useState('1')
  const [repeatUntil, setRepeatUntil] = useState('')
  const [selectedTeamIds, setSelectedTeamIds] = useState(() => (event?.teamIds?.length ? event.teamIds.map(String) : event?.teamId ? [String(event.teamId)] : []))
  const [selectedGuests, setSelectedGuests] = useState(() => event?.guestProfileIds ?? [])
  const [audienceMode, setAudienceMode] = useState(() => event?.audienceMode || 'all')
  const [clubStaff, setClubStaff] = useState([])
  const [staffAssignments, setStaffAssignments] = useState([])
  const [selectedStaff, setSelectedStaff] = useState([])
  const [competitionId, setCompetitionId] = useState(() => event?.competitionId ? String(event.competitionId) : '')
  const [newCompetition, setNewCompetition] = useState(null)
  const [createdCompetition, setCreatedCompetition] = useState(null)
  const competitionChoices = createdCompetition ? [...competitions, createdCompetition] : competitions
  const [form, setForm] = useState(() => event ? {
    type:event.type||'training', title:event.title||eventTypeLabel(event), date:toDateInput(event.start), start:toTimeInput(event.start), end:toTimeInput(event.end), meet:toTimeInput(event.meetAt), location_name:event.location||'', location_address:event.locationAddress||'', description:event.description||''
  } : { type:'training', title:'Training', date:'', start:'', end:'', meet:'', location_name:'', location_address:'', description:'' })
  const activityLabel = form.type === 'game' ? 'Wedstrijd' : 'Training'

  useEffect(() => {
    supabase.from('teams').select('id,name,sport,is_active,season_id').eq('is_active',true).order('name').then(({data}) => setDirectoryTeams(data??[]))
    supabase.from('club_staff').select('id,profile_id,staff_role,label,profiles(id,first_name,last_name,avatar_url)').eq('is_active',true).then(({data}) => setClubStaff(data??[]))
    if(event?.id) supabase.from('event_staff_assignments').select('*').eq('event_id',event.id).then(({data})=>{const rows=data??[];setStaffAssignments(rows);setSelectedStaff(rows.map(row=>({club_staff_id:row.club_staff_id,task_role:row.task_role})))} )
  }, [])

  const selectableTeams = sortOgTeams(profile?.role === 'admin' ? directoryTeams : directoryTeams.filter(team => teams.some(own => Number(own.id)===Number(team.id) && own.member_role==='coach')))

  const selectedTeamMemberIds = new Set(memberships.filter(m => selectedTeamIds.includes(String(m.team_id))).map(m => m.profile_id))
  const teamPlayers = profiles.filter(person => selectedTeamMemberIds.has(person.id))
  const search = guestSearch.trim().toLowerCase()
  const guestCandidates = profiles.filter(person => !selectedTeamMemberIds.has(person.id) && !selectedGuests.includes(person.id) && personMatchesSearch(person,guestSearch))
  const invitedCount = audienceMode === 'selected' ? selectedGuests.length : new Set([...selectedTeamMemberIds, ...selectedGuests]).size
  const teamMap = Object.fromEntries(directoryTeams.map(team => [String(team.id),team]))
  function profileTeamNames(profileId) {
    return memberships.filter(m => m.profile_id===profileId).map(m => teamMap[String(m.team_id)]?.name).filter(Boolean).slice(0,2).join(' · ') || 'Geen team'
  }
  function toggleTeam(id) {
    const key=String(id)
    setSelectedTeamIds(current => current.includes(key) ? current.filter(v => v!==key) : [...current,key])
  }
  function positionCodes(person) {
    return [person.primary_position,...(Array.isArray(person.secondary_positions)?person.secondary_positions:String(person.secondary_positions||'').split(/[,/]/))].map(normalizeMatchText)
  }
  function chooseAudience(mode) {
    setAudienceMode(mode==='all'?'all':'selected')
    if(mode==='all') return setSelectedGuests([])
    if(mode==='manual') return
    const wanted = mode==='pitchers'?['p']:mode==='catchers'?['c']:['p','c']
    setSelectedGuests(teamPlayers.filter(person=>positionCodes(person).some(code=>wanted.includes(code))).map(person=>person.id))
  }
  function toggleParticipant(id){setAudienceMode('selected');setSelectedGuests(current=>current.includes(id)?current.filter(value=>value!==id):[...current,id])}
  function addGuest(id) { setSelectedGuests(current => [...current,id]); setGuestSearch('') }
  function removeGuest(id) { setSelectedGuests(current => current.filter(v => v!==id)) }
  function toggleStaff(person) {
    setSelectedStaff(current => current.some(row=>row.club_staff_id===person.id) ? current.filter(row=>row.club_staff_id!==person.id) : [...current,{club_staff_id:person.id,task_role:person.staff_role}])
  }

  async function syncStaff(eventId) {
    const wanted=new Map(selectedStaff.map(row=>[`${row.club_staff_id}:${row.task_role}`,row]))
    const current=new Map(staffAssignments.map(row=>[`${row.club_staff_id}:${row.task_role}`,row]))
    for(const [key,row] of current){if(!wanted.has(key)){const {error}=await supabase.from('event_staff_assignments').delete().eq('id',row.id);if(error)throw error}}
    const add=[...wanted.entries()].filter(([key])=>!current.has(key)).map(([,row])=>({...row,event_id:eventId,invited_by:profile.id,status:'invited'}))
    if(add.length){const {error}=await supabase.from('event_staff_assignments').insert(add);if(error)throw error
      try{await fetch('/api/push/staff-assignment',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({eventId,clubStaffIds:add.map(row=>row.club_staff_id)})})}catch{}
    }
  }

  async function syncRelations(eventId) {
    const currentTeams = new Set((event?.teamIds ?? []).map(String))
    const desiredTeams = new Set(selectedTeamIds)
    const addTeams = [...desiredTeams].filter(id => !currentTeams.has(id))
    const removeTeams = [...currentTeams].filter(id => !desiredTeams.has(id))
    if (addTeams.length) {
      const { error } = await supabase.from('event_teams').insert(addTeams.map(team_id => ({ event_id:eventId, team_id:Number(team_id) })))
      if (error) throw error
    }
    for (const teamId of removeTeams) {
      const { error } = await supabase.from('event_teams').delete().eq('event_id',eventId).eq('team_id',Number(teamId))
      if (error) throw error
    }
    const currentGuests = new Set(event?.guestProfileIds ?? [])
    const desiredGuests = new Set(selectedGuests)
    const addGuests = [...desiredGuests].filter(id => !currentGuests.has(id))
    const removeGuests = [...currentGuests].filter(id => !desiredGuests.has(id))
    if (addGuests.length) {
      const { error } = await supabase.from('event_participants').insert(addGuests.map(profile_id => ({ event_id:eventId, profile_id, added_by:profile.id })))
      if (error) throw error
    }
    for (const profileId of removeGuests) {
      const { error } = await supabase.from('event_participants').delete().eq('event_id',eventId).eq('profile_id',profileId)
      if (error) throw error
    }
  }

  async function save() {
    if (!selectedTeamIds.length || !form.date || !form.start) return setError('Kies minimaal één team, een datum en starttijd.')
    if (form.type==='game' && !competitionId) return setError('Kies een competitie of toernooi voor deze wedstrijd.')
    if (form.type==='game') { const comp=competitionChoices.find(c=>String(c.id)===String(competitionId)); const y=Number(String(form.date).slice(0,4)); if(comp&&Number(comp.season_year)!==y) return setError('De gekozen competitie hoort bij een ander seizoen. Kies de juiste competitie.'); if(comp?.team_id&&!selectedTeamIds.includes(String(comp.team_id))) return setError('De gekozen competitie hoort bij een ander team.') }
    if (audienceMode==='selected' && !selectedGuests.length) return setError('Selecteer minimaal één deelnemer voor deze training.')
    setBusy(true); setError('')
    const payload = { team_id:Number(selectedTeamIds[0]), type:form.type, competition_id:form.type==='game'?Number(competitionId):null, status:form.type==='game'?(event?.status||'scheduled'):'scheduled', audience_mode:form.type==='training'?audienceMode:'all', title:form.title.trim()||activityLabel, description:form.description.trim()||null, start_at:combineDateTime(form.date,form.start), end_at:form.end?combineDateTime(form.date,form.end):null, meet_at:form.meet?combineDateTime(form.date,form.meet):null, location_name:form.location_name.trim()||null, location_address:form.location_address.trim()||null, updated_at:new Date().toISOString() }
    try {
      let eventId = event?.id
      if (eventId) {
        const { error } = await supabase.from('events').update(payload).eq('id',eventId)
        if (error) throw error
        await syncRelations(eventId)
        await syncStaff(eventId)
      } else {
        const { data, error } = await supabase.from('events').insert({ ...payload, created_by:profile.id }).select('id').single()
        if (error) throw error
        eventId = data.id
        const { error: teamError } = await supabase.from('event_teams').insert(selectedTeamIds.map(team_id => ({ event_id:eventId, team_id:Number(team_id) })))
        if (teamError) { await supabase.from('events').delete().eq('id',eventId); throw teamError }
        if (selectedGuests.length) {
          const { error: guestError } = await supabase.from('event_participants').insert(selectedGuests.map(profile_id => ({ event_id:eventId, profile_id, added_by:profile.id })))
          if (guestError) throw guestError
        }
        await syncStaff(eventId)
        if (form.type === 'training' && repeat && repeatUntil) {
          const interval = Math.max(1, Number(repeatEvery || 1))
          const base = new Date(`${form.date}T12:00:00`)
          const until = new Date(`${repeatUntil}T23:59:59`)
          const copies = []
          for (let d = new Date(base.getTime() + interval*7*86400000); d <= until && copies.length < 52; d = new Date(d.getTime() + interval*7*86400000)) {
            const date = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`
            copies.push({ ...payload, start_at:combineDateTime(date,form.start), end_at:form.end?combineDateTime(date,form.end):null, meet_at:form.meet?combineDateTime(date,form.meet):null, created_by:profile.id })
          }
          if (copies.length) {
            const { data: created, error: repeatError } = await supabase.from('events').insert(copies).select('id')
            if (repeatError) throw repeatError
            const rels = (created || []).flatMap(row => selectedTeamIds.map(team_id => ({ event_id:row.id, team_id:Number(team_id) })))
            if (rels.length) { const { error: relError } = await supabase.from('event_teams').insert(rels); if (relError) throw relError }
            const guests = (created || []).flatMap(row => selectedGuests.map(profile_id => ({ event_id:row.id, profile_id, added_by:profile.id })))
            if (guests.length) { const { error: guestRepeatError } = await supabase.from('event_participants').insert(guests); if (guestRepeatError) throw guestRepeatError }
          }
        }
      }
      setBusy(false); onSaved()
    } catch (err) { setBusy(false); setError(err.message || 'Opslaan mislukt.') }
  }
  async function remove() {
    if (!event?.id || !window.confirm(`${eventTypeLabel(event)} verwijderen?`)) return
    setBusy(true); const {error} = await supabase.from('events').delete().eq('id',event.id); setBusy(false)
    if (error) setError(error.message); else onSaved()
  }
  return <div className="sheet-backdrop" onMouseDown={e => { if(e.target===e.currentTarget) onClose() }}><section className="admin-sheet training-sheet"><div className="sheet-handle"/><header className="sheet-header"><span className="sheet-icon-spacer"/><div className="sheet-title-center"><p className="eyebrow orange">{event?`${activityLabel.toUpperCase()} BEHEREN`:'NIEUWE ACTIVITEIT'}</p><h2>{event?`${activityLabel} aanpassen`:'Activiteit toevoegen'}</h2></div><button className="sheet-icon-button" onClick={onClose}><Icon name="close" /></button></header><div className="sheet-body"><div className="form-stack training-form">{!event&&<label>Soort activiteit<select value={form.type} onChange={e=>{const type=e.target.value;setForm(current=>({...current,type,title:current.title==='Training'||current.title==='Wedstrijd'?(type==='game'?'Wedstrijd':'Training'):current.title}))}}><option value="training">Training</option><option value="game">Wedstrijd</option></select></label>}<section className="audience-picker"><div className="picker-heading"><div><strong>Teams & deelnemers</strong><small>{invitedCount} deelnemer{invitedCount===1?'':'s'} uitgenodigd</small></div></div><div className="team-checkbox-list">{selectableTeams.map(team => <label className="team-check" key={team.id}><input type="checkbox" checked={selectedTeamIds.includes(String(team.id))} onChange={() => toggleTeam(team.id)} /><span><strong>{team.name}</strong><small>{capitalize(team.sport)}</small></span></label>)}</div>{!selectableTeams.length && <div className="admin-empty">Je hebt geen teams waarvoor je activiteiten kunt beheren.</div>}{form.type==='training'&&selectedTeamIds.length>0&&<div className="training-group-picker"><div className="picker-heading"><div><strong>Wie trainen er?</strong><small>Kies het hele team of een gerichte groep</small></div></div><div className="training-group-options">{[['all','Hele team'],['pitchers','Pitchers'],['catchers','Catchers'],['battery','Pitchers & catchers'],['manual','Zelf kiezen']].map(([value,label])=><button type="button" key={value} className={(value==='all'&&audienceMode==='all')||(value==='manual'&&audienceMode==='selected')?'active':''} onClick={()=>chooseAudience(value)}>{label}</button>)}</div>{audienceMode==='selected'&&<div className="participant-check-list">{teamPlayers.map(person=><label className="team-check" key={person.id}><input type="checkbox" checked={selectedGuests.includes(person.id)} onChange={()=>toggleParticipant(person.id)}/><span><strong>{personName(person)}</strong><small>{playerSportLine(person)}</small></span></label>)}</div>}</div>}<div className="guest-picker"><div className="picker-heading"><div><strong>Extra deelnemers</strong><small>Voor iemand die een keer aansluit</small></div></div>{selectedGuests.length>0 && <div className="selected-guests">{selectedGuests.map(id => { const person=profiles.find(p => p.id===id); return <button key={id} type="button" onClick={() => removeGuest(id)}>{personName(person)} <span>×</span></button> })}</div>}<PersonSearch value={guestSearch} onChange={setGuestSearch} placeholder="Zoek persoon" />{guestSearch.trim().length>=3 && <div className="guest-results">{guestCandidates.slice(0,10).map(person => <button type="button" key={person.id} onClick={() => addGuest(person.id)}><span className="member-avatar small">{initials(person)}</span><span><strong>{personName(person)}</strong><small>{profileTeamNames(person.id)}</small></span><span>+ Toevoegen</span></button>)}{!guestCandidates.length && <div className="admin-empty">Geen spelers gevonden.</div>}</div>}</div></section>{form.type==='game'&&<section className="competition-picker-card"><div className="picker-heading"><div><strong>Competitie / toernooi</strong><small>FOYS-wedstrijden vallen automatisch onder KNBSB. Handmatige wedstrijden koppel je hier.</small></div></div><label>Competitie<select value={competitionId} onChange={e=>{if(e.target.value==='__new__'){setNewCompetition({name:'',type:'friendly'});setCompetitionId('')}else{setCompetitionId(e.target.value);setNewCompetition(null)}}}><option value="">Kies competitie…</option>{competitionChoices.filter(c=>!c.team_id||selectedTeamIds.includes(String(c.team_id))).filter(c=>Number(c.season_year)===Number((form.date||new Date().getFullYear().toString()).slice(0,4))).map(c=><option key={c.id} value={c.id}>{c.name}</option>)}<option value="__new__">+ Nieuwe competitie / toernooi</option></select></label>{newCompetition&&<div className="competition-create-inline"><label>Naam<input value={newCompetition.name} onChange={e=>setNewCompetition({...newCompetition,name:e.target.value})} placeholder="Bijv. Indoor Cup 2026"/></label><label>Type<select value={newCompetition.type} onChange={e=>setNewCompetition({...newCompetition,type:e.target.value})}><option value="friendly">Oefenwedstrijden</option><option value="tournament">Toernooi</option><option value="cup">Beker</option><option value="competition">Competitie</option><option value="other">Overig</option></select></label><button type="button" className="secondary orange-outline" disabled={busy||!newCompetition.name.trim()||!selectedTeamIds.length} onClick={async()=>{setBusy(true);setError('');const year=Number((form.date||new Date().getFullYear().toString()).slice(0,4));const {data,error}=await supabase.from('competitions').insert({team_id:Number(selectedTeamIds[0]),season_year:year,name:newCompetition.name.trim(),competition_type:newCompetition.type,source:'manual',created_by:profile.id}).select('id,name,season_year,team_id,competition_type,source').single();setBusy(false);if(error)return setError(error.message);setCreatedCompetition(data);setCompetitionId(String(data.id));setNewCompetition(null)}}>Competitie aanmaken</button></div>}</section>}<label>Titel<input value={form.title} onChange={e => setForm({...form,title:e.target.value})}/></label><div className="form-two equal-fields"><label>Datum<input type="date" value={form.date} onChange={e => setForm({...form,date:e.target.value})}/></label><label>Verzameltijd<input type="time" value={form.meet} onChange={e => setForm({...form,meet:e.target.value})}/></label></div><div className="form-two equal-fields"><label>Starttijd<input type="time" value={form.start} onChange={e => setForm({...form,start:e.target.value})}/></label><label>Eindtijd<input type="time" value={form.end} onChange={e => setForm({...form,end:e.target.value})}/></label></div>{!event && form.type==='training' && <section className="repeat-card"><label className="repeat-toggle"><span><strong>Herhalen</strong><small>Maak automatisch meerdere trainingen aan</small></span><input type="checkbox" checked={repeat} onChange={e => setRepeat(e.target.checked)} /></label>{repeat && <div className="form-two equal-fields"><label>Herhaal elke<select value={repeatEvery} onChange={e => setRepeatEvery(e.target.value)}><option value="1">1 week</option><option value="2">2 weken</option><option value="3">3 weken</option><option value="4">4 weken</option></select></label><label>Eindigt<input type="date" value={repeatUntil} min={form.date} onChange={e => setRepeatUntil(e.target.value)} /></label></div>}</section>}<label>Locatie<input value={form.location_name} onChange={e => setForm({...form,location_name:e.target.value})} placeholder="Bijv. Van der Aart Sportpark"/></label><label>Adres<input value={form.location_address} onChange={e => setForm({...form,location_address:e.target.value})} placeholder="Straat, plaats"/></label><label>Omschrijving<textarea rows="4" value={form.description} onChange={e => setForm({...form,description:e.target.value})} placeholder={form.type==='game'?'Tegenstander of aanvullende wedstrijdinformatie':'Wat gaan we trainen?'}/></label>{error && <div className="notice error">{error}</div>}<button className="primary" disabled={busy||!selectableTeams.length} onClick={save}>{busy?'Opslaan…':'Opslaan'}</button>{event?.type==='game' && <button className="secondary orange-outline" disabled={busy} onClick={async()=>{const next=event.status==='cancelled'?'scheduled':'cancelled';if(next==='cancelled'&&!window.confirm('Wedstrijd aflassen? De wedstrijd blijft in de historie staan, maar telt niet mee als gespeeld.'))return;setBusy(true);const {error}=await supabase.from('events').update({status:next,updated_at:new Date().toISOString()}).eq('id',event.id);setBusy(false);if(error)setError(error.message);else onSaved()}}>{event.status==='cancelled'?'Afgelasting terugdraaien':'Wedstrijd aflassen'}</button>}{event && <button className="secondary orange-outline" disabled={busy} onClick={remove}>{activityLabel} verwijderen</button>}</div></div></section></div>
}

export function AbsenceModal({ event, reason, setReason, busy, onCancel, onConfirm }) {
  return <div className="modal-backdrop"><section className="confirm-modal"><span className="confirm-icon"><Icon name="calendar" /></span><h2>Afmelden bevestigen</h2><p>Je meldt je af voor <strong>{event.title}</strong> op {formatShortDate(event.start)}.</p><label>Reden van afmelding<textarea rows="4" value={reason} onChange={e => setReason(e.target.value)} placeholder="Waarom kun je niet aanwezig zijn?" required /></label><div className="modal-actions"><button className="secondary" onClick={onCancel} disabled={busy}>Annuleren</button><button className="danger-solid" onClick={onConfirm} disabled={busy}>{busy?'Opslaan…':'Afmelding bevestigen'}</button></div></section></div>
}

export function PlayerInvitationCards({ session, requests = [], candidates = [], teams = [], onRefresh }) {
  const mine=candidates.filter(c=>c.profile_id===session?.user?.id && ['invited','available','confirmed'].includes(c.response))
  if(!mine.length) return null
  async function respond(candidate,response){
    await supabase.rpc('respond_player_request_candidate',{candidate_id: candidate.id, new_response: response})
    await onRefresh?.()
  }
  return <section className="player-invite-stack"><p className="eyebrow orange">UITNODIGINGEN</p>{mine.map(c=>{const req=requests.find(r=>r.id===c.request_id);if(!req)return null;return <article className="player-invite-card" key={c.id}><div className="player-invite-copy"><span>Uitnodiging om mee te spelen</span><h3>{req.event_title}</h3><p><strong>{req.position||`${req.slots_needed||1} invaller${Number(req.slots_needed)===1?'':'s'} gezocht`}</strong></p><small>{formatLongDate(req.event_start)} · {formatTimeRange(req.event_start,req.event_end)}</small>{req.event_meet_at&&<small>Verzamelen {formatClock(req.event_meet_at)}</small>}{req.event_location&&<small>{req.event_location}{req.event_address?` · ${req.event_address}`:''}</small>}</div>{c.response==='invited'?<div className="player-invite-actions"><button className="primary" onClick={()=>respond(c,'available')}>Ik kan</button><button className="secondary" onClick={()=>respond(c,'unavailable')}>Ik kan niet</button></div>:<div className="invite-response-state">{c.response==='confirmed'?'Je bent bevestigd voor deze activiteit.':'Je hebt aangegeven dat je kunt. De coach bevestigt wie meegaat.'}</div>}</article>})}</section>
}

export function StaffInvitations({ session, events = [], onChanged }) {
  const [rows,setRows]=useState([])
  useEffect(()=>{if(!session?.user?.id)return;supabase.from('event_staff_assignments').select('*,club_staff!inner(profile_id,staff_role)').then(({data})=>setRows((data||[]).filter(row=>row.club_staff?.profile_id===session.user.id)))},[session?.user?.id,events])
  async function respond(id,status){const {error}=await supabase.rpc('respond_event_staff_assignment',{assignment_id:id,new_status:status});if(!error){setRows(current=>current.map(row=>row.id===id?{...row,status}:row));onChanged?.()}}
  const open=rows.filter(row=>['invited','available','confirmed'].includes(row.status))
  if(!open.length)return null
  return <section className="player-invite-stack staff-invite-stack"><p className="eyebrow orange">VRIJWILLIGERSUITNODIGINGEN</p>{open.map(row=>{const event=events.find(item=>Number(item.id)===Number(row.event_id));return <article className="player-invite-card" key={row.id}><div className="player-invite-copy"><span>{staffRoleLabel(row.task_role)}</span><h3>{event?.title||'Clubactiviteit'}</h3>{event&&<small>{formatLongDate(event.start)} · {formatTimeRange(event.start,event.end)}</small>}</div>{row.status==='invited'?<div className="player-invite-actions"><button className="primary" onClick={()=>respond(row.id,'available')}>Ik kan</button><button className="secondary" onClick={()=>respond(row.id,'unavailable')}>Ik kan niet</button></div>:<div className="invite-response-state">{row.status==='confirmed'?'Je bent bevestigd.':'Beschikbaar doorgegeven; de coach bevestigt.'}</div>}</article>})}</section>
}

export function StaffPlanner({ session, events = [], onClose, onChanged }) {
  const [staff,setStaff]=useState([]), [rows,setRows]=useState([]), [eventId,setEventId]=useState(''), [busy,setBusy]=useState(false), [feedback,setFeedback]=useState('')
  useEffect(()=>{Promise.all([supabase.from('club_staff').select('id,profile_id,staff_role,label,profiles(id,first_name,last_name)').eq('is_active',true),supabase.from('event_staff_assignments').select('*')]).then(([a,b])=>{setStaff(a.data||[]);setRows(b.data||[])})},[])
  const selected=rows.filter(row=>String(row.event_id)===String(eventId))
  async function toggle(person){if(!eventId)return setFeedback('Kies eerst een activiteit.');setBusy(true);const existing=selected.find(row=>row.club_staff_id===person.id);const result=existing?await supabase.from('event_staff_assignments').delete().eq('id',existing.id):await supabase.from('event_staff_assignments').insert({event_id:Number(eventId),club_staff_id:person.id,task_role:person.staff_role,status:'invited',invited_by:session.user.id}).select('*').single();setBusy(false);if(result.error)return setFeedback(result.error.message);setRows(current=>existing?current.filter(row=>row.id!==existing.id):[...current,result.data]);if(!existing){try{await fetch('/api/push/staff-assignment',{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${session.access_token}`},body:JSON.stringify({assignmentId:result.data.id})})}catch{}}setFeedback(existing?'Vrijwilliger verwijderd.':'Uitnodiging toegevoegd en push verstuurd.');onChanged?.()}
  async function confirm(row){const {data,error}=await supabase.rpc('confirm_event_staff_assignment',{assignment_id:row.id});if(error)return setFeedback(error.message);setRows(current=>current.map(item=>item.id===row.id?data:item));setFeedback('Vrijwilliger bevestigd.');onChanged?.()}
  const chosenEvent=events.find(event=>String(event.id)===String(eventId));const hasScorer=selected.some(row=>row.task_role==='scorer');const hasTrainer=selected.some(row=>['trainer','pitching_trainer','catching_trainer'].includes(row.task_role))
  return <SettingsModal title="Vrijwilligers plannen" onClose={onClose}><div className="form-stack"><label>Activiteit<select value={eventId} onChange={e=>setEventId(e.target.value)}><option value="">Kies training of wedstrijd</option>{events.map(event=><option key={event.id} value={event.id}>{formatShortDate(event.start)} · {event.title}</option>)}</select></label>{chosenEvent&&<div className="staff-role-warning">{chosenEvent.type==='game'&&!hasScorer?'Nog geen scoorder gekoppeld.':chosenEvent.type==='training'&&!hasTrainer?'Nog geen trainer gekoppeld.':'Benodigde basisrol is bezet.'}</div>}<div className="participant-check-list">{staff.map(person=>{const assignment=selected.find(row=>row.club_staff_id===person.id);return <article className="team-check" key={person.id}><label><input type="checkbox" checked={Boolean(assignment)} disabled={busy} onChange={()=>toggle(person)}/><span><strong>{personName(person.profiles)}</strong><small>{staffRoleLabel(person.staff_role)}{person.label?` · ${person.label}`:''}</small></span></label>{assignment?.status==='available'&&<button type="button" className="mini-action" onClick={()=>confirm(assignment)}>Bevestigen</button>}{assignment?.status==='confirmed'&&<span className="active-badge">Bevestigd</span>}</article>})}</div>{!staff.length&&<div className="admin-empty">Beheerder moet eerst vrijwilligers toevoegen.</div>}{feedback&&<div className="push-feedback">{feedback}</div>}</div></SettingsModal>
}
