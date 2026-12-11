'use client'

import { playerSeasonOptions, statYear, seasonTeamOptions } from '../lib/seasons.mjs'

import { useSessionPreference } from './use-session-preference'

import { useState } from 'react'
import { cleanPosition, personName } from '../lib/people'
import { attendanceStatsForPerson, battingRates, competitionKeyForStat, competitionNameForStat, playerCompetitionOptions, playerTeamOptions, statPercent, statRate, statSeasonYear, statTeamName } from '../lib/stats'
import { PlayerProfileModal } from './player-profile'
import { ProfileAvatar, ScreenHeader, SettingsModal } from './ui'

export function StatsSparkline({ values = [], lowerIsBetter = false }) {
  const clean=values.map(Number).filter(Number.isFinite)
  if(clean.length<2) return <div className="stats-sparkline-empty" aria-label="Nog geen trend">—</div>
  const w=180,h=46,p=4,min=Math.min(...clean),max=Math.max(...clean),range=max-min||1
  const pts=clean.map((v,idx)=>{
    const x=p+(idx/(clean.length-1))*(w-p*2)
    const y=h-p-((v-min)/range)*(h-p*2)
    return `${x},${y}`
  }).join(' ')
  return <svg className="stats-sparkline" viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" aria-hidden="true"><polyline points={pts}/>{clean.map((v,idx)=>{const x=p+(idx/(clean.length-1))*(w-p*2),y=h-p-((v-min)/range)*(h-p*2);return <circle key={idx} cx={x} cy={y} r="2.3"/>})}</svg>
}

export function PlayerGameHistoryModal({ person, rows = [], competitions = [], teams = [], context = '', onClose }) {
  return <SettingsModal title="Wedstrijdstats" onClose={onClose}>
    <div className="player-game-history-modal">
      <div className="player-game-history-intro"><div><p className="eyebrow orange">PER WEDSTRIJD</p><h3>{person ? personName(person) : 'Mijn wedstrijden'}</h3></div>{context&&<small>{context}</small>}</div>
      {rows.length ? <div className="stats-game-history player-game-history-list">{[...rows].sort((a,b)=>new Date(b.game_date)-new Date(a.game_date)).map(row=>{
        const avg=Number(row.ab||0)>0?Number(row.h||0)/Number(row.ab):null
        return <article key={row.id||`${row.game_key}-${row.profile_id}`}>
          <div className="stats-game-history-head"><span>{new Date(`${row.game_date}T12:00:00`).toLocaleDateString('nl-NL',{day:'numeric',month:'long',year:'numeric'})}</span><strong>{row.opponent||'Wedstrijd'}</strong></div>
          <div className="player-game-history-context"><span>{statTeamName(row,teams)}</span><span>{competitionNameForStat(row,competitions)}</span></div>
          <div className="stats-game-history-values player-game-history-values"><span><b>{Number(row.ab||0)}</b> AB</span><span><b>{Number(row.h||0)}</b> H</span><span><b>{Number(row.bb||0)}</b> BB</span><span><b>{statRate(avg)}</b> AVG</span>{!row.partial_batting&&<span><b>{Number(row.rbi||0)}</b> RBI</span>}{!row.partial_batting&&<span><b>{Number(row.sb||0)}</b> SB</span>}</div>
        </article>
      })}</div> : <div className="stats-empty-state">Geen wedstrijden binnen dit filter.</div>}
    </div>
  </SettingsModal>
}

