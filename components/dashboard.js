'use client'

import { eventTypeLabel, findTransportEvent, getTransportSummary } from '../lib/events'
import { capitalize, formatClock, formatLongDate, formatMessageDate, formatShortDate, formatTimeRange, messageIcon } from '../lib/format'
import { translateRole } from '../lib/people'
import { AttendanceButtons } from './attendance'
import { TeamThumb } from './team'
import { PlayerInvitationCards } from './training'
import { EmptyState, Icon, PushOnboarding, SectionTitle } from './ui'

export function Dashboard({ session, profile, teams, events, messages = [], playerRequests = [], playerCandidates = [], onRefresh, transportEvents, transportResponses, calendarConnection, calendarState, ownAttendance, onAttendance, attendanceBusy, onAgenda, onTeam, onStats, onMore, readOnly=false }) {
  const firstName = profile?.first_name?.trim() || ''
  const upcomingEvents = events.filter(event => new Date(event.end || event.start).getTime() >= Date.now())
  const nextEvent = upcomingEvents[0] || null
  const upcoming = upcomingEvents.slice(0, 3)
  return <>
    <section className="home-intro centered-copy"><h1>{firstName ? `Hoi ${firstName}!` : 'Welkom bij Mijn OG'}</h1><p className="muted no-margin">Alles wat voor jou en je team belangrijk is, op één plek.</p></section>
    {!readOnly&&<PushOnboarding session={session} onOpen={onMore} prominent />}
    {!readOnly&&<PlayerInvitationCards session={session} requests={playerRequests} candidates={playerCandidates} teams={teams} onRefresh={onRefresh} />}
    <section className={`hero-event ${nextEvent?.type === 'training' ? 'training-hero' : ''}`}>
      <div className="hero-ball" aria-hidden="true" />
      <div className="hero-topline"><span>VOLGENDE ACTIVITEIT</span>{nextEvent && <span className="hero-badge">{eventTypeLabel(nextEvent)}</span>}</div>
      {calendarState.loading && !nextEvent ? <div className="hero-empty">Agenda laden…</div> : nextEvent ? <>
        <h2>{nextEvent.title}</h2>
        <div className="hero-meta"><Icon name="calendar" /><span>{formatLongDate(nextEvent.start)}</span></div>
        <div className="hero-meta"><Icon name="clock" /><span>{formatTimeRange(nextEvent.start, nextEvent.end)}</span></div>
        {nextEvent.meetAt && <div className="hero-meta"><Icon name="people" /><span>Verzamelen {formatClock(nextEvent.meetAt)}</span></div>}
        {nextEvent.location && <div className="hero-meta"><Icon name="pin" /><span>{nextEvent.location}</span></div>}
        {nextEvent.type === 'training' && <AttendanceButtons current={ownAttendance[String(nextEvent.id)]?.status} onSelect={status => onAttendance(nextEvent, status)} busy={attendanceBusy} compact />}
        <button className="hero-action" onClick={onAgenda}>Bekijk details <Icon name="arrow" /></button>
      </> : <div className="hero-empty"><strong>Geen komende activiteiten.</strong><span>Wedstrijden uit FOYS worden centraal naar Mijn OG gesynchroniseerd; de kalender zelf komt uit onze eigen database.</span><button className="hero-action" onClick={onAgenda}>Bekijk agenda <Icon name="arrow" /></button></div>}
    </section>
    <SectionTitle title="Komende activiteiten" action="Alles bekijken" onAction={onAgenda} />
    <section className="activity-card">{upcoming.length ? upcoming.map(event => <CompactEvent key={event.uid || `${event.type}-${event.id}`} event={event} transportEvent={findTransportEvent(event, transportEvents)} responses={transportResponses} />) : <EmptyState icon="calendar" title="Geen activiteiten gevonden" text="Trainingen en wedstrijden verschijnen hier zodra ze beschikbaar zijn." />}</section>
    <SectionTitle title={teams.length > 1 ? "Mijn teams" : "Mijn team"} />
    {teams.length ? <div className="home-team-list">{teams.map(team => <button className="team-link-card" key={team.id} onClick={onTeam}><TeamThumb team={team} /><span className="team-link-copy"><strong>{team.name}</strong><small>{capitalize(team.sport)} · {translateRole(team.member_role)}</small></span><Icon name="chevron" /></button>)}</div> : <EmptyState icon="team" title="Nog geen team gekoppeld" text="Een beheerder kan jouw account aan het juiste team koppelen." />}
    <SectionTitle title="Teamberichten" />
    <section className="team-news-home">{messages.length ? messages.slice(0,3).map(msg => <article key={msg.id}><span className="news-icon"><Icon name={messageIcon(msg.kind)} /></span><div><strong>{msg.title}</strong><p>{msg.body}</p><small>{formatMessageDate(msg.created_at)}</small></div></article>) : <p className="muted">Nog geen teamberichten.</p>}</section>
    {/* Temporarily hidden until the home statistics and club highlights are ready.
    <SectionTitle title="Mijn stats" action="Bekijk stats" onAction={onStats} /><section className="stats-placeholder"><div><span className="stats-eyebrow">PERSOONLIJK</span><h3>Nog geen statistieken beschikbaar</h3><p>Zodra we een echte statsbron koppelen, verschijnen je prestaties hier automatisch.</p></div><Icon name="stats" /></section>
    <SectionTitle title="Clubnieuws & highlights" /><EmptyState icon="trophy" title="Nog geen clubhighlight geplaatst" text="Clubbrede highlights verschijnen hier zodra er echte content is toegevoegd." />
    */}
  </>
}

export function CompactEvent({ event, transportEvent, responses = [] }) {
  const date = new Date(event.start)
  const summary = event.type === 'game' && transportEvent ? getTransportSummary(transportEvent, responses) : null
  return <article className="compact-event"><div className="compact-date"><strong>{date.getDate()}</strong><span>{date.toLocaleDateString('nl-NL', { month: 'short' }).replace('.', '').toUpperCase()}</span></div><div className="compact-event-copy"><strong>{event.title}</strong><span>{formatShortDate(event.start)}</span><small>{formatTimeRange(event.start,event.end)}{event.location ? ` · ${event.location}` : ''}</small>{summary && <small className={summary.shortage > 0 ? 'transport-shortage-text' : 'transport-ok-text'}>{summary.shortage > 0 ? `${summary.shortage} PLEKKEN NODIG` : 'VERVOER GEREGELD'}</small>}</div><span className={`type-chip ${event.type === 'training' ? 'training-chip' : ''}`}>{eventTypeLabel(event)}</span></article>
}
