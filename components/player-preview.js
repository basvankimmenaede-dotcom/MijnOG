'use client'

import { playerSeasonOptions, statYear } from '../lib/seasons.mjs'
import { useEffect, useState } from 'react'
import { AgendaEventCard } from './agenda'
import { EventAttendanceRoster } from './event-attendance-roster'
import { rosterRevision } from '../lib/attendance-roster.mjs'
import { Dashboard } from './dashboard'
import { Icon, ProfileAvatar, SettingsModal } from './ui'
import { personName } from '../lib/people'
import { attendanceStatusLabel, eventKeyCandidates, eventTeamMatches, eventTypeLabel, findTransportEvent, isOwnEvent } from '../lib/events'
import { formatClock, formatLongDate, formatTimeRange } from '../lib/format'
import { battingRates, statRate } from '../lib/stats'
import { supabase } from '../lib/supabase'

export function PlayerPreview({profile,clubSeasons=[],competitions=[],profiles=[],memberships=[],teams=[],trainingEvents=[],calendarEvents=[],attendance=[],gameAttendance=[],gameStats=[],messages=[],transportEvents=[],transportResponses=[],initialTeamId,onClose,onRefresh}){
  const activeTeams=teams.filter(t=>t.is_active!==false&&t.seasons?.is_active!==false)
  const players=profiles.filter(p=>memberships.some(m=>m.profile_id===p.id&&m.member_role==='player'&&activeTeams.some(t=>String(t.id)===String(m.team_id)))).sort((a,b)=>personName(a).localeCompare(personName(b),'nl'))
  const first=players.find(p=>memberships.some(m=>m.profile_id===p.id&&m.member_role==='player'&&String(m.team_id)===String(initialTeamId)))||players[0]
  const [id,setId]=useState(first?.id||''),[filter,setFilter]=useState(''),[tab,setTab]=useState('Home'),[detail,setDetail]=useState(null),[fresh,setFresh]=useState(null),[error,setError]=useState(''),[loading,setLoading]=useState(false),[chosenYear,setYear]=useState('')
  const person=players.find(p=>p.id===id)
  const playerTeams=activeTeams.flatMap(t=>memberships.some(m=>m.profile_id===id&&m.member_role==='player'&&String(m.team_id)===String(t.id))?[{...t,member_role:'player'}]:[])
  const events=[...calendarEvents,...trainingEvents.filter(e=>e.audienceMode!=='selected'||e.guestProfileIds?.includes(id))].filter(e=>isOwnEvent(e,playerTeams,id)).sort((a,b)=>new Date(a.start)-new Date(b.start))
  const personalTraining=fresh?.id===id?fresh.attendance:attendance.filter(r=>r.profile_id===id)
  const personalGames=fresh?.id===id?fresh.gameAttendance:gameAttendance.filter(r=>r.profile_id===id)
  const personalStatus=e=>e.type==='game'?[...personalGames].filter(r=>eventKeyCandidates(e).includes(r.event_key)).sort((a,b)=>String(b.updated_at||'').localeCompare(String(a.updated_at||'')))[0]:personalTraining.find(r=>String(r.event_id)===String(e.id))
  const ownAttendance=Object.fromEntries(personalTraining.map(r=>[String(r.event_id),r]))
  const ownGameAttendance=Object.fromEntries([...personalGames].sort((a,b)=>String(a.updated_at||'').localeCompare(String(b.updated_at||''))).map(r=>[r.event_key,r]))
  const playerMessages=messages.filter(m=>playerTeams.some(t=>String(t.id)===String(m.team_id)))
  const {current,years}=playerSeasonOptions({teams:playerTeams,seasons:clubSeasons,games:gameStats,competitions,attendance:personalTraining,gameAttendance:personalGames,trainingEvents,calendarEvents,personId:id})
  const year=years.some(y=>String(y)===chosenYear)?chosenYear:String(current)
  const stats=gameStats.filter(r=>r.profile_id===id&&statYear(r,competitions,playerTeams)===Number(year))
  const batting=battingRates(stats)
  const upcoming=events.filter(e=>new Date(e.end||e.start).getTime()>=Date.now())
  const [timeFilter,setTimeFilter]=useState('upcoming')
  const visibleEvents=timeFilter==='upcoming'?upcoming:events.filter(e=>new Date(e.end||e.start).getTime()<Date.now()).reverse()
  useEffect(()=>{
    let live=true;setFresh(null);setError('');setDetail(null)
    if(!id||profile?.role!=='admin')return
    setLoading(true)
    Promise.all([supabase.from('attendance').select('event_id,profile_id,status,updated_at').eq('profile_id',id),supabase.from('game_attendance').select('event_key,profile_id,status,updated_at').eq('profile_id',id)]).then(([a,g])=>{if(!live)return;if(a.error||g.error)throw a.error||g.error;setFresh({id,attendance:a.data||[],gameAttendance:g.data||[]})}).catch(e=>{if(live)setError(e.message||'Aanwezigheid ophalen mislukt')}).finally(()=>{if(live)setLoading(false)})
    return()=>{live=false}
  },[id,profile?.role])
  useEffect(()=>{if(detail)document.getElementById('player-preview-detail')?.scrollIntoView({block:'nearest',behavior:'smooth'})},[detail])
  if(profile?.role!=='admin')return null
  return <SettingsModal title="Bekijken als speelster" onClose={onClose} wide>
    <div className="player-preview-shell">
      <div className="player-preview-banner"><Icon name="info"/><span><strong>Alleen-lezen kijkmodus</strong><small>Je blijft ingelogd als beheerder. Er wordt niets namens de speelster opgeslagen.</small></span></div>
      <label>Zoek speelster<input value={filter} onChange={e=>setFilter(e.target.value)} placeholder="Naam zoeken"/></label>
      <label>Speelster<select value={id} onChange={e=>{setId(e.target.value);setYear('');setTab('Home')}}><option value="">Kies speelster</option>{players.filter(p=>p.id===id||personName(p).toLocaleLowerCase('nl').includes(filter.toLocaleLowerCase('nl'))).map(p=><option key={p.id} value={p.id}>{personName(p)}{p.is_placeholder?' (nog geen account)':''}</option>)}</select></label>
      {person&&<>
        <div className="player-preview-identity"><ProfileAvatar person={person} size="small"/><div><strong>{personName(person)}</strong><small>{playerTeams.map(t=>t.name).join(' · ')}</small></div></div>
        {person.is_placeholder&&<p className="muted">Dit profiel heeft nog geen eigen Mijn OG-account; dit is een simulatie van de agenda.</p>}
        <div className="activity-type-tabs player-preview-tabs">{['Home','Agenda','Stats','Team'].map(t=><button type="button" className={tab===t?'active':''} key={t} onClick={()=>{setTab(t);setDetail(null)}}>{t}</button>)}</div>
        {loading&&<p className="muted">Aanwezigheid ophalen…</p>}{error&&<p className="notice error">{error}. Eerder geladen gegevens worden getoond.</p>}
        {tab==='Home'&&<Dashboard readOnly profile={person} teams={playerTeams} events={events} messages={playerMessages} ownAttendance={ownAttendance} ownGameAttendance={ownGameAttendance} calendarState={{loading:false}} transportEvents={transportEvents} transportResponses={transportResponses} onAttendance={()=>{}} attendanceBusy={true} onAgenda={()=>setTab('Agenda')} onTeam={()=>setTab('Team')} onStats={()=>setTab('Stats')}/>}
        {tab==='Agenda'&&<><div className="agenda-time-tabs"><button type="button" className={timeFilter==='upcoming'?'active':''} onClick={()=>setTimeFilter('upcoming')}>Komend</button><button type="button" className={timeFilter==='past'?'active':''} onClick={()=>setTimeFilter('past')}>Gespeeld</button></div><div className="agenda-card-list">{visibleEvents.map(e=><AgendaEventCard key={e.uid||e.id} event={e} current={personalStatus(e)} onDetails={()=>setDetail(e)} attendance={[]} transportEvent={findTransportEvent(e,transportEvents)} transportResponses={transportResponses} played={timeFilter==='past'}/>)}</div>{!visibleEvents.length&&<p className="muted">Geen activiteiten.</p>}</>}
        {tab==='Stats'&&<div className="activity-block"><label>Seizoen<select value={year} onChange={e=>setYear(e.target.value)}>{years.map(y=><option key={y} value={y}>{y}</option>)}</select></label><p className="muted">Persoonlijke slagstatistieken uit de clubregistratie.</p><div className="player-preview-stats">{[['AVG',statRate(batting.avg)],['OBP',statRate(batting.obp)],['SLG',statRate(batting.slg)],['SB',stats.length&&!batting.hasPartial?batting.sb:'—']].map(([label,value])=><div key={label}><small>{label}</small><strong>{value}</strong></div>)}</div>{!stats.length&&<p className="muted">Geen statistieken voor dit seizoen.</p>}</div>}
        {tab==='Team'&&<div className="activity-block">{playerTeams.map(t=><div key={t.id} className="player-preview-team"><strong>{t.name}</strong><small>{memberships.filter(m=>String(m.team_id)===String(t.id)&&m.member_role==='player').length} spelers</small></div>)}</div>}
        {detail&&<section id="player-preview-detail" className="player-preview-detail" role="dialog" aria-label="Activiteit bekijken"><div className="activity-block-head"><h3>{detail.title}</h3><button type="button" className="sheet-icon-button" onClick={()=>setDetail(null)} aria-label="Details sluiten"><Icon name="close"/></button></div><p>{eventTypeLabel(detail)} · {formatLongDate(detail.start)}</p><p>{formatTimeRange(detail.start,detail.end)}{detail.meetAt?' · Verzamelen '+formatClock(detail.meetAt):''}</p>{detail.location&&<p>{detail.location}</p>}{detail.description&&<p>{detail.description}</p>}<strong className={'preview-status '+(personalStatus(detail)?.status||'')}>{attendanceStatusLabel(personalStatus(detail)?.status)}</strong><EventAttendanceRoster event={detail} previewProfileId={id} revision={rosterRevision([...personalTraining,...personalGames])}/><small>Deelname aanpassen is uitgeschakeld in deze kijkmodus.</small></section>}
      </>}
    </div>
  </SettingsModal>
}
