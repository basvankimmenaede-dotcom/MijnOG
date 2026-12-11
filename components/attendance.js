'use client'

import { DialogFocus } from './dialog-focus'

import { useState } from 'react'
import { formatClock, formatLongDate, formatTimeRange } from '../lib/format'
import { personName } from '../lib/people'
import { ShareWhatsAppButton } from './agenda'
import { Icon } from './ui'

export function EventAudience({ event, compact=false }) {
  const teams = event.teams ?? []
  const guestCount = event.guestProfileIds?.length ?? 0
  if (!teams.length && !guestCount) return null
  return <div className={`event-audience ${compact ? 'compact' : ''}`}>{teams.map(team => <span key={team.id}>{team.name}</span>)}{event.audienceMode==='selected' && <span>{guestCount} geselecteerde deelnemer{guestCount===1?'':'s'}</span>}{event.audienceMode!=='selected' && guestCount > 0 && <span>+ {guestCount} gast{guestCount === 1 ? '' : 'en'}</span>}</div>
}

export function TrainingDetailModal({ event, current, onAttendance, busy, canManage, onEdit, onManageAttendance, onClose, attendance, profiles, memberships }) {
  const isPast=new Date(event.end||event.start).getTime()<Date.now()
  return <div className="modal-backdrop" onMouseDown={e => { if (e.target===e.currentTarget) onClose() }}><section className="detail-modal" role="dialog" aria-modal="true" aria-label="Trainingdetails"><DialogFocus onClose={onClose}/><header className="detail-modal-header"><div><p className="eyebrow orange">TRAINING</p><h2>{event.title}</h2></div><button className="sheet-icon-button" onClick={onClose} aria-label="Sluiten"><Icon name="close" /></button></header><div className="detail-modal-body"><div className="detail-meta-grid"><div><Icon name="calendar"/><span>{formatLongDate(event.start)}</span></div><div><Icon name="clock"/><span>{formatTimeRange(event.start,event.end)}</span></div>{event.meetAt && <div><Icon name="people"/><span>Verzamelen {formatClock(event.meetAt)}</span></div>}{event.location && <div><Icon name="pin"/><span>{event.location}</span></div>}</div><EventAudience event={event} />{event.description && <p className="detail-description">{event.description}</p>}<ShareWhatsAppButton event={event} />{!isPast?<div className="detail-attendance"><h3>Ben je erbij?</h3><AttendanceButtons current={current?.status} onSelect={status => onAttendance(event,status)} busy={busy} /></div>:<div className="attendance-locked"><Icon name="lock"/><span><strong>Aanwezigheid gesloten</strong><small>Na afloop kan alleen een coach de registratie aanpassen.</small></span></div>}{canManage && <><div className="detail-manage-actions"><button className="primary detail-edit" onClick={onEdit}>Training aanpassen</button>{onManageAttendance && <button className="secondary orange-outline" onClick={onManageAttendance}>Aanwezigheid beheren</button>}</div><AttendanceSummary event={event} rows={attendance} profiles={profiles} memberships={memberships} expanded /></>}</div></section></div>
}

export function AttendanceButtons({ current, onSelect, busy, compact=false }) {
  return <div className={`attendance-buttons ${compact?'compact':''}`}><button type="button" aria-pressed={current==='present'} className={current==='present'?'attendance-btn present active':'attendance-btn present'} disabled={busy} onClick={() => onSelect('present')}>✓ Aanwezig</button><button type="button" aria-pressed={current==='maybe'} className={current==='maybe'?'attendance-btn maybe active':'attendance-btn maybe'} disabled={busy} onClick={() => onSelect('maybe')}>? Misschien</button><button type="button" aria-pressed={current==='absent'} className={current==='absent'?'attendance-btn absent active':'attendance-btn absent'} disabled={busy} onClick={() => onSelect('absent')}>✕ Afwezig</button></div>
}

export function AttendanceSummary({ event, rows, profiles, memberships, expanded=false }) {
  const [filter, setFilter] = useState('all')
  const profileMap = Object.fromEntries(profiles.map(p => [p.id,p]))
  const teamIds = new Set((event.teamIds ?? []).map(Number))
  const guestIds = new Set(event.guestProfileIds ?? [])
  const invitedIds = event.audienceMode === 'selected' ? guestIds : new Set([
    ...memberships.filter(m => teamIds.has(Number(m.team_id))).map(m => m.profile_id),
    ...guestIds
  ])
  const responseMap = Object.fromEntries(rows.map(row => [row.profile_id,row]))
  const filterIds = (() => {
    if (filter === 'all') return invitedIds
    if (filter === 'guests') return guestIds
    const teamId = Number(filter.replace('team-',''))
    return new Set(memberships.filter(m => Number(m.team_id)===teamId && invitedIds.has(m.profile_id)).map(m => m.profile_id))
  })()
  const eligible = [...filterIds].filter(id => invitedIds.has(id))
  const groups = { present: [], maybe: [], absent: [], none: [] }
  eligible.forEach(id => {
    const row = responseMap[id]
    if (!row) groups.none.push({ profile_id:id })
    else if(row.status==='late') groups.present.push(row)
    else groups[row.status]?.push(row)
  })
  const summaryText = `${groups.present.length} aanwezig · ${groups.maybe.length} misschien · ${groups.absent.length} afwezig · ${groups.none.length} geen reactie`
  const content = <div className="attendance-summary-content"><div className="attendance-filter-row"><button className={filter==='all'?'active':''} onClick={() => setFilter('all')}>Iedereen</button>{(event.teams??[]).map(team => <button key={team.id} className={filter===`team-${team.id}`?'active':''} onClick={() => setFilter(`team-${team.id}`)}>{team.name}</button>)}{guestIds.size>0 && <button className={filter==='guests'?'active':''} onClick={() => setFilter('guests')}>Gasten</button>}</div><div className="attendance-groups">{[['present','Aanwezig'],['maybe','Misschien'],['absent','Afwezig'],['none','Geen reactie']].map(([key,label]) => <div key={key}><strong>{label} · {groups[key].length}</strong>{groups[key].length ? groups[key].map((row,i) => <p key={row.id || `${row.profile_id}-${i}`}>{personName(profileMap[row.profile_id])}{row.status==='late'?' — Te laat':row.note?` — ${row.note}`:''}</p>) : <p className="muted">Niemand</p>}</div>)}</div></div>
  if (expanded) return <section className="attendance-expanded"><div className="attendance-counts"><strong>Aanwezigheid</strong><span>{summaryText}</span></div>{content}</section>
  return <details className="attendance-summary"><summary>{summaryText}</summary>{content}</details>
}
