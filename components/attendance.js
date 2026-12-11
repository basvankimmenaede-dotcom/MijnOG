'use client'

import { DialogFocus } from './dialog-focus'

import { EventAttendanceRoster, ActivityHeaderActions, ActivityExtraActions } from './event-attendance-roster'
import { rosterRevision } from '../lib/attendance-roster.mjs'
import { formatClock, formatLongDate, formatTimeRange } from '../lib/format'
import { ShareWhatsAppButton } from './agenda'
import { Icon } from './ui'

export function EventAudience({ event, compact=false }) {
  const teams = event.teams ?? []
  const guestCount = event.guestProfileIds?.length ?? 0
  if (!teams.length && !guestCount) return null
  return <div className={`event-audience ${compact ? 'compact' : ''}`}>{teams.map(team => <span key={team.id}>{team.name}</span>)}{event.audienceMode==='selected' && <span>{guestCount} geselecteerde deelnemer{guestCount===1?'':'s'}</span>}{event.audienceMode!=='selected' && guestCount > 0 && <span>+ {guestCount} gast{guestCount === 1 ? '' : 'en'}</span>}</div>
}

export function TrainingDetailModal({ event, current, onAttendance, busy, canManage, onEdit, onManageAttendance, onClose, attendance=[] }) {
  const isPast=new Date(event.end||event.start).getTime()<Date.now()
  return <div className="modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)onClose()}}>
    <section className="detail-modal og-event-detail" role="dialog" aria-modal="true" aria-label={event.title}><DialogFocus onClose={onClose}/>
      <header className="detail-modal-header"><div><p className="eyebrow orange">TRAINING</p><h2>{event.title}</h2></div><ActivityHeaderActions onEdit={canManage?onEdit:null} onClose={onClose}/></header>
      <div className="detail-modal-body">
        <div className="detail-meta-grid"><div><Icon name="calendar"/><span>{formatLongDate(event.start)}</span></div><div><Icon name="clock"/><span>{formatTimeRange(event.start,event.end)}</span></div>{event.meetAt&&<div><Icon name="people"/><span>Verzamelen {formatClock(event.meetAt)}</span></div>}{event.location&&<div><Icon name="pin"/><span>{event.location}</span></div>}</div>
        <EventAudience event={event}/>{event.description&&<p className="detail-description">{event.description}</p>}
        {!isPast&&event.status!=='cancelled'&&onAttendance&&<div className="og-own-rsvp"><h3>Jouw reactie</h3><AttendanceButtons current={current?.status} onSelect={status=>onAttendance(event,status)} busy={busy} compact/></div>}
        {isPast&&<p className="og-event-locked"><Icon name="lock"/> Aanwezigheid gesloten · coach kan nog aanpassen</p>}
        {event.status==='cancelled'&&<p className="notice error">Afgelast</p>}
        <EventAttendanceRoster event={event} revision={rosterRevision(attendance)} busy={busy} onManage={canManage?onManageAttendance:null}/>
        <ActivityExtraActions><ShareWhatsAppButton event={event}/></ActivityExtraActions>
      </div>
    </section>
  </div>
}

export function AttendanceButtons({ current, onSelect, busy, compact=false }) {
  return <div className={`attendance-buttons ${compact?'compact':''}`}><button type="button" aria-pressed={current==='present'} className={current==='present'?'attendance-btn present active':'attendance-btn present'} disabled={busy} onClick={() => onSelect('present')}>✓ Aanwezig</button><button type="button" aria-pressed={current==='maybe'} className={current==='maybe'?'attendance-btn maybe active':'attendance-btn maybe'} disabled={busy} onClick={() => onSelect('maybe')}>? Misschien</button><button type="button" aria-pressed={current==='absent'} className={current==='absent'?'attendance-btn absent active':'attendance-btn absent'} disabled={busy} onClick={() => onSelect('absent')}>✕ Afwezig</button></div>
}

// Backward-compatible entry point: use the same permission-checked roster.
export function AttendanceSummary({event,rows=[]}){
  return <EventAttendanceRoster event={event} revision={rosterRevision(rows)}/>
}
