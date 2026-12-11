'use client'

import { findTransportEvent, getTransportSummary, ownGameAttendanceForEvent } from '../lib/events'
import { capitalize, formatMessageDate, messageIcon } from '../lib/format'
import { translateRole } from '../lib/people'
import { AttendanceButtons } from './attendance'
import { TeamThumb } from './team'
import { PlayerInvitationCards } from './training'
import { Icon, PushOnboarding, SectionTitle } from './ui'
import { ActivityRow, AttendanceStatus } from './activity-row'

export function Dashboard({ session, profile, teams=[], events=[], messages=[], playerRequests=[], playerCandidates=[], onRefresh, transportEvents=[], transportResponses=[], calendarState={}, ownAttendance={}, ownGameAttendance={}, onAttendance, attendanceBusy, onAgenda, onTeam, onMore, readOnly=false }) {
  const firstName=profile?.first_name?.trim()||''
  const upcomingEvents=events.filter(event=>new Date(event.end||event.start).getTime()>=Date.now()).sort((a,b)=>new Date(a.start)-new Date(b.start))
  const nextEvent=upcomingEvents.find(e=>e.status!=='cancelled')||upcomingEvents[0]||null
  const upcoming=upcomingEvents.filter(event=>event!==nextEvent).slice(0,3)
  const personalStatus=event=>event.type==='game'?ownGameAttendanceForEvent(event,ownGameAttendance):ownAttendance[String(event.id)]
  return <section className="og-home">
    <div className="og-home-intro"><h1>{firstName?'Hoi '+firstName+'!':'Welkom bij Mijn OG'}</h1><p>Jouw team en komende activiteiten.</p></div>
    {!readOnly&&<div className="og-home-alerts"><PushOnboarding session={session} onOpen={onMore} prominent/><PlayerInvitationCards session={session} requests={playerRequests} candidates={playerCandidates} teams={teams} onRefresh={onRefresh}/></div>}
    <div className="og-home-grid">
      <div className="og-home-main">
        <section className="og-section">
          <SectionTitle title="Volgende activiteit"/>
          <div className="og-card og-next-event">
            {nextEvent?<><ActivityRow event={nextEvent} onOpen={onAgenda} showDate><AttendanceStatus status={personalStatus(nextEvent)?.status} cancelled={nextEvent.status==='cancelled'}/></ActivityRow>
              {!readOnly&&nextEvent.status!=='cancelled'&&nextEvent.type==='training'&&<AttendanceButtons current={personalStatus(nextEvent)?.status} onSelect={status=>onAttendance(nextEvent,status)} busy={attendanceBusy} compact/>}
            </>:<p className="og-muted no-margin">{calendarState.loading?'Agenda laden…':'Geen komende activiteiten.'}</p>}
          </div>
        </section>
        <section className="og-section">
          <SectionTitle title="Komende activiteiten" action="Alles bekijken" onAction={onAgenda}/>
          <div className="og-list">{upcoming.length?upcoming.map(event=><CompactEvent key={event.uid||event.type+'-'+event.id} event={event} onOpen={onAgenda} status={personalStatus(event)?.status} transportEvent={findTransportEvent(event,transportEvents)} responses={transportResponses}/>):<p className="og-empty">Geen andere komende activiteiten.</p>}</div>
        </section>
      </div>
      <div className="og-home-side">
        <section className="og-section"><SectionTitle title={teams.length>1?'Mijn teams':'Mijn team'}/><div className="og-list">{teams.length?teams.map(team=><button type="button" className="og-home-team-row" key={team.id} onClick={onTeam}><TeamThumb team={team}/><span><strong>{team.name}</strong><small>{capitalize(team.sport)} · {translateRole(team.member_role)}</small></span><Icon name="chevron"/></button>):<p className="og-empty">Nog geen team gekoppeld.</p>}</div></section>
        <section className="og-section"><SectionTitle title="Teamberichten"/><div className="og-list">{messages.length?messages.slice(0,3).map(msg=><article key={msg.id} className="og-news-row"><Icon name={messageIcon(msg.kind)}/><div><strong>{msg.title}</strong><p>{msg.body}</p><small>{formatMessageDate(msg.created_at)}</small></div></article>):<p className="og-empty">Nog geen teamberichten.</p>}</div></section>
      </div>
    </div>
    {/* Mijn stats and Clubnieuws & highlights intentionally remain hidden on Home. */}
  </section>
}

export function CompactEvent({event,transportEvent,responses=[],status,onOpen}){
  const summary=event.type==='game'&&transportEvent?getTransportSummary(transportEvent,responses):null
  return <ActivityRow event={event} onOpen={onOpen} showMeet={false}><AttendanceStatus status={status} cancelled={event.status==='cancelled'}/>{summary&&<small>{summary.shortage>0?summary.shortage+' plekken nodig':'Vervoer geregeld'}</small>}</ActivityRow>
}
