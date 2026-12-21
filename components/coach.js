'use client'

import { useSessionPreference } from './use-session-preference'

import {attendanceParticipantIds} from '../lib/attendance-roster.mjs'
import { ActivityRow } from './activity-row'

import { useEffect, useState } from 'react'
import { eventKeyCandidates, eventTeamMatches, eventTransportKey, eventTypeLabel, findTransportEvent, ownGameAttendanceForEvent } from '../lib/events'
import { formatClock, formatShortDate, formatTimeRange } from '../lib/format'
import { personName, playerSportLine } from '../lib/people'
import { supabase } from '../lib/supabase'
import { ActivityDetailModal } from './agenda'
import { LineupWorkspace } from './lineup-workspace'
import { PlayerPreview } from './player-preview'
import { TrainingDetailModal } from './attendance'
import { CoachMessageModal, CoachStatEntryModal, CoachStatsModal, FinalizeAttendanceModal, NominatePlayersModal, PlayerRequestDetailModal, PlayerRequestModal } from './coach-modals'
import { PlayerProfileModal } from './player-profile'
import { SwingAnalyzerModal } from './swing'
import { effectiveRights,hasTeamRight,hasEventRight,canManageEvent,specialistAssigned } from '../lib/og-rights.mjs'
import { MeetSettings, LinkSeries, GameMeetEditor, TaskPlanner } from './team-operations'
import { StaffPlanner, TrainingEditor } from './training'
import { EmptyState, Icon, ProfileAvatar, ScreenHeader, SectionTitle } from './ui'

