'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { attendanceCoachSummary, attendanceStatusLabel, eventKeyCandidates, eventTeamMatches, eventTransportKey, eventTypeLabel, findTransportEvent, getTransportSummary, groupByMonth, ownGameAttendanceForEvent, shareEventKey, shortTeamLabel, transportStatusLabel } from '../lib/events'
import { capitalize, formatClock, formatLongDate, formatTimeRange } from '../lib/format'
import { AttendanceButtons, EventAudience, TrainingDetailModal } from './attendance'
import { FinalizeAttendanceModal } from './coach-modals'
import { GameHighlightModal, GameStatsEntryModal } from './game-stats'
import { LineupMakerModal } from './lineup'
import { TrainingEditor } from './training'
import { LocationTravelCard, TransportModal } from './transport'
import { EmptyState, Icon, ScreenHeader } from './ui'

export function Agenda({ events, connection, competitions = [], gameHighlights = [], gameStats = [], gameAttendance = [], ownGameAttendance = {}, playerRequests = [], playerCandidates = [], state, profile, teams, attendance, visibleProfiles, memberships, ownAttendance, onAttendance, attendanceBusy, onRefresh, onRefreshAttendance, onRefreshCompetitions, onGoMore, transportEvents, transportResponses, clubLocations }) {
  const [typeFilter, setTypeFilter] = useState('all')
  const [teamFilter, setTeamFilter] = useState('all')
  const [editorOpen, setEditorOpen] = useState(false)
  const [editingEvent, setEditingEvent] = useState(null)
  const [detailEvent, setDetailEvent] = useState(null)
  const [finalizeSession, setFinalizeSession] = useState(null)
  const deepLinkHandled = useRef(false)
  const [timeView, setTimeView] = useState('upcoming')
  useEffect(()=>{if(detailEvent)void onRefreshAttendance?.()},[detailEvent?.id,detailEvent?.uid])
  const coachTeamIds = new Set(teams.filter(team => team.member_role === 'coach').map(team => Number(team.id)))

  const matchedEvents = useMemo(() => events.map(event => ({ ...event, matchedTeamIds: eventTeamMatches(event, teams) })), [events, teams])

  // Open a shared training/wedstrijd directly from a WhatsApp deep link.
  useEffect(() => {
    if (typeof window === 'undefined' || !matchedEvents.length || detailEvent || deepLinkHandled.current) return
    const params = new URLSearchParams(window.location.search)
    const requestedEvent = params.get('event')
    if (!requestedEvent) return
    const found = matchedEvents.find(event => shareEventKey(event) === requestedEvent)
    if (!found) return
    deepLinkHandled.current = true
    const isPast = new Date(found.end || found.start).getTime() < Date.now()
    setTimeView(isPast ? 'played' : 'upcoming')
    setTypeFilter(found.type === 'training' ? 'training' : 'games')
    setTeamFilter('all')
    setDetailEvent(found)
  }, [matchedEvents, detailEvent])

  const filtered = matchedEvents.filter(event => {
    const typeOk = typeFilter === 'all' || (typeFilter === 'games' ? event.type === 'game' : event.type === 'training')
    const teamOk = teamFilter === 'all' || event.matchedTeamIds.includes(Number(teamFilter))
    const isPast = new Date(event.end || event.start).getTime() < Date.now()
    const timeOk = timeView === 'played' ? isPast : !isPast
    return typeOk && teamOk && timeOk
  }).sort((a,b) => timeView === 'played' ? new Date(b.start)-new Date(a.start) : new Date(a.start)-new Date(b.start))
  const grouped = useMemo(() => groupByMonth(filtered), [filtered])

  function managedTeamForEvent(event) {
    const matched=eventTeamMatches(event,teams).map(Number)
    const eligible=profile?.role==='admin'
      ? teams.filter(team=>matched.includes(Number(team.id)))
      : teams.filter(team=>team.member_role==='coach'&&matched.includes(Number(team.id)))
    return eligible.length===1 ? eligible[0] : null
  }
  function canManageAttendance(event) { return !!managedTeamForEvent(event) }
  function canEditEvent(event) { return event.source==='supabase' && canManageAttendance(event) }
  function attendancePlayersForEvent(event, team) {
    if(!team)return []
    const teamId=Number(team.id)
    const teamMemberIds=memberships.filter(m=>Number(m.team_id)===teamId&&m.member_role==='player').map(m=>m.profile_id)
    const baseIds=event?.audienceMode==='selected' ? [...(event?.guestProfileIds||[])] : [...teamMemberIds,...(event?.guestProfileIds||[])]
    const eventKeys=eventKeyCandidates(event)
    const requestIds=playerRequests.filter(r=>Number(r.requesting_team_id)===teamId&&eventKeys.includes(r.event_key)).map(r=>Number(r.id))
    const confirmedGuestIds=playerCandidates.filter(c=>requestIds.includes(Number(c.request_id))&&c.response==='confirmed').map(c=>c.profile_id)
    return [...new Set([...baseIds,...confirmedGuestIds])].map(id=>visibleProfiles.find(p=>p.id===id)).filter(Boolean)
  }

  return <section className="agenda-page">
    <ScreenHeader title="Agenda" action={connection ? 'Vernieuwen' : null} onAction={connection ? onRefresh : undefined} />

    <div className="agenda-time-tabs"><button className={timeView==='upcoming'?'active':''} onClick={()=>setTimeView('upcoming')}>Komend</button><button className={timeView==='played'?'active':''} onClick={()=>setTimeView('played')}>Gespeeld</button></div>

    {teams.length > 1 && <div className="agenda-filter-block"><span className="agenda-filter-label">Team</span><div className="filter-row agenda-team-filters"><button className={`filter-chip ${teamFilter==='all'?'active':''}`} onClick={() => setTeamFilter('all')}>Alles</button>{teams.map(team => <button key={team.id} className={`filter-chip ${String(teamFilter)===String(team.id)?'active':''}`} onClick={() => setTeamFilter(String(team.id))}>{shortTeamLabel(team)}</button>)}</div></div>}

    <div className="agenda-filter-block"><span className="agenda-filter-label">Type</span><div className="filter-row centered-filters"><button className={`filter-chip ${typeFilter==='all'?'active':''}`} onClick={() => setTypeFilter('all')}>Alles</button><button className={`filter-chip ${typeFilter==='games'?'active':''}`} onClick={() => setTypeFilter('games')}>Wedstrijden</button><button className={`filter-chip ${typeFilter==='training'?'active':''}`} onClick={() => setTypeFilter('training')}>Trainingen</button></div></div>

    {state.error && events.length===0 ? <EmptyState icon="calendar" title="Agenda kon niet worden geladen" text={state.error} action={connection ? 'Opnieuw proberen' : undefined} onAction={connection ? onRefresh : undefined} /> : state.loading && events.length===0 ? <EmptyState icon="calendar" title="Activiteiten laden…" text="We halen je programma op." /> : filtered.length===0 ? <EmptyState icon="calendar" title="Geen activiteiten gevonden" text={teamFilter !== 'all' ? 'Geen activiteiten gevonden voor dit team. Controleer eventueel de FOYS-herkenning bij Clubbeheer → Teams.' : timeView==='played' ? 'Er zijn binnen dit filter geen gespeelde activiteiten.' : 'Er zijn binnen dit filter geen komende activiteiten.'} /> : <div className="agenda-card-list">{Object.entries(grouped).map(([month, monthEvents]) => <section key={month} className="agenda-month"><h2>{month}</h2><div className="agenda-month-cards">{monthEvents.map(event => <AgendaEventCard key={event.uid || `${event.type}-${event.id}`} event={event} current={event.type==='game'?ownGameAttendanceForEvent(event,ownGameAttendance):ownAttendance[String(event.id)]} onAttendance={onAttendance} busy={attendanceBusy} showCoachSummary={canManageAttendance(event)} onDetails={() => setDetailEvent(event)} attendance={event.type==='game'?gameAttendance.filter(row=>eventKeyCandidates(event).includes(row.event_key)):attendance.filter(row=>String(row.event_id)===String(event.id))} transportEvent={findTransportEvent(event, transportEvents)} transportResponses={transportResponses} highlight={gameHighlights.find(h=>h.game_key===eventTransportKey(event))} hasStats={gameStats.some(s=>s.game_key===eventTransportKey(event))} played={timeView==='played'} />)}</div></section>)}</div>}

    {editorOpen && <TrainingEditor onCompetitionsChanged={onRefreshCompetitions||onRefresh} profile={profile} teams={teams} competitions={competitions} profiles={visibleProfiles} memberships={memberships} event={editingEvent} onClose={() => { setEditorOpen(false); setEditingEvent(null) }} onSaved={async () => { setEditorOpen(false); setEditingEvent(null); await onRefresh() }} />}
    {detailEvent?.type === 'training' && <TrainingDetailModal event={detailEvent} current={ownAttendance[String(detailEvent.id)]} onAttendance={onAttendance} busy={attendanceBusy} canManage={canManageAttendance(detailEvent)} onEdit={() => { setDetailEvent(null); setEditingEvent(detailEvent); setEditorOpen(true) }} onManageAttendance={canManageAttendance(detailEvent)?()=>setFinalizeSession({event:detailEvent,team:managedTeamForEvent(detailEvent)}):null} onClose={() => setDetailEvent(null)} attendance={attendance.filter(row => String(row.event_id)===String(detailEvent.id))} profiles={visibleProfiles} memberships={memberships} />}
    {detailEvent && detailEvent.type !== 'training' && <ActivityDetailModal event={detailEvent} competitions={competitions} profile={profile} teams={teams} profiles={visibleProfiles} memberships={memberships} current={ownGameAttendanceForEvent(detailEvent,ownGameAttendance)} onAttendance={onAttendance} attendanceBusy={attendanceBusy} gameAttendance={gameAttendance} playerRequests={playerRequests} playerCandidates={playerCandidates} clubLocations={clubLocations} transportEvent={findTransportEvent(detailEvent, transportEvents)} transportResponses={transportResponses} highlight={gameHighlights.find(h=>h.game_key===eventTransportKey(detailEvent))} gameStats={gameStats.filter(s=>s.game_key===eventTransportKey(detailEvent))} onChanged={onRefresh} onEdit={canEditEvent(detailEvent)?()=>{setDetailEvent(null);setEditingEvent(detailEvent);setEditorOpen(true)}:null} onManageAttendance={canManageAttendance(detailEvent)?()=>setFinalizeSession({event:detailEvent,team:managedTeamForEvent(detailEvent)}):null} onClose={() => setDetailEvent(null)} />}
    {finalizeSession&&<FinalizeAttendanceModal event={finalizeSession.event} team={finalizeSession.team} players={attendancePlayersForEvent(finalizeSession.event,finalizeSession.team)} attendance={attendance} gameAttendance={gameAttendance} onClose={()=>setFinalizeSession(null)} onSaved={onRefreshAttendance||onRefresh} onMessage={()=>{}} />}
  </section>
}

