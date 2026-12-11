'use client'
import {eventTypeLabel,attendanceStatusLabel} from '../lib/events'
import {formatClock,formatTimeRange,formatLongDate} from '../lib/format'
import {Icon} from './ui'

export function AttendanceStatus({status,cancelled=false}){
  const tone=cancelled?'cancelled':['present','late','maybe','absent','injured'].includes(status)?status:'none'
  return <span className={'og-status '+tone}>{cancelled?'Afgelast':attendanceStatusLabel(status)}</span>
}

export function ActivityRow({event,onOpen,children,showLocation=true,showMeet=true,showDate=false}){
  const date=new Date(event.start),cancelled=event.status==='cancelled'
  return <article className={'og-activity'+(cancelled?' cancelled':'')}>
    <div className="og-activity-date" aria-label={formatLongDate(event.start)}><strong>{date.getDate()}</strong><small>{date.toLocaleDateString('nl-NL',{month:'short'}).replace('.','')}</small></div>
    <div className="og-activity-main">
      <span className="og-activity-kind">{eventTypeLabel(event)}{cancelled?' · Afgelast':''}</span>
      {onOpen?<button type="button" className="og-activity-title" onClick={onOpen} aria-label={'Bekijk '+event.title}>{event.title}</button>:<h3 className="og-activity-title">{event.title}</h3>}
      <div className="og-activity-meta">
        {showDate&&<span><Icon name="calendar"/>{formatLongDate(event.start)}</span>}
        <span><Icon name="clock"/>{formatTimeRange(event.start,event.end)}</span>
        {showLocation&&event.location&&<span><Icon name="pin"/>{event.location}</span>}
        {showMeet&&event.meetAt&&<span><Icon name="people"/>Verzamelen {formatClock(event.meetAt)}</span>}
      </div>
      {children&&<div className="og-activity-extra">{children}</div>}
    </div>
    {onOpen&&<span className="og-activity-chevron" aria-hidden="true"><Icon name="chevron"/></span>}
  </article>
}