export function CoachDashboard({ delegated=false, session, profile, teams, clubSeasons=[], competitions = [], gameStats = [], measurements = [], pitchingStats = [], playerCards = [], playerCardMetrics = [], trainingEvents = [], calendarEvents = [], attendance = [], gameAttendance = [], ownGameAttendance = {}, profiles = [], memberships = [], messages = [], playerRequests = [], playerCandidates = [], pushSubscriptions = [], ownAttendance = {}, onAttendance, attendanceBusy = false, clubLocations = [], transportEvents = [], transportResponses = [], onRefresh, onRefreshAttendance, onRefreshCompetitions, onMessage, swingAccess, onSelectedTeamChange }) {
  const ownCoachTeams = teams.filter(team => (delegated?team.member_role!=='coach':team.member_role==='coach')&&(effectiveRights(team).length||team.specialist_only) || profile?.role === 'admin')
  const [selectedTeamId,setSelectedTeamId]=useSessionPreference(session?.user?.id,'coach-team',()=>String(ownCoachTeams[0]?.id||''))
  const [individualMeet,setIndividualMeet]=useState(null)
  const [meetSettingsOpen,setMeetSettingsOpen]=useState(false)
  const [linkSeriesOpen,setLinkSeriesOpen]=useState(false)
  const [trainingEditorOpen, setTrainingEditorOpen] = useState(false)
  const [editingCoachEvent, setEditingCoachEvent] = useState(null)
  const [messageOpen, setMessageOpen] = useState(false)
  const [requestOpen, setRequestOpen] = useState(false)
  const [staffPlannerOpen, setStaffPlannerOpen] = useState(false)
  const [finalizeSession, setFinalizeSession] = useState(null)
  const [historyView, setHistoryView] = useState('sessions')
  const [coachView,setCoachView]=useState('planning')
  const [allTeams, setAllTeams] = useState(ownCoachTeams)
  const [detailEvent, setDetailEvent] = useState(null)
  const [requestDetail, setRequestDetail] = useState(null)
  const [coachPlayerProfile, setCoachPlayerProfile] = useState(null)
  const [coachStatsOpen, setCoachStatsOpen] = useState(false)
  const [statEntryOpen, setStatEntryOpen] = useState(null)
  const [swingAnalyzerOpen, setSwingAnalyzerOpen] = useState(false)
  const [lineupOpen,setLineupOpen]=useState(false)
  const [playerPreviewOpen,setPlayerPreviewOpen]=useState(false)
  useEffect(()=>{if(detailEvent)void onRefreshAttendance?.()},[detailEvent?.id,detailEvent?.uid])

  useEffect(() => {
    supabase.from('teams').select('id,name,sport,is_active,season_id,foys_match_text,seasons(name,is_active)').eq('is_active', true).then(({data}) => {
      const rows=(data||[]).filter(t=>t.seasons?.is_active!==false)
      setAllTeams(rows)
      if (profile?.role === 'admin' && !selectedTeamId && rows[0]) setSelectedTeamId(String(rows[0].id))
    })
  }, [profile?.role])

  const coachTeams = profile?.role === 'admin' ? allTeams : ownCoachTeams
  const selectedTeam = coachTeams.find(t => String(t.id) === String(selectedTeamId)) || coachTeams[0]
  useEffect(() => {
    if (selectedTeam) onSelectedTeamChange?.({id:selectedTeam.id,name:selectedTeam.name})
  }, [selectedTeam?.id, selectedTeam?.name, onSelectedTeamChange])
  const allowed=right=>profile?.role==='admin'||hasTeamRight(selectedTeam,right)
  const eventAllowed=(ev,right)=>canManageEvent(coachTeams,ev,right,profile?.role==='admin')
  const teamId = Number(selectedTeam?.id || 0)
  const teamMemberRows = memberships.filter(m => Number(m.team_id) === teamId && m.member_role === 'player')
  const teamMemberIds = teamMemberRows.map(m => m.profile_id)
  const teamPlayers = teamMemberIds.map(id => profiles.find(p => p.id === id)).filter(Boolean)
  function attendancePlayersForEvent(ev) {
    const eventKeys = eventKeyCandidates(ev)
    const responded=(ev.type==='game'?gameAttendance.filter(r=>eventKeys.includes(r.event_key)):attendance.filter(r=>String(r.event_id)===String(ev.id))).map(r=>r.profile_id)
    const baseIds=attendanceParticipantIds(ev,memberships,teamId,responded)
    const requestIds = playerRequests.filter(r => Number(r.requesting_team_id) === teamId && eventKeys.includes(r.event_key)).map(r => Number(r.id))
    const confirmedGuestIds = playerCandidates.filter(c => requestIds.includes(Number(c.request_id)) && c.response === 'confirmed').map(c => c.profile_id)
    return [...new Set([...baseIds, ...confirmedGuestIds])].map(id => profiles.find(p => p.id === id)).filter(Boolean)
  }
  const teamTrainingEvents = trainingEvents.filter(ev => (ev.teamIds || [ev.teamId]).map(Number).includes(teamId)&&(!selectedTeam?.specialist_only||specialistAssigned(selectedTeam,ev)))
  const teamGames = calendarEvents.filter(ev => selectedTeam && (!selectedTeam.specialist_only||['game','meet','transport','invallers','lineup','stats'].some(allowed)) && eventTeamMatches(ev, [selectedTeam]).includes(teamId))
  const now = Date.now()
  const upcoming = [...teamTrainingEvents, ...teamGames].filter(ev => new Date(ev.start).getTime() >= now).sort((a,b)=>new Date(a.start)-new Date(b.start)).slice(0,8)
  const past = [...teamTrainingEvents, ...teamGames].filter(ev => new Date(ev.start).getTime() < now).sort((a,b)=>new Date(b.start)-new Date(a.start)).slice(0,50)
  const openRequests = playerRequests.filter(r => Number(r.requesting_team_id) === teamId && r.status !== 'closed')
  const incomingRequests = playerRequests.filter(r => Number(r.target_team_id) === teamId && Number(r.requesting_team_id) !== teamId && r.status === 'open')
  const [nominateRequest, setNominateRequest] = useState(null)
  const pushEnabledIds = new Set(pushSubscriptions.filter(s=>s.enabled!==false).map(s=>s.profile_id))

  const historyRows = teamPlayers.map(person => {
    let present=0, absent=0, injured=0, late=0, total=0
    teamTrainingEvents.filter(ev=>new Date(ev.start).getTime()<now).forEach(ev=>{
      const row=attendance.find(a=>String(a.event_id)===String(ev.id)&&a.profile_id===person.id)
      if(row){ total++; if(row.status==='present')present++; if(row.status==='absent')absent++; if(row.status==='injured')injured++; if(row.status==='late')late++; }
    })
    teamGames.filter(ev=>new Date(ev.start).getTime()<now).forEach(ev=>{
      const key=eventTransportKey(ev)
      const row=gameAttendance.find(a=>eventKeyCandidates(ev).includes(a.event_key)&&a.profile_id===person.id)
      if(row){ total++; if(row.status==='present')present++; if(row.status==='absent')absent++; if(row.status==='injured')injured++; if(row.status==='late')late++; }
    })
    return { person, total, present, absent, injured, late, missed:absent+injured }
  })

  async function confirmCandidate(candidate) {
    const { error } = await supabase.rpc('confirm_player_request_candidate',{candidate_id: candidate.id})
    if(error) return onMessage(`Bevestigen mislukt: ${error.message}`)
    onMessage('Invaller bevestigd.'); await onRefresh()
  }

  async function deletePlayerRequest(request) {
    if (Number(request?.requesting_team_id) !== Number(selectedTeam?.id)) return
    if (!window.confirm(`Invallerverzoek voor “${request.position||request.event_title}” verwijderen?`)) return
    const { error } = await supabase.from('player_requests').delete().eq('id', request.id)
    if (error) return onMessage(`Verzoek verwijderen mislukt: ${error.message}`)
    setRequestDetail(null)
    onMessage('Invallerverzoek verwijderd ✓')
    await onRefresh()
  }

  if (!coachTeams.length) return <section><ScreenHeader title="Coach"/><EmptyState icon="team" title="Geen coachteam gekoppeld" text="Je coachomgeving verschijnt zodra je als coach aan een team bent gekoppeld." /></section>

  const actionRights={'Line-ups':'lineup','Team stats':'stats','Swing Analyzer':'swing','Spelersontwikkeling':'player_profiles','Teambericht':'messages','Invaller aanvragen':'invallers','Vrijwilligers plannen':'volunteers'}
  const actions={
    preparation:[['clipboard','Line-ups','Opstellingen maken & vergelijken',()=>setLineupOpen(true)],['stats','Team stats','Team & persoonlijke cijfers',()=>setCoachStatsOpen(true)],...(profile?.role==='admin'?[['clipboard','Scouting','Tegenstanders en wedstrijdvoorbereiding',()=>window.location.assign('/boxscore')]]:[])],
    development:[...((profile?.role==='admin'||swingAccess==='coach'||swingAccess==='admin')?[['swing','Swing Analyzer','Video, analyses en oefeningen',()=>setSwingAnalyzerOpen(true)]]:[]),['stats','Spelersontwikkeling','Open de teamstatistieken en spelersprofielen',()=>setCoachStatsOpen(true)]],
    team:[['bell','Teambericht','Bericht of pushmelding',()=>setMessageOpen(true)],['people','Invaller aanvragen','Verzoek aan een andere coach',()=>setRequestOpen(true)],['person','Vrijwilligers plannen','Trainer, scoorder of begeleiding',()=>setStaffPlannerOpen(true)],...(profile?.role==='admin'?[['person','Bekijken als speelster','Alleen-lezen controle van het spelersperspectief',()=>setPlayerPreviewOpen(true)]]:[])]
  }
  return <section className="coach-page og-coach">
    <div className="og-coach-header"><div><h1>{delegated?'Teambeheer':'Coach'}</h1><p>{selectedTeam?.name}</p></div><div className="og-actions">{coachTeams.length>1&&<select aria-label="Coachteam" value={selectedTeam?.id||''} onChange={e=>setSelectedTeamId(e.target.value)}>{coachTeams.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}</select>}{(allowed('training')||allowed('game'))&&<button type="button" className="primary" onClick={()=>{setEditingCoachEvent(null);setTrainingEditorOpen(true)}}>+ Activiteit</button>}</div></div>
    <nav className="og-tabs" aria-label="Coachonderdelen">{[['planning','Planning'],['preparation','Wedstrijd'],['development','Ontwikkeling'],['team','Teambeheer']].map(([key,label])=><button type="button" key={key} aria-pressed={coachView===key} onClick={()=>setCoachView(key)}>{label}</button>)}</nav>
    {coachView!=='planning'&&<div className="og-section"><SectionTitle title={coachView==='preparation'?'Wedstrijdvoorbereiding':coachView==='development'?'Ontwikkeling':'Teambeheer'}/><div className="og-list">{actions[coachView].filter(([,title])=>!actionRights[title]||allowed(actionRights[title])).map(([icon,title,subtitle,run])=><button type="button" className="og-action-row" key={title} onClick={run}><span><Icon name={icon}/></span><span><strong>{title}</strong><small>{subtitle}</small></span><Icon name="chevron"/></button>)}</div></div>}
    {coachView==='planning'&&<div className="og-coach-planning"><section className="og-section">    <SectionTitle title="Komende activiteiten"/><div className="og-actions">{allowed('meet')&&<button className="secondary" onClick={()=>setMeetSettingsOpen(true)}>Verzameltijden</button>}{allowed('training')&&<button className="secondary" onClick={()=>setLinkSeriesOpen(true)}>Trainingsreeks koppelen</button>}</div>
    <div className="og-list">{upcoming.length ? upcoming.map(ev=>{
      const rows=ev.type==='training'?attendance.filter(a=>String(a.event_id)===String(ev.id)):gameAttendance.filter(a=>eventKeyCandidates(ev).includes(a.event_key))
      const yes=rows.filter(r=>r.status==='present'||r.status==='late').length, late=rows.filter(r=>r.status==='late').length, maybe=rows.filter(r=>r.status==='maybe').length, absent=rows.filter(r=>r.status==='absent'||r.status==='injured').length
      return <ActivityRow key={ev.uid||ev.type+'-'+ev.id} event={ev} onOpen={()=>setDetailEvent(ev)}>{eventAllowed(ev,'attendance')&&<span className="og-status present">{yes} aanwezig</span>}{eventAllowed(ev,'attendance')&&absent>0&&<span className="og-status absent">{absent} afwezig</span>}{eventAllowed(ev,'attendance')&&late>0&&<small>{late} te laat</small>}{eventAllowed(ev,'attendance')&&maybe>0&&<span className="og-status maybe">{maybe} misschien</span>}</ActivityRow>
    }) : <p className="og-empty">Geen komende activiteiten voor dit team.</p>}</div></section>
    <section className="og-section"><div className="coach-history-group-head history"><strong>Historie</strong><small>{past.length} afgelopen</small></div>
    <div className="coach-history-tabs"><button className={historyView==='sessions'?'active':''} onClick={()=>setHistoryView('sessions')}>Activiteiten</button><button className={historyView==='players'?'active':''} onClick={()=>setHistoryView('players')}>Per speler</button></div>
    {historyView==='sessions' ? <div className="coach-history-list">{past.map(ev=>{
      const rows=ev.type==='training'?attendance.filter(a=>String(a.event_id)===String(ev.id)):gameAttendance.filter(a=>eventKeyCandidates(ev).includes(a.event_key))
      const c={present:0,absent:0,injured:0,late:0}; rows.forEach(r=>{if(c[r.status]!=null)c[r.status]++})
      return <button key={ev.uid||`${ev.type}-${ev.id}`} onClick={()=>eventAllowed(ev,'attendance')?setFinalizeSession(ev):setDetailEvent(ev)}><div><strong>{ev.title}</strong><small>{formatShortDate(ev.start)} · {eventTypeLabel(ev)}</small></div><div className="history-statuses"><span>{c.present} aanwezig</span><span>{c.absent} afwezig</span><span>{c.injured} geblesseerd</span><span>{c.late} te laat</span></div><Icon name="chevron"/></button>
    })}{!past.length&&<p className="muted coach-empty-line">Nog geen afgelopen activiteiten.</p>}</div> : <div className="coach-player-table"><div className="coach-player-head"><span>Speler</span><span>Gemist</span><span>Te laat</span></div>{historyRows.map(r=><article key={r.person.id} className="coach-player-profile-row" onClick={()=>allowed('player_profiles')&&setCoachPlayerProfile(r.person)} role="button" tabIndex="0" onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();if(allowed('player_profiles'))setCoachPlayerProfile(r.person)}}}><span className="coach-player-name"><ProfileAvatar person={r.person} size="small"/><strong>{r.person.first_name || personName(r.person)}</strong></span><span><strong>{r.missed}</strong><small>{r.absent} afw · {r.injured} gebl</small></span><span><strong>{r.late}</strong></span></article>)}</div>}

    </section></div>}
    {coachView==='team'&&allowed('invallers')&&<section className="og-section"><SectionTitle title="Invallers" />
    {incomingRequests.length > 0 && <div className="coach-request-list incoming-requests">{incomingRequests.map(req=>{const requestingTeam=allTeams.find(t=>Number(t.id)===Number(req.requesting_team_id));return <article key={`incoming-${req.id}`}><button type="button" className="request-main-button" onClick={()=>setRequestDetail(req)}><div><span className="coach-session-type">VERZOEK ONTVANGEN</span><strong>{requestingTeam?.name || 'Ander team'} zoekt {req.position||`${req.slots_needed||1} invaller${Number(req.slots_needed)===1?'':'s'}`}</strong><small>{req.event_title} · {formatShortDate(req.event_start)} · {formatTimeRange(req.event_start,req.event_end)}</small>{req.event_meet_at&&<small>Verzamelen {formatClock(req.event_meet_at)}</small>}{req.event_location&&<small>{req.event_location}{req.event_address?` · ${req.event_address}`:''}</small>}<p>{req.note || 'Geen extra opmerking.'}</p></div><Icon name="chevron"/></button><button className="secondary orange-outline" onClick={()=>setNominateRequest(req)}>Speelsters voordragen</button></article>})}</div>}
    <div className="coach-request-list">{openRequests.length ? openRequests.map(req=>{
      const candidates=playerCandidates.filter(c=>c.request_id===req.id)
      const targetTeam=allTeams.find(t=>Number(t.id)===Number(req.target_team_id))
      return <article key={req.id}><button type="button" className="request-main-button" onClick={()=>setRequestDetail(req)}><div><strong>{req.position || 'Speler gezocht'}</strong><small>{req.event_title} · {formatShortDate(req.event_start)}</small><p>Verzoek aan <strong>{targetTeam?.name || 'ander team'}</strong>{req.note?` · ${req.note}`:''}</p></div><Icon name="chevron"/></button><div className="request-chips"><span>{candidates.length} voorgedragen</span><span>{candidates.filter(c=>c.response==='available').length} beschikbaar</span><span>{candidates.filter(c=>c.response==='confirmed').length} bevestigd</span></div><div className="request-candidate-list">{candidates.filter(c=>['invited','available','confirmed'].includes(c.response)).map(c=>{const person=profiles.find(p=>p.id===c.profile_id);return <div key={c.id}><span><ProfileAvatar person={person} size="small"/><strong>{person?.first_name||personName(person)}</strong><small>{playerSportLine(person)} · {c.response==='confirmed'?'Bevestigd':c.response==='available'?'Kan meedoen':'Uitgenodigd'}</small></span>{c.response==='available'&&<button className="mini-action" onClick={()=>confirmCandidate(c)}>Bevestigen</button>}</div>})}</div></article>
    }) : <p className="muted coach-empty-line">Geen uitgaande invallerverzoeken.</p>}</div>

    <details className="og-card"><summary>Pushstatus team · {teamPlayers.filter(person=>pushEnabledIds.has(person.id)).length}/{teamPlayers.length} actief</summary>
    <div className="coach-push-list">{teamPlayers.map(person=><article key={person.id}><span><ProfileAvatar person={person} size="small"/><strong>{person.first_name||personName(person)}</strong></span><small>{pushEnabledIds.has(person.id)?'Meldingen actief':'Nog niet ingeschakeld'}</small></article>)}</div>
    </details></section>}

    {lineupOpen && allowed('lineup') && selectedTeam && <LineupWorkspace key={selectedTeam.id} team={selectedTeam} profiles={profiles} memberships={memberships} gameStats={gameStats} games={teamGames} gameAttendance={gameAttendance} profile={profile} session={session} onClose={()=>setLineupOpen(false)}/>}
    {playerPreviewOpen&&profile?.role==='admin'&&<PlayerPreview clubSeasons={clubSeasons} competitions={competitions} profile={profile} profiles={profiles} memberships={memberships} teams={allTeams} trainingEvents={trainingEvents} calendarEvents={calendarEvents} attendance={attendance} gameAttendance={gameAttendance} gameStats={gameStats} messages={messages} transportEvents={transportEvents} transportResponses={transportResponses} initialTeamId={selectedTeam?.id} onClose={()=>setPlayerPreviewOpen(false)}/>}
    {individualMeet&&<GameMeetEditor event={individualMeet} onClose={()=>setIndividualMeet(null)} onChanged={onRefresh}/>}
    {meetSettingsOpen&&<MeetSettings team={selectedTeam} onClose={()=>setMeetSettingsOpen(false)} onChanged={onRefresh}/>}
    {linkSeriesOpen&&<LinkSeries team={selectedTeam} events={teamTrainingEvents} onClose={()=>setLinkSeriesOpen(false)} onChanged={onRefresh}/>}
    {trainingEditorOpen && <TrainingEditor defaultTeamId={selectedTeam?.id} onCompetitionsChanged={onRefreshCompetitions||onRefresh} profile={profile} teams={coachTeams} competitions={competitions} profiles={profiles} memberships={memberships} event={editingCoachEvent} onClose={()=>{setTrainingEditorOpen(false);setEditingCoachEvent(null)}} onSaved={async()=>{setTrainingEditorOpen(false);setEditingCoachEvent(null);await onRefresh()}} />}
    {messageOpen && allowed('messages') && <CoachMessageModal session={session} team={selectedTeam} messages={messages.filter(message=>Number(message.team_id)===Number(selectedTeam?.id))} onClose={()=>setMessageOpen(false)} onChanged={onRefresh} onMessage={onMessage} />}
    {requestOpen && allowed('invallers') && <PlayerRequestModal session={session} team={selectedTeam} teams={coachTeams} profiles={profiles} memberships={memberships} calendarEvents={calendarEvents} trainingEvents={trainingEvents} onClose={()=>setRequestOpen(false)} onSaved={async()=>{setRequestOpen(false);await onRefresh()}} onMessage={onMessage} />}
    {staffPlannerOpen && allowed('volunteers') && <TaskPlanner team={selectedTeam} profiles={profiles} memberships={memberships} session={session} onClose={()=>setStaffPlannerOpen(false)} onChanged={onRefresh}/>}
    {nominateRequest && <NominatePlayersModal session={session} request={nominateRequest} team={selectedTeam} profiles={profiles} memberships={memberships} onClose={()=>setNominateRequest(null)} onSaved={async()=>{setNominateRequest(null);await onRefresh()}} onMessage={onMessage} />}
    {requestDetail && <PlayerRequestDetailModal request={requestDetail} selectedTeam={selectedTeam} allTeams={allTeams} profiles={profiles} candidates={playerCandidates.filter(c=>c.request_id===requestDetail.id)} onConfirm={confirmCandidate} onNominate={()=>{setNominateRequest(requestDetail);setRequestDetail(null)}} onDelete={()=>deletePlayerRequest(requestDetail)} onClose={()=>setRequestDetail(null)} />}
    {detailEvent?.type === 'training' && <TrainingDetailModal event={detailEvent} current={ownAttendance[String(detailEvent.id)]} onAttendance={onAttendance} busy={attendanceBusy} canManage={eventAllowed(detailEvent,'training')||eventAllowed(detailEvent,'attendance')} onEdit={eventAllowed(detailEvent,'training')?()=>{setEditingCoachEvent(detailEvent);setDetailEvent(null);setTrainingEditorOpen(true)}:null} onManageAttendance={eventAllowed(detailEvent,'attendance')?()=>setFinalizeSession(detailEvent):null} onClose={()=>setDetailEvent(null)} attendance={attendance.filter(row=>String(row.event_id)===String(detailEvent.id))} profiles={profiles} memberships={memberships} />}
    {detailEvent && detailEvent.type !== 'training' && <ActivityDetailModal event={detailEvent} competitions={competitions} profile={profile} teams={teams} profiles={profiles} memberships={memberships} current={ownGameAttendanceForEvent(detailEvent,ownGameAttendance)} onAttendance={onAttendance} attendanceBusy={attendanceBusy} gameAttendance={gameAttendance} playerRequests={playerRequests} playerCandidates={playerCandidates} clubLocations={clubLocations} transportEvent={findTransportEvent(detailEvent, transportEvents)} transportResponses={transportResponses} gameStats={gameStats.filter(s=>s.game_key===eventTransportKey(detailEvent))} onChanged={onRefresh} onEdit={detailEvent.id&&eventAllowed(detailEvent,'game')&&detailEvent.source!=='foys'?()=>{setEditingCoachEvent(detailEvent);setDetailEvent(null);setTrainingEditorOpen(true)}:null} onMeet={eventAllowed(detailEvent,'meet')?()=>{setIndividualMeet(detailEvent);setDetailEvent(null)}:null} onManageAttendance={eventAllowed(detailEvent,'attendance')?()=>setFinalizeSession(detailEvent):null} onClose={()=>setDetailEvent(null)} />}
    {finalizeSession && eventAllowed(finalizeSession,'attendance') && <FinalizeAttendanceModal event={finalizeSession} team={selectedTeam} players={attendancePlayersForEvent(finalizeSession)} attendance={attendance} gameAttendance={gameAttendance} onClose={()=>setFinalizeSession(null)} onSaved={onRefreshAttendance||onRefresh} onMessage={onMessage} />}
    {coachStatsOpen && (allowed('stats')||allowed('player_profiles')) && <CoachStatsModal team={selectedTeam} players={teamPlayers} attendance={attendance} gameAttendance={gameAttendance} trainingEvents={teamTrainingEvents} calendarEvents={teamGames} gameStats={gameStats} measurements={measurements} onPlayer={person=>{if(allowed('player_profiles')){setCoachStatsOpen(false);setCoachPlayerProfile(person)}}} onAddGame={allowed('stats')?()=>setStatEntryOpen('game'):undefined} onAddMeasurement={allowed('stats')?()=>setStatEntryOpen('measurement'):undefined} onClose={()=>setCoachStatsOpen(false)} />}
    {statEntryOpen && <CoachStatEntryModal mode={statEntryOpen} team={selectedTeam} players={teamPlayers} onClose={()=>setStatEntryOpen(null)} onSaved={async()=>{setStatEntryOpen(null);await onRefresh()}} />}
    {swingAnalyzerOpen && allowed('swing') && <SwingAnalyzerModal session={session} profile={profile} accessLevel={profile?.role === 'admin' ? 'admin' : swingAccess} team={selectedTeam} players={teamPlayers} profiles={profiles} memberships={memberships} onClose={()=>setSwingAnalyzerOpen(false)} />}
    {coachPlayerProfile && allowed('player_profiles') && <PlayerProfileModal clubSeasons={clubSeasons} person={coachPlayerProfile} competitions={competitions} teams={allTeams} team={selectedTeam} viewerProfile={profile} viewerMembership={{member_role:'coach'}} attendance={attendance} gameAttendance={gameAttendance} trainingEvents={trainingEvents} calendarEvents={calendarEvents} gameStats={gameStats} measurements={measurements} pitchingStats={pitchingStats} playerCards={playerCards} playerCardMetrics={playerCardMetrics} memberships={memberships} onChanged={onRefresh} onClose={()=>setCoachPlayerProfile(null)} />}
  </section>
}