export function AgendaEventCard({ event, current, onAttendance, busy, showCoachSummary=false, onDetails, attendance, transportEvent, transportResponses, highlight, hasStats=false, played=false }) {
  const date = new Date(event.start)
  const transport = event.type === 'game' && transportEvent ? getTransportSummary(transportEvent, transportResponses) : null
  const coachSummary = showCoachSummary ? attendanceCoachSummary(attendance, event) : ''
  return <article className={`agenda-event-card ${event.type}`}>
    <div className="agenda-date-block"><strong>{date.getDate()}</strong><span>{date.toLocaleDateString('nl-NL',{month:'short'}).replace('.','').toUpperCase()}</span></div>
    <div className="agenda-card-main">
      <span className="agenda-type-label">{eventTypeLabel(event).toUpperCase()}</span>
      <h3>{event.title}</h3>
      <div className="agenda-meta"><span><Icon name="clock" />{formatTimeRange(event.start,event.end)}</span>{event.location && <span><Icon name="pin" />{event.location}</span>}{event.meetAt && <span><Icon name="people" />Verzamelen {formatClock(event.meetAt)}</span>}</div>
      {event.type === 'training' && <EventAudience event={event} compact />}
      {event.type === 'training' && <div className="agenda-personal-status"><span>{attendanceStatusLabel(current?.status)}</span><button type="button" onClick={onDetails}>Details</button></div>}
      {event.type === 'game' && <div className="agenda-personal-status"><span>{played ? [highlight?.score_text, highlight?'Highlight ✓':null, hasStats?'Stats ✓':null].filter(Boolean).join(' · ') || 'Gespeelde wedstrijd' : [attendanceStatusLabel(current?.status), transport ? (transport.shortage > 0 ? `${transport.shortage} plekken nodig` : 'Vervoer geregeld') : null].filter(Boolean).join(' · ')}</span><button type="button" onClick={onDetails}>Details</button></div>}
      {coachSummary && <small className="agenda-coach-summary">{coachSummary}</small>}
    </div>
    <button className="agenda-card-chevron" type="button" aria-label="Details openen" onClick={onDetails}><Icon name="chevron" /></button>
  </article>
}

