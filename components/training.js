'use client'

import { selectedTeamSeason, competitionsForSeason, dateYear } from '../lib/seasons.mjs'

import { DialogFocus } from './dialog-focus'

import { useEffect, useRef, useState } from 'react'
import {stableSnapshot} from '../lib/ui-layout.mjs'
import { eventTypeLabel, sortOgTeams } from '../lib/events'
import { capitalize, combineDateTime, formatClock, formatLongDate, formatShortDate, formatTimeRange, normalizeMatchText, toDateInput, toTimeInput } from '../lib/format'
import { initials, personMatchesSearch, personName, playerSportLine, staffRoleLabel } from '../lib/people'
import { supabase } from '../lib/supabase'
import { hasTeamRight, hasEventRight } from '../lib/og-rights.mjs'
import { Icon, PersonSearch, SettingsModal } from './ui'

export function TrainingEditor({ profile, teams, competitions = [], profiles, memberships, event, defaultTeamId, onCompetitionsChanged, onClose, onSaved }) {
  const [directoryTeams, setDirectoryTeams] = useState([])
  const [clubSeasons,setClubSeasons]=useState([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [guestSearch, setGuestSearch] = useState('')
  const [scope,setScope]=useState('one')
  const [repeat, setRepeat] = useState(false)
  const [repeatEvery, setRepeatEvery] = useState('1')
  const [repeatUntil, setRepeatUntil] = useState('')
  const [selectedTeamIds, setSelectedTeamIds] = useState(() => (event?.teamIds?.length ? event.teamIds.map(String) : event?.teamId ? [String(event.teamId)] : defaultTeamId!=null ? [String(defaultTeamId)] : teams.length===1 ? [String(teams[0].id)] : []))
  const [selectedGuests, setSelectedGuests] = useState(() => event?.guestProfileIds ?? [])
  const [audienceMode, setAudienceMode] = useState(() => event?.audienceMode || 'all')
  const [clubStaff, setClubStaff] = useState([])
  const [staffAssignments, setStaffAssignments] = useState([])
  const [selectedStaff, setSelectedStaff] = useState([])
  const [competitionId, setCompetitionId] = useState(() => event?.competitionId ? String(event.competitionId) : '')
  const [newCompetition, setNewCompetition] = useState(null)
  const [competitionChoices,setCompetitionChoices]=useState(competitions)
  const [competitionLoading,setCompetitionLoading]=useState(true)
  const [competitionError,setCompetitionError]=useState('')
  const [locations,setLocations]=useState([])
  const [otherTeamsOpen,setOtherTeamsOpen]=useState(false)
  const [guestsOpen,setGuestsOpen]=useState(false)
  const [descriptionOpen,setDescriptionOpen]=useState(Boolean(event?.description))
  const [audienceChoice,setAudienceChoice]=useState(event?.audienceMode==='selected'?'manual':'all')
  const [form, setForm] = useState(() => event ? {
    type:event.type||'training', title:event.title||eventTypeLabel(event), date:toDateInput(event.start), start:toTimeInput(event.start), end:toTimeInput(event.end), meet:toTimeInput(event.meetAt), location_name:event.location||'', location_address:event.locationAddress||'', description:event.description||''
  } : { type:profile?.role!=='admin'&&!teams.some(t=>hasTeamRight(t,'training'))?'game':'training', title:profile?.role!=='admin'&&!teams.some(t=>hasTeamRight(t,'training'))?'Wedstrijd':'Training', date:'', start:'', end:'', meet:'', location_name:'', location_address:'', description:'' })
  const activityLabel = form.type === 'game' ? 'Wedstrijd' : 'Training'
  const formSnapshot=stableSnapshot({form,selectedTeamIds,selectedGuests,audienceMode,competitionId,repeat,repeatEvery,repeatUntil,newCompetition})
  const originalSnapshot=useRef(formSnapshot)
  function requestClose(){if(busy)return;if(formSnapshot!==originalSnapshot.current&&!window.confirm('Onopgeslagen wijzigingen verlaten?'))return;onClose()}

  useEffect(() => {
    supabase.from('teams').select('id,name,sport,is_active,season_id,seasons(name,is_active)').order('name').then(({data,error}) => {if(error)setError(error.message);else setDirectoryTeams(data??[])})
    supabase.from('seasons').select('id,name,is_active').then(({data,error})=>{if(!error)setClubSeasons(data||[])})
    supabase.from('competitions').select('*').order('season_year',{ascending:false}).order('name').then(({data,error})=>{setCompetitionLoading(false);if(error)setCompetitionError(error.message);else setCompetitionChoices(data||[])})
    supabase.from('club_locations').select('id,name,address').eq('is_active',true).order('name').then(({data})=>setLocations(data||[]))

  }, [])

  const specialistContentOnly=Boolean(event?.type==='training'&&profile?.role!=='admin'&&teams.some(t=>t.specialist_only&&hasEventRight(t,event,'training')&&!hasTeamRight(t,'training')))
  const originalTeamIds=new Set((event?.teamIds?.length?event.teamIds:event?.teamId?[event.teamId]:[]).map(String))
  const selectableTeams = sortOgTeams(directoryTeams.filter(team=>(originalTeamIds.has(String(team.id))||(team.is_active!==false&&team.seasons?.is_active!==false))&&(profile?.role==='admin'||teams.some(own=>Number(own.id)===Number(team.id)&&(hasTeamRight(own,form.type)||specialistContentOnly&&originalTeamIds.has(String(own.id))&&hasEventRight(own,event,'training'))))))

  const selectedTeamMemberIds = new Set(memberships.filter(m => selectedTeamIds.includes(String(m.team_id))&&m.member_role==='player').map(m => m.profile_id))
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
    setAudienceChoice(mode)
    setAudienceMode(mode==='all'?'all':'selected')
    if(mode==='all') return setSelectedGuests([])
    if(mode==='manual') return
    const wanted = mode==='pitchers'?['p']:mode==='catchers'?['c']:['p','c']
    setSelectedGuests(teamPlayers.filter(person=>positionCodes(person).some(code=>wanted.includes(code))).map(person=>person.id))
  }
  function toggleParticipant(id){setAudienceChoice('manual');setAudienceMode('selected');setSelectedGuests(current=>current.includes(id)?current.filter(value=>value!==id):[...current,id])}
  function addGuest(id) { setSelectedGuests(current => [...current,id]); setGuestSearch('') }
  function removeGuest(id) { setSelectedGuests(current => current.filter(v => v!==id)) }
  function toggleStaff(person) {
    setSelectedStaff(current => current.some(row=>row.club_staff_id===person.id) ? current.filter(row=>row.club_staff_id!==person.id) : [...current,{club_staff_id:person.id,task_role:person.staff_role}])
  }

  const {year,conflict:seasonConflict}=selectedTeamSeason(selectedTeamIds,directoryTeams.length?directoryTeams:teams,clubSeasons)
  const dateMismatch=Boolean(year&&dateYear(form.date)&&dateYear(form.date)!==year)
  const availableCompetitions=competitionsForSeason(competitionChoices,selectedTeamIds,year,event?.competitionId)
  useEffect(()=>{if(competitionId&&year&&!competitionLoading&&!availableCompetitions.some(c=>String(c.id)===competitionId))setCompetitionId('')},[year,selectedTeamIds.join(','),competitionLoading,competitionChoices])
  function updateForm(key,value){setForm(current=>({...current,[key]:value}))}
  function changeType(type){setForm(current=>({...current,type,title:current.title==='Training'||current.title==='Wedstrijd'?(type==='game'?'Wedstrijd':'Training'):current.title}));if(type==='game'){setAudienceMode('all');setAudienceChoice('all');setSelectedGuests(current=>current.filter(id=>!selectedTeamMemberIds.has(id)))}}
  async function createCompetition(){
    if(busy||!year||seasonConflict||!selectedTeamIds.length||!newCompetition?.name.trim())return
    setBusy(true);setCompetitionError('')
    try{
      const teamId=Number(selectedTeamIds[0]),name=newCompetition.name.trim()
      const {data:existing,error:readError}=await supabase.from('competitions').select('*').eq('season_year',year).eq('team_id',teamId)
      if(readError)throw readError
      const same=(existing||[]).find(c=>c.name.trim().toLocaleLowerCase('nl')===name.toLocaleLowerCase('nl'))
      if(same?.is_active===false)throw Error('Deze competitie bestaat al maar is inactief. Activeer deze via Clubbeheer.')
      let item=same
      if(!item){const {data,error}=await supabase.from('competitions').insert({team_id:teamId,season_year:year,name,competition_type:newCompetition.type,source:'manual',created_by:profile.id}).select('*').single();if(error)throw error;item=data}
      setCompetitionChoices(old=>[...old.filter(c=>c.id!==item.id),item]);setCompetitionId(String(item.id));setNewCompetition(null)
      if(onCompetitionsChanged)await onCompetitionsChanged()
    }catch(e){setCompetitionError(e.message||'Competitie aanmaken mislukt.')}
    finally{setBusy(false)}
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
    if(busy)return
    if(specialistContentOnly){
      setBusy(true);setError('');const {data,error}=await supabase.from('events').update({title:form.title.trim()||'Training',description:form.description.trim()||null,location_name:form.location_name.trim()||null,location_address:form.location_address.trim()||null,updated_at:new Date().toISOString()}).eq('id',event.id).select('id').single();setBusy(false);if(error||!data)setError(error?.message||'Geen rechten voor deze training.');else await onSaved();return
    }
    if (!selectedTeamIds.length || !form.date || !form.start) return setError('Kies minimaal één team, een datum en starttijd.')
    if(selectedTeamIds.some(id=>!selectableTeams.some(team=>String(team.id)===id)))return setError('Kies een geldig team.')
    if(form.end&&form.end<form.start)return setError('De eindtijd ligt voor de starttijd.')
    if(form.meet&&form.meet>form.start)return setError('De verzameltijd ligt na de starttijd.')
    if (form.type==='game' && seasonConflict) return setError('Kies teams uit hetzelfde seizoen voor een wedstrijd.')
    if (form.type==='game' && !year) return setError('Het seizoen van het gekozen team is niet bekend. Controleer het team in Clubbeheer.')
    if (form.type==='game' && (!competitionId||competitionLoading||!availableCompetitions.some(c=>String(c.id)===competitionId))) return setError('Kies een competitie of toernooi voor deze wedstrijd.')
    if (form.type==='game') { const comp=competitionChoices.find(c=>String(c.id)===String(competitionId)); const y=year; if(comp&&Number(comp.season_year)!==y) return setError('De gekozen competitie hoort bij een ander seizoen. Kies de juiste competitie.'); if(comp?.team_id&&!selectedTeamIds.includes(String(comp.team_id))) return setError('De gekozen competitie hoort bij een ander team.') }
    if(form.type==='training'&&repeat&&(!repeatUntil||repeatUntil<=form.date))return setError('Kies een einddatum na de eerste training.')
    if (form.type==='training' && audienceMode==='selected' && !selectedGuests.length) return setError('Selecteer minimaal één deelnemer voor deze training.')
    if(form.type==='game'&&dateMismatch&&!window.confirm('Let op: de wedstrijddatum '+form.date+' valt in kalenderjaar '+dateYear(form.date)+', maar het team speelt in seizoen '+year+'. Wil je deze datum bewust gebruiken?'))return
    setBusy(true); setError('')
    const payload = { team_id:Number(selectedTeamIds[0]), type:form.type, competition_id:form.type==='game'?Number(competitionId):null, status:form.type==='game'?(event?.status||'scheduled'):'scheduled', audience_mode:form.type==='training'?audienceMode:'all', title:form.title.trim()||activityLabel, description:form.description.trim()||null, start_at:combineDateTime(form.date,form.start), end_at:form.end?combineDateTime(form.date,form.end):null, meet_at:form.meet?combineDateTime(form.date,form.meet):null, location_name:form.location_name.trim()||null, location_address:form.location_address.trim()||null, updated_at:new Date().toISOString() }
    try {
      if(!event?.id&&form.type==='training'&&repeat&&repeatUntil){
        const interval=Math.max(1,Number(repeatEvery||1)),base=new Date(form.date+'T12:00:00'),until=new Date(repeatUntil+'T23:59:59'),rows=[]
        for(let d=new Date(base);d<=until&&rows.length<53;d.setDate(d.getDate()+interval*7)){
          const date=`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`
          rows.push({...payload,start_at:combineDateTime(date,form.start),end_at:form.end?combineDateTime(date,form.end):null,meet_at:form.meet?combineDateTime(date,form.meet):null})
        }
        if(rows.length<2)throw Error('Kies een einddatum met minimaal twee trainingen.')
        const {error}=await supabase.rpc('og_create_training_series',{p_rows:rows,p_team_ids:selectedTeamIds.map(Number),p_guests:selectedGuests})
        if(error)throw error
        await onSaved();setBusy(false);return
      }
      let eventId = event?.id
      if (eventId && event?.seriesId && scope!=='one') {
        if (stableSnapshot([...selectedTeamIds].sort())!==stableSnapshot((event.teamIds||[event.teamId]).map(String).sort()) || stableSnapshot([...selectedGuests].sort())!==stableSnapshot([...(event.guestProfileIds||[])].sort()) || audienceMode!==event.audienceMode) throw Error('Wijzig deelnemers of teams per afzonderlijke training.')
        if(!window.confirm(scope==='all'?'Alle trainingen in deze reeks aanpassen, ook eerdere trainingen?':'Deze en alle volgende trainingen aanpassen?')){setBusy(false);return}
        const {error}=await supabase.rpc('og_edit_training_series',{p_id:eventId,p_scope:scope,p_patch:payload,p_cancel:false})
        if(error)throw error
      } else if (eventId) {
        if (form.type==='game' && form.meet!==toTimeInput(event.meetAt)) payload.meet_override=true
        const { data,error } = await supabase.from('events').update(payload).eq('id',eventId).select('id').single()
        if (error||!data) throw error||Error('Geen rechten voor deze activiteit.')
        await syncRelations(eventId)
      } else {
        if (form.type==='training'&&repeat&&repeatUntil) payload.training_series_id=crypto.randomUUID()
        if(form.type==='game'&&form.meet)payload.meet_override=true
        const { data, error } = await supabase.from('events').insert({ ...payload, created_by:profile.id }).select('id').single()
        if (error) throw error
        eventId = data.id
        const { error: teamError } = await supabase.from('event_teams').insert(selectedTeamIds.map(team_id => ({ event_id:eventId, team_id:Number(team_id) })))
        if (teamError) { await supabase.from('events').delete().eq('id',eventId); throw teamError }
        if (selectedGuests.length) {
          const { error: guestError } = await supabase.from('event_participants').insert(selectedGuests.map(profile_id => ({ event_id:eventId, profile_id, added_by:profile.id })))
          if (guestError) throw guestError
        }
        if (form.type === 'training' && repeat && repeatUntil) {
          const interval = Math.max(1, Number(repeatEvery || 1))
          const base = new Date(`${form.date}T12:00:00`)
          const until = new Date(`${repeatUntil}T23:59:59`)
          const copies = []
          const first = new Date(base); first.setDate(first.getDate()+interval*7)
          for (let d = first; d <= until && copies.length < 52; d.setDate(d.getDate()+interval*7)) {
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
      if(form.type==='game'){for(const teamId of new Set([payload.team_id,event?.teamId].filter(Boolean))){const {error}=await supabase.rpc('og_refresh_team_meets',{p_team:teamId});if(error)throw error}}
      await onSaved(); setBusy(false)
    } catch (err) { setBusy(false); setError(err.message || 'Opslaan mislukt.') }
  }
  async function remove() {
    if (!event?.id || !window.confirm(event.type==='training'?'Geselecteerde training(en) aflassen? Aanwezigheid blijft bewaard.':`${eventTypeLabel(event)} verwijderen?`)) return
    setBusy(true); const {error} = event.type==='training'?await supabase.rpc('og_edit_training_series',{p_id:event.id,p_scope:scope,p_patch:{},p_cancel:true}):await supabase.from('events').delete().eq('id',event.id); setBusy(false)
    if (error) setError(error.message); else onSaved()
  }
  function teamRow(team){const checked=selectedTeamIds.includes(String(team.id));const count=memberships.filter(m=>String(m.team_id)===String(team.id)&&m.member_role==='player').length;return <label className={'activity-choice'+(checked?' selected':'')} key={team.id}><input type="checkbox" checked={checked} onChange={()=>toggleTeam(team.id)}/><span>{team.name}<small>{capitalize(team.sport)} · {count} spelers</small></span></label>}
  if(specialistContentOnly)return <div className="sheet-backdrop"><section className="admin-sheet training-sheet" role="dialog" aria-modal="true"><DialogFocus onClose={requestClose}/><header className="sheet-header"><h2>Training aanpassen</h2><button className="sheet-icon-button" onClick={requestClose}><Icon name="close"/></button></header><div className="sheet-body form-stack"><p>Jouw toegewezen training · {formatShortDate(event.start)}</p><label>Titel<input value={form.title} onChange={e=>updateForm('title',e.target.value)}/></label><label>Omschrijving<textarea value={form.description} onChange={e=>updateForm('description',e.target.value)}/></label><label>Locatie<input value={form.location_name} onChange={e=>updateForm('location_name',e.target.value)}/></label><label>Adres<input value={form.location_address} onChange={e=>updateForm('location_address',e.target.value)}/></label>{error&&<p role="alert">{error}</p>}<button className="primary" disabled={busy} onClick={save}>Opslaan</button></div></section></div>
  return <div className="sheet-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)requestClose()}}>
    <section className="admin-sheet training-sheet activity-editor" role="dialog" aria-modal="true" aria-label={event?activityLabel+' aanpassen':'Activiteit toevoegen'}><DialogFocus onClose={requestClose}/>
      <div className="sheet-handle"/>
      <header className="sheet-header"><span className="sheet-icon-spacer"/><div className="sheet-title-center"><p className="eyebrow orange">{event?'ACTIVITEIT BEHEREN':'NIEUWE ACTIVITEIT'}</p><h2>{event?activityLabel+' aanpassen':'Activiteit toevoegen'}</h2></div><button type="button" className="sheet-icon-button" disabled={busy} onClick={requestClose} aria-label="Sluiten"><Icon name="close"/></button></header>
      <div className="sheet-body"><div className="form-stack training-form activity-form">
        {!event&&<div className="activity-type-tabs" aria-label="Soort activiteit">{[['training','Training'],['game','Wedstrijd']].filter(([key])=>profile?.role==='admin'||teams.some(t=>hasTeamRight(t,key))).map(([value,label])=><button type="button" key={value} aria-pressed={form.type===value} className={form.type===value?'active':''} onClick={()=>changeType(value)}>{label}</button>)}</div>}
        {event?.seriesId&&<section className="activity-block"><label>Wijzigingen toepassen op<select value={scope} onChange={e=>setScope(e.target.value)}><option value="one">Alleen deze training</option><option value="future">Deze en volgende trainingen</option><option value="all">Alle trainingen in de reeks</option></select></label></section>}
        <section className="activity-block"><h3>{activityLabel}gegevens</h3>
          <label>Titel<input value={form.title} onChange={e=>updateForm('title',e.target.value)}/></label>
          <label>Datum<input type="date" value={form.date} onChange={e=>updateForm('date',e.target.value)}/></label>
          <div className="activity-time-grid">{[['meet','Verzamelen'],['start','Starttijd'],['end','Eindtijd']].map(([key,label])=><label key={key}>{label}<input type="time" value={form[key]} disabled={key==='meet'&&form.type==='game'&&profile?.role!=='admin'&&!teams.some(t=>selectedTeamIds.includes(String(t.id))&&hasTeamRight(t,'meet'))} onChange={e=>updateForm(key,e.target.value)}/></label>)}</div>
        </section>
        <section className="activity-block"><div className="activity-block-head"><h3>Teams & deelnemers</h3><span>{invitedCount} spelers / deelnemers</span></div>
          <div className="activity-team-list">{selectableTeams.filter(t=>selectedTeamIds.includes(String(t.id))).map(teamRow)}</div>
          <button type="button" className="activity-disclosure" aria-expanded={otherTeamsOpen} onClick={()=>setOtherTeamsOpen(v=>!v)}>{selectedTeamIds.length?'Ander team toevoegen':'Kies een team'} <span>{otherTeamsOpen?'−':'+'}</span></button>
          {(otherTeamsOpen||!selectedTeamIds.length)&&<div className="activity-team-list">{selectableTeams.filter(t=>!selectedTeamIds.includes(String(t.id))).map(teamRow)}</div>}
          {!selectableTeams.length&&<p className="muted">Geen beschikbare teams.</p>}
          {form.type==='training'&&selectedTeamIds.length>0&&<div className="activity-subblock"><label>Wie trainen er?<select value={audienceChoice} onChange={e=>chooseAudience(e.target.value)}>{[['all','Hele team'],['pitchers','Pitchers'],['catchers','Catchers'],['battery','Pitchers & catchers'],['manual','Zelf kiezen']].map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label>
            {audienceMode==='selected'&&<div className="activity-team-list activity-player-list">{teamPlayers.map(person=>{const checked=selectedGuests.includes(person.id);return <label key={person.id} className={'activity-choice'+(checked?' selected':'')}><input type="checkbox" checked={checked} onChange={()=>toggleParticipant(person.id)}/><span>{personName(person)}<small>{playerSportLine(person)}</small></span></label>})}</div>}
          </div>}
          <button type="button" className="activity-disclosure" aria-expanded={guestsOpen} onClick={()=>setGuestsOpen(v=>!v)}>Extra deelnemers <span>{guestsOpen?'−':'+'}</span></button>
          {selectedGuests.filter(id=>!selectedTeamMemberIds.has(id)).length>0&&<div className="selected-guests">{selectedGuests.filter(id=>!selectedTeamMemberIds.has(id)).map(id=><button type="button" key={id} onClick={()=>removeGuest(id)}>{personName(profiles.find(p=>p.id===id))} ×</button>)}</div>}
          {guestsOpen&&<div><PersonSearch value={guestSearch} onChange={setGuestSearch} placeholder="Zoek persoon"/>{guestSearch.trim().length>=3&&<div className="guest-results">{guestCandidates.slice(0,10).map(person=><button type="button" key={person.id} onClick={()=>addGuest(person.id)}><span className="member-avatar small">{initials(person)}</span><span><strong>{personName(person)}</strong><small>{profileTeamNames(person.id)}</small></span><span>+ Toevoegen</span></button>)}{!guestCandidates.length&&<p className="muted">Geen spelers gevonden.</p>}</div>}</div>}
        </section>
        {form.type==='game'&&<section className="activity-block"><h3>Competitie / toernooi</h3>{year&&<p className="muted">Teamseizoen {year}</p>}{dateMismatch&&<p className="notice error" role="alert">Let op: datum in {dateYear(form.date)}, teamseizoen {year}. Controleer het jaartal.</p>}
          <label>Competitie{year?' · seizoen '+year:''}<select value={newCompetition?'__new__':competitionId} disabled={!year||!selectedTeamIds.length||competitionLoading} onChange={e=>{if(e.target.value==='__new__'){setNewCompetition({name:'',type:'friendly'});setCompetitionId('')}else{setCompetitionId(e.target.value);setNewCompetition(null)}}}><option value="">{competitionLoading?'Laden…':seasonConflict?'Kies teams uit hetzelfde seizoen':!selectedTeamIds.length?'Kies eerst een team':!year?'Seizoen onbekend':'Kies competitie…'}</option>{availableCompetitions.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}<option value="__new__">+ Nieuwe competitie / toernooi</option></select></label>
          {newCompetition&&<div className="activity-subblock"><p className="muted">Seizoen {year||'—'} · {selectableTeams.find(t=>String(t.id)===selectedTeamIds[0])?.name||'Kies team'}</p><label>Naam<input value={newCompetition.name} onChange={e=>setNewCompetition({...newCompetition,name:e.target.value})} placeholder="Naam competitie of toernooi"/></label><label>Type<select value={newCompetition.type} onChange={e=>setNewCompetition({...newCompetition,type:e.target.value})}>{[['friendly','Oefenwedstrijden'],['tournament','Toernooi'],['cup','Beker'],['competition','Competitie'],['other','Overig']].map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label><button type="button" className="secondary orange-outline" disabled={busy||!year||!selectedTeamIds.length||!newCompetition.name.trim()} onClick={createCompetition}>Competitie aanmaken</button></div>}
          {competitionError&&<p className="notice error" role="alert">{competitionError}</p>}
        </section>}
        <section className="activity-block"><h3>Locatie</h3>{locations.length>0&&<label>Opgeslagen locatie<select value={locations.find(l=>l.name===form.location_name&&l.address===(form.location_address||null))?.id||''} onChange={e=>{const l=locations.find(x=>String(x.id)===e.target.value);if(l)setForm(current=>({...current,location_name:l.name,location_address:l.address||''}))}}><option value="">Kies locatie of vul zelf in</option>{locations.map(l=><option key={l.id} value={l.id}>{l.name}</option>)}</select></label>}<label>Locatie<input value={form.location_name} onChange={e=>updateForm('location_name',e.target.value)} placeholder="Bijv. Van der Aart Sportpark"/></label><label>Adres<input value={form.location_address} onChange={e=>updateForm('location_address',e.target.value)} placeholder="Straat, plaats"/></label></section>
        {!event&&form.type==='training'&&<section className="activity-block"><label className="activity-choice"><input type="checkbox" checked={repeat} onChange={e=>setRepeat(e.target.checked)}/><span>Training herhalen</span></label>{repeat&&<div className="activity-two-grid"><label>Herhaal elke<select value={repeatEvery} onChange={e=>setRepeatEvery(e.target.value)}>{[1,2,3,4].map(n=><option key={n} value={n}>{n} {n===1?'week':'weken'}</option>)}</select></label><label>Eindigt<input type="date" value={repeatUntil} min={form.date} onChange={e=>setRepeatUntil(e.target.value)}/></label></div>}</section>}
        <button type="button" className="activity-disclosure" aria-expanded={descriptionOpen} onClick={()=>setDescriptionOpen(v=>!v)}>Omschrijving {descriptionOpen?'−':'+'}</button>
        {descriptionOpen&&<label>Omschrijving<textarea rows="3" value={form.description} onChange={e=>updateForm('description',e.target.value)} placeholder="Aanvullende informatie"/></label>}
        {event?.type==='game'&&<button type="button" className="secondary orange-outline" disabled={busy} onClick={async()=>{const next=event.status==='cancelled'?'scheduled':'cancelled';if(next==='cancelled'&&!window.confirm('Wedstrijd aflassen?'))return;setBusy(true);const {error}=await supabase.from('events').update({status:next,updated_at:new Date().toISOString()}).eq('id',event.id);if(!error){const {error:refreshError}=await supabase.rpc('og_refresh_team_meets',{p_team:event.teamId});if(refreshError){setBusy(false);setError(refreshError.message);return}}setBusy(false);if(error)setError(error.message);else onSaved()}}>{event.status==='cancelled'?'Afgelasting terugdraaien':'Wedstrijd aflassen'}</button>}
        {event&&<button type="button" className="secondary orange-outline" disabled={busy} onClick={remove}>{event.type==='training'?'Training(en) aflassen':activityLabel+' verwijderen'}</button>}
      </div></div>
      <footer className="activity-editor-footer">{error&&<div className="notice error" role="alert">{error}</div>}<div><span><strong>{selectedTeamIds.length} team(s) · {invitedCount} deelnemers</strong><small>{activityLabel}{form.date?' · '+formatShortDate(form.date+'T12:00:00'):''}</small></span><button type="button" className="primary" disabled={busy||!selectableTeams.length||competitionLoading&&form.type==='game'} onClick={save}>{busy?'Opslaan…':'Opslaan'}</button></div></footer>
    </section>
  </div>
}

export function AbsenceModal({ event, reason, setReason, busy, onCancel, onConfirm }) {
  return <div className="modal-backdrop"><section className="confirm-modal" role="dialog" aria-modal="true" aria-label="Afmelden bevestigen"><DialogFocus onClose={onCancel} closeOnEscape={!busy}/><span className="confirm-icon"><Icon name="calendar" /></span><h2>Afmelden bevestigen</h2><p>Je meldt je af voor <strong>{event.title}</strong> op {formatShortDate(event.start)}.</p><label>Reden van afmelding<textarea rows="4" value={reason} onChange={e => setReason(e.target.value)} placeholder="Waarom kun je niet aanwezig zijn?" required /></label><div className="modal-actions"><button className="secondary" onClick={onCancel} disabled={busy}>Annuleren</button><button className="danger-solid" onClick={onConfirm} disabled={busy}>{busy?'Opslaan…':'Afmelding bevestigen'}</button></div></section></div>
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