export function Stats({ profile, clubSeasons=[], seasonTeams=[], teams = [], competitions = [], attendance = [], gameAttendance = [], trainingEvents = [], calendarEvents = [], gameStats = [], measurements = [], pitchingStats = [], playerCards = [], playerCardMetrics = [], memberships = [], onPrepareProfile, onSaved }) {
  const [statsView,setStatsView]=useState('overview')
  const allOwnGames=gameStats.filter(row=>row.profile_id===profile?.id).sort((a,b)=>new Date(a.game_date)-new Date(b.game_date))
  const statsTeams=seasonTeams.length?seasonTeams:teams
  const {current,years:yearOptions}=playerSeasonOptions({teams:statsTeams,seasons:clubSeasons,games:allOwnGames,pitching:pitchingStats,competitions,attendance,gameAttendance,trainingEvents,calendarEvents,personId:profile?.id})
  const defaultYear=String(current)
  const [storedYear,setSeasonYear]=useSessionPreference(profile?.id,'stats-season-v2:'+defaultYear,'')
  const seasonYear=yearOptions.some(y=>String(y)===String(storedYear))?String(storedYear):defaultYear
  const [teamFilter,setTeamFilter]=useState('total')
  const [competitionFilter,setCompetitionFilter]=useState('total')
  const [gameHistoryOpen,setGameHistoryOpen]=useState(false)
  const [ownProfileOpen,setOwnProfileOpen]=useState(false)
  const [profileOpening,setProfileOpening]=useState(false)
  const year=Number(seasonYear)
  const seasonGames=allOwnGames.filter(row=>statYear(row,competitions,statsTeams)===year)
  const teamOptions=seasonTeamOptions(seasonGames,statsTeams,year)
  const teamGames=teamFilter==='total'?seasonGames:seasonGames.filter(row=>String(row.team_id)===String(teamFilter))
  const competitionOptions=playerCompetitionOptions(teamGames,competitions)
  const ownGames=competitionFilter==='total'?teamGames:teamGames.filter(row=>competitionKeyForStat(row,competitions)===competitionFilter)
  const ownMeasurements=measurements.filter(row=>row.profile_id===profile?.id).sort((a,b)=>new Date(a.measured_at)-new Date(b.measured_at))
  const season=battingRates(ownGames)
  const last5=battingRates(ownGames.slice(-5))
  const rolling=ownGames.map((_,idx)=>battingRates(ownGames.slice(0,idx+1)))
  const team=teams.find(t=>t.member_role==='player') || teams[0]
  const selectedStatsTeam=teamFilter==='total'?null:teamOptions.find(t=>String(t.id)===String(teamFilter))||null
  const att=attendanceStatsForPerson(profile?.id,selectedStatsTeam,attendance,gameAttendance,trainingEvents,calendarEvents,year,{teams:statsTeams,competitions})
  const fmtRate=v=>v==null?'—':Number(v).toFixed(3).replace(/^0/,'')
  const metricSeries=type=>ownMeasurements.filter(r=>r.metric_type===type)
  const exitSeries=metricSeries('exit_velocity'), home1Series=metricSeries('home_to_first')
  const exitLatest=exitSeries.at(-1), home1Latest=home1Series.at(-1)
  const exitBest=exitSeries.length?Math.max(...exitSeries.map(r=>Number(r.value))):null
  const home1Best=home1Series.length?Math.min(...home1Series.map(r=>Number(r.value))):null
  const gameCards=[
    {label:'AVG',value:fmtRate(season.avg),context:`${season.ab||0} AB`,recent:fmtRate(last5.avg),series:rolling.map(r=>r.avg).filter(v=>v!=null)},
    {label:'OB%',value:statPercent(season.obp),context:'On-base percentage',recent:statPercent(last5.obp),series:rolling.map(r=>r.obp).filter(v=>v!=null)},
    {label:'AB',value:String(season.ab||0),context:'At bats',recent:String(last5.ab||0),series:ownGames.map(r=>Number(r.ab||0))},
    {label:'Hits',value:String(season.h||0),context:`${season.ab||0} AB`,recent:String(last5.h||0),series:ownGames.map(r=>Number(r.h||0))},
    {label:'BB',value:String(season.bb||0),context:'Walks',recent:String(last5.bb||0),series:ownGames.map(r=>Number(r.bb||0))},
    {label:'RBI',value:season.hasPartial?'—':String(season.rbi||0),context:season.hasPartial?'Niet aanwezig in historische bron':`${ownGames.length} wedstrijden`,recent:season.hasPartial?'—':String(last5.rbi||0),series:season.hasPartial?[]:ownGames.map(r=>Number(r.rbi||0))},
    {label:'SB',value:season.hasPartial?'—':String(season.sb||0),context:season.hasPartial?'Niet aanwezig in historische bron':'Gestolen honken',recent:season.hasPartial?'—':String(last5.sb||0),series:season.hasPartial?[]:ownGames.map(r=>Number(r.sb||0))}
  ]
  return <section className="stats-page stats-growth-page">
    <ScreenHeader title="Mijn stats" />
    <div className="stats-growth-hero">
      <div className="stats-growth-person"><ProfileAvatar person={profile} size="profile"/><div><h2>{personName(profile)}</h2><p>{team?.name || 'Mijn OG'}{profile?.primary_position?` · ${cleanPosition(profile.primary_position)}`:''}{profile?.jersey_number?` · #${profile.jersey_number}`:''}</p><button type="button" className="secondary stats-profile-open" disabled={profileOpening} onClick={async()=>{setProfileOpening(true);try{await onPrepareProfile?.()}finally{setProfileOpening(false);setOwnProfileOpen(true)}}}>{profileOpening?'Laden…':'Spelersprofiel'}</button></div></div>
      <div className="stats-attendance-summary"><span>Aanwezigheid {year}</span><strong>{att.percentage==null?'—':`${att.percentage}%`}</strong><small>{att.total?`${att.attended} van ${att.total} activiteiten`:'Nog geen gegevens'}</small><div className="stats-attendance-bar"><i style={{width:`${att.percentage||0}%`}}/></div></div>
    </div>
    <div className="stats-context-filters">
      <label>Seizoen<select value={seasonYear} onChange={e=>{setSeasonYear(e.target.value);setTeamFilter('total');setCompetitionFilter('total')}}>{yearOptions.length?yearOptions.map(y=><option key={y} value={y}>{y}</option>):<option value={year}>{year}</option>}</select></label>
      <label>Team<select value={teamFilter} onChange={e=>{setTeamFilter(e.target.value);setCompetitionFilter('total')}}><option value="total">Alle teams</option>{teamOptions.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}</select></label>
      <label>Competitie<select value={competitionFilter} onChange={e=>setCompetitionFilter(e.target.value)}><option value="total">Totaal</option>{competitionOptions.map(c=><option key={c.key} value={c.key}>{c.name}</option>)}</select></label>
    </div>
    <div className="stats-tabs-static"><button className={statsView==='overview'?'active':''} onClick={()=>setStatsView('overview')}>Overzicht</button><button className={statsView==='games'?'active':''} onClick={()=>setStatsView('games')}>Wedstrijden</button><button className={statsView==='trends'?'active':''} onClick={()=>setStatsView('trends')}>Trends</button></div>
    {statsView==='overview' && <>
      <section className="stats-section"><div className="stats-section-heading"><div><h3>Wedstrijdstatistieken</h3>{ownGames.length>0&&<p>{teamFilter==='total'?'Alle teams':teamOptions.find(t=>t.id===teamFilter)?.name} · {competitionFilter==='total'?'Totaal':competitionOptions.find(c=>c.key===competitionFilter)?.name} · {ownGames.length} wedstrijd{ownGames.length===1?'':'en'}</p>}</div>{ownGames.length>0&&<button type="button" className="secondary stats-history-open" onClick={()=>setGameHistoryOpen(true)}>Bekijk per wedstrijd</button>}</div>{ownGames.length?<div className="stats-game-grid">{gameCards.map(card=><article className="stats-game-card" key={card.label}><span>{card.label}</span><strong>{card.value}</strong><small>{card.context}</small><StatsSparkline values={card.series}/><em>Laatste 5 · {card.recent}</em></article>)}</div>:<div className="stats-empty-state">Nog geen wedstrijdgegevens binnen dit filter</div>}</section>
      <section className="stats-section"><div className="stats-section-heading"><div><h3>Metingen</h3>{ownMeasurements.length>0&&<p>Ontwikkeling over tijd</p>}</div></div>{ownMeasurements.length?<div className="stats-development-grid"><article className="stats-development-card"><span>Exit velocity</span><strong>{exitLatest?`${Number(exitLatest.value).toFixed(0)} km/u`:'—'}</strong><small>{exitBest!=null?`Beste: ${exitBest.toFixed(0)} km/u`:'Nog geen metingen'}</small><StatsSparkline values={exitSeries.map(r=>r.value)}/></article><article className="stats-development-card"><span>Home → 1</span><strong>{home1Latest?`${Number(home1Latest.value).toFixed(2).replace('.',',')} sec`:'—'}</strong><small>{home1Best!=null?`Beste: ${home1Best.toFixed(2).replace('.',',')} sec`:'Nog geen metingen'}</small><StatsSparkline values={home1Series.map(r=>r.value)}/></article></div>:<div className="stats-empty-state">Nog geen metingen</div>}</section>
    </>}
    {statsView==='games' && <section className="stats-section"><div className="stats-section-heading"><div><h3>Mijn wedstrijden</h3><p>{year} · {teamFilter==='total'?'Alle teams':teamOptions.find(t=>t.id===teamFilter)?.name} · {competitionFilter==='total'?'Alle competities':competitionOptions.find(c=>c.key===competitionFilter)?.name}</p></div></div>{ownGames.length?<div className="stats-game-history">{[...ownGames].reverse().map(row=><article key={row.id||row.game_key}><div className="stats-game-history-head"><span>{new Date(row.game_date).toLocaleDateString('nl-NL',{day:'numeric',month:'long',year:'numeric'})} · {competitionNameForStat(row,competitions)}</span><strong>{row.opponent||'Wedstrijd'}</strong></div><div className="stats-game-history-values"><span><b>{Number(row.ab||0)}</b> AB</span><span><b>{Number(row.h||0)}</b> H</span><span><b>{row.partial_batting?'—':Number(row.rbi||0)}</b> RBI</span><span><b>{row.partial_batting?'—':Number(row.sb||0)}</b> SB</span><span><b>{statRate(Number(row.ab)?Number(row.h||0)/Number(row.ab):null)}</b> AVG</span></div></article>)}</div>:<div className="stats-empty-state">Nog geen wedstrijdgegevens</div>}</section>}
    {statsView==='trends' && <><section className="stats-section"><div className="stats-section-heading"><div><h3>Slagontwikkeling</h3><p>{year} · {teamFilter==='total'?'Alle teams':teamOptions.find(t=>t.id===teamFilter)?.name} · {competitionFilter==='total'?'Totaal':competitionOptions.find(c=>c.key===competitionFilter)?.name}</p>{season.hasPartial&&<small>Historische 2026-import bevat alleen de beschikbare slagstatistieken uit de bron.</small>}</div></div>{ownGames.length?<div className="stats-trend-grid"><article><span>AVG</span><strong>{fmtRate(season.avg)}</strong><StatsSparkline values={rolling.map(r=>r.avg).filter(v=>v!=null)}/><small>Laatste 5 · {fmtRate(last5.avg)}</small></article></div>:<div className="stats-empty-state">Nog geen wedstrijdgegevens</div>}</section></>}
    {gameHistoryOpen&&<PlayerGameHistoryModal person={profile} rows={ownGames} competitions={competitions} teams={teams} context={`${year} · ${teamFilter==='total'?'Alle teams':teamOptions.find(t=>t.id===teamFilter)?.name||'Team'} · ${competitionFilter==='total'?'Alle competities':competitionOptions.find(c=>c.key===competitionFilter)?.name||'Competitie'}`} onClose={()=>setGameHistoryOpen(false)}/>}
    {ownProfileOpen&&<PlayerProfileModal clubSeasons={clubSeasons} person={profile} competitions={competitions} teams={statsTeams} team={team} viewerProfile={profile} viewerMembership={memberships.find(row=>row.profile_id===profile?.id&&Number(row.team_id)===Number(team?.id))||null} attendance={attendance} gameAttendance={gameAttendance} trainingEvents={trainingEvents} calendarEvents={calendarEvents} gameStats={gameStats} measurements={measurements} pitchingStats={pitchingStats} playerCards={playerCards} playerCardMetrics={playerCardMetrics} memberships={memberships} onChanged={onSaved} onClose={()=>setOwnProfileOpen(false)}/>}
  </section>
}