export function ActivityDetailModal({ event, competitions = [], profile, teams, profiles, memberships, current, onAttendance, attendanceBusy = false, gameAttendance = [], playerRequests = [], playerCandidates = [], clubLocations, transportEvent, transportResponses, highlight, gameStats = [], onChanged, onEdit, onManageAttendance, onClose }) {
  const [transportOpen, setTransportOpen] = useState(false)
  const [highlightOpen,setHighlightOpen]=useState(false)
  const [statsOpen,setStatsOpen]=useState(false)
  const [lineupOpen,setLineupOpen]=useState(false)
  const [lineupTeamChoice,setLineupTeamChoice]=useState(null)
  const isPast=new Date(event.end||event.start).getTime()<Date.now()
  const matchedIds=eventTeamMatches(event,teams)
  const managedTeam=teams.find(t=>matchedIds.includes(Number(t.id)) && (t.member_role==='coach'||profile?.role==='admin'))
  const coachTeams=teams.filter(t=>t.member_role==='coach')
  const matchedCoachTeams=event.type==='game' ? coachTeams.filter(t=>matchedIds.includes(Number(t.id))) : []
  // Nooit gokken welk team bij een wedstrijd hoort. Handmatige wedstrijden gebruiken hun vaste team_id;
  // FOYS-wedstrijden moeten via de ingestelde teamnaam/alias exact matchen.
  const lineupTeams=event.type==='game' ? matchedCoachTeams : []
  const lineupTeam=lineupTeamChoice || (lineupTeams.length===1 ? lineupTeams[0] : null)
  const canPost=!!managedTeam || profile?.role==='admin'
  const ownStat=gameStats.find(s=>s.profile_id===profile?.id)
  return <div className="modal-backdrop" onMouseDown={e => { if(e.target===e.currentTarget) onClose() }}><section className="detail-modal" role="dialog" aria-modal="true"><header className="detail-modal-header"><div><p className="eyebrow orange">{eventTypeLabel(event).toUpperCase()}</p><h2>{event.title}</h2></div><button className="sheet-icon-button" onClick={onClose}><Icon name="close"/></button></header><div className="detail-modal-body"><div className="detail-meta-grid"><div><Icon name="calendar"/><span>{formatLongDate(event.start)}</span></div><div><Icon name="clock"/><span>{formatTimeRange(event.start,event.end)}</span></div>{event.meetAt && <div><Icon name="people"/><span>Verzamelen {formatClock(event.meetAt)}</span></div>}{event.location && <div><Icon name="pin"/><span>{event.location}{event.locationAddress && event.locationAddress !== event.location ? ` · ${event.locationAddress}` : ''}</span></div>}</div>{event.type==='game'&&<div className="game-competition-badge">{event.competitionName || competitions.find(c=>Number(c.id)===Number(event.competitionId))?.name || (event.source==='foys'?`KNBSB Seizoen ${new Date(event.start).getFullYear()}`:'Geen competitie gekoppeld')}</div>}{event.type==='game'&&event.status==='cancelled'&&<div className="notice error"><strong>Afgelast</strong> · Deze wedstrijd telt niet mee als gespeelde wedstrijd.</div>}{event.type==='game'&&event.status!=='cancelled'&&event.homeScore!=null&&event.awayScore!=null&&<div className="game-competition-badge">Uitslag: {event.homeScore} – {event.awayScore}</div>}
    {isPast && event.type==='game' && <section className="played-game-block"><p className="eyebrow orange">WEDSTRIJDARCHIEF</p>{highlight ? <><div className="played-score">{highlight.score_text||'Gespeeld'}</div><h3>{highlight.title||'Highlight'}</h3><p>{highlight.body}</p></> : <p className="muted">Er is nog geen highlight geschreven.</p>}{ownStat && <div className="own-game-stat"><strong>Jouw stats</strong><span>{ownStat.h||0} H · {ownStat.rbi||0} RBI · {ownStat.sb||0} SB</span></div>}<div className="played-actions">{canPost&&<button className="secondary orange-outline" onClick={()=>setHighlightOpen(true)}>{highlight?'Highlight aanpassen':'Highlight schrijven'}</button>}{canPost&&<button className="primary" onClick={()=>setStatsOpen(true)}>Stats invoeren</button>}</div></section>}
    {event.location && !isPast && <LocationTravelCard location={null} fallbackDestination={event.locationAddress || event.location} />}{event.description && <p className="detail-description">{event.description}</p>}<ShareWhatsAppButton event={event} />{!isPast&&onAttendance&&<div className="detail-attendance"><h3>Ben je erbij?</h3><AttendanceButtons current={current?.status} onSelect={status=>onAttendance(event,status)} busy={attendanceBusy}/></div>}{lineupTeams.length>0 && <button className="primary lineup-open-button" onClick={()=>{if(lineupTeams.length===1){setLineupTeamChoice(lineupTeams[0]);setLineupOpen(true)}else{setLineupTeamChoice('choose')}}}><Icon name="people"/><span><strong>Line-up maken</strong><small>Starting lineup & slagvolgorde</small></span><Icon name="chevron"/></button>}{onEdit && <button className="primary detail-edit" onClick={onEdit}>Wedstrijd aanpassen</button>}{onManageAttendance && <button className="secondary orange-outline coach-attendance-manage" onClick={onManageAttendance}>Aanwezigheid beheren</button>}{!isPast&&<button className="transport-open-button" onClick={() => setTransportOpen(true)}><Icon name="car"/><span><strong>Vervoer</strong><small>{transportEvent ? transportStatusLabel(transportEvent, transportResponses) : 'Bekijk wie rijdt en wie mee moet'}</small></span><Icon name="chevron"/></button>}</div></section>
    {transportOpen && <TransportModal event={event} profile={profile} teams={teams} profiles={profiles} memberships={memberships} transportEvent={transportEvent} responses={transportResponses} onChanged={onChanged} onClose={() => setTransportOpen(false)} />}
    {highlightOpen&&<GameHighlightModal event={event} team={managedTeam} highlight={highlight} onClose={()=>setHighlightOpen(false)} onSaved={async()=>{setHighlightOpen(false);await onChanged()}}/>}
    {statsOpen&&<GameStatsEntryModal event={event} team={managedTeam} competitions={competitions} profiles={profiles} memberships={memberships} playerRequests={playerRequests} playerCandidates={playerCandidates} onClose={()=>setStatsOpen(false)} onSaved={async()=>{setStatsOpen(false);await onChanged()}}/>}
    {lineupTeamChoice==='choose'&&<div className="lineup-picker-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)setLineupTeamChoice(null)}}><section className="lineup-picker"><header><div><p className="eyebrow orange">LINE-UP MAKEN</p><h3>Kies je team</h3></div><button className="sheet-icon-button" onClick={()=>setLineupTeamChoice(null)}><Icon name="close"/></button></header><div className="lineup-player-list">{lineupTeams.map(t=><button key={t.id} onClick={()=>{setLineupTeamChoice(t);setLineupOpen(true)}}><span className="lineup-player-number">OG</span><span><strong>{t.name}</strong><small>{capitalize(t.sport)}</small></span><Icon name="chevron"/></button>)}</div></section></div>}
    {lineupOpen&&lineupTeam&&<LineupMakerModal event={event} team={lineupTeam} profiles={profiles} memberships={memberships} gameAttendance={gameAttendance} playerRequests={playerRequests} playerCandidates={playerCandidates} onClose={()=>{setLineupOpen(false);setLineupTeamChoice(null)}} />}
  </div>
}

export function ShareWhatsAppButton({ event }) {
  function share() {
    const kind = event.type === 'training' ? 'Training' : 'Wedstrijd'
    const lines = [`🥎 *${event.title || kind}*`, `📅 ${formatLongDate(event.start)}`, `🕒 ${formatTimeRange(event.start,event.end)}`]
    if (event.meetAt) lines.push(`👥 Verzamelen ${formatClock(event.meetAt)}`)
    if (event.location) lines.push(`📍 ${event.location}${event.locationAddress && event.locationAddress !== event.location ? ` · ${event.locationAddress}` : ''}`)
    if (typeof window !== 'undefined') {
      const direct = new URL(window.location.origin + window.location.pathname)
      direct.searchParams.set('tab','Agenda')
      direct.searchParams.set('event', shareEventKey(event))
      lines.push('', `Bekijk in Mijn OG: ${direct.toString()}`)
    }
    const url = `https://wa.me/?text=${encodeURIComponent(lines.join('\n'))}`
    window.open(url, '_blank', 'noopener,noreferrer')
  }
  return <button type="button" className="whatsapp-share-button" onClick={share}><span className="whatsapp-mark">W</span><span><strong>Deel via WhatsApp</strong><small>Stuur deze {event.type==='training'?'training':'wedstrijd'} door</small></span><Icon name="chevron"/></button>
}
