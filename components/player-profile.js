'use client'

import { playerSeasonOptions, playerTeamsForProfile, statYear, seasonTeamOptions, eventYear, attendanceGameYear } from '../lib/seasons.mjs'

import { useState } from 'react'
import { eventKeyCandidates, eventTeamMatches } from '../lib/events'
import { formatLongDate, formatShortDate } from '../lib/format'
import { cleanPosition, cleanPositions, personName } from '../lib/people'
import { attendanceStatsForPerson, battingRates, competitionKeyForStat, formatCardValue, metricKeyFromLabel, pitchingStatsForPlayer, playerCardTemplates, playerCompetitionOptions, playerTeamOptions, statPercent, statRate, statSeasonYear } from '../lib/stats'
import { supabase } from '../lib/supabase'
import { PlayerGameHistoryModal } from './stats'
import { Icon, PlayerCoachingModal, PlayerStatDetailModal, ProfileAvatar, SettingsModal } from './ui'

export function PlayerMissedAttendanceModal({ person, team, attendance = [], gameAttendance = [], trainingEvents = [], calendarEvents = [], seasonYear, seasonTeams=[], competitions=[], onClose }) {
  const contextTeams=team?[team,...seasonTeams]:seasonTeams
  const inYear=ev=>!seasonYear || eventYear(ev,competitions,contextTeams)===Number(seasonYear)
  const trainingMap=new Map(trainingEvents.filter(ev=>inYear(ev)&&(!team||(ev.teamIds?.length?ev.teamIds:[ev.teamId]).map(Number).includes(Number(team.id)))).map(ev=>[String(ev.id),ev]))
  const missedTrainings=attendance.filter(row=>row.profile_id===person?.id&&['absent','injured'].includes(row.status)&&trainingMap.has(String(row.event_id))).map(row=>{const ev=trainingMap.get(String(row.event_id));return {key:`training-${row.event_id}`,type:'Training',title:ev?.title||'Training',start:ev?.start,status:row.status,note:row.note}})
  const games=calendarEvents.filter(ev=>inYear(ev)&&(!team||eventTeamMatches(ev,[team]).includes(Number(team.id))))
  const missedGames=gameAttendance.filter(row=>row.profile_id===person?.id&&['absent','injured'].includes(row.status) ).map(row=>{const actual=calendarEvents.find(item=>eventKeyCandidates(item).includes(row.event_key));if(seasonYear&&attendanceGameYear(row,actual,competitions,contextTeams)!==Number(seasonYear))return null;const ev=games.find(item=>eventKeyCandidates(item).includes(row.event_key));if(team&&!ev)return null;return {key:`game-${row.event_key}-${row.event_start}`,type:'Wedstrijd',title:ev?.title||row.event_title||row.opponent||'Wedstrijd',start:ev?.start||row.event_start,status:row.status,note:row.note}}).filter(Boolean)
  const missed=[...missedTrainings,...missedGames].sort((a,b)=>new Date(b.start)-new Date(a.start))
  return <SettingsModal title="Gemiste activiteiten" onClose={onClose}><div className="player-missed-attendance"><div className="player-game-history-intro"><div><p className="eyebrow orange">AANWEZIGHEID · {seasonYear}</p><h3>{personName(person)}</h3></div><small>{missed.length} gemist</small></div>{missed.length?<div className="player-game-history-list">{missed.map(item=><article key={item.key}><div className="stats-game-history-head"><span>{item.start?formatLongDate(item.start):'Datum onbekend'}</span><strong>{item.title}</strong></div><div className="player-game-history-context"><span>{item.type}</span><span>{item.status==='injured'?'Geblesseerd':'Afwezig'}</span></div>{item.note&&<p className="player-attendance-reason"><strong>Reden:</strong> {item.note}</p>}</article>)}</div>:<div className="stats-empty-state">Geen gemiste activiteiten in {seasonYear}.</div>}</div></SettingsModal>
}

export function PlayerProfileModal({ person, team, teams = [], clubSeasons=[], memberships=[], competitions = [], viewerProfile, viewerMembership, attendance = [], gameAttendance = [], trainingEvents = [], calendarEvents = [], gameStats = [], measurements = [], pitchingStats = [], playerCards = [], playerCardMetrics = [], onChanged, onClose }) {
  const canSeeAttendance = viewerProfile?.id === person?.id || viewerProfile?.role === 'admin' || viewerMembership?.member_role === 'coach'
  const canManageCards = viewerProfile?.role === 'admin' || viewerMembership?.member_role === 'coach'
  const canEditPlayerDetails = Boolean(team?.id) && (viewerProfile?.role === 'admin' || viewerMembership?.member_role === 'coach')
  const canSeePlayerStats = viewerProfile?.id === person?.id || viewerProfile?.role === 'admin' || viewerMembership?.member_role === 'coach'
  const allPlayerGames=gameStats.filter(row=>row.profile_id===person?.id).sort((a,b)=>new Date(a.game_date)-new Date(b.game_date))
  const seasonTeams=playerTeamsForProfile(teams,memberships,person?.id,team)
  const {current,years:playerYears}=playerSeasonOptions({teams:seasonTeams,seasons:clubSeasons,games:allPlayerGames,pitching:pitchingStats,competitions,attendance,gameAttendance,trainingEvents,calendarEvents,personId:person?.id})
  const [selectedSeason,setProfileSeason]=useState('')
  const profileSeason=playerYears.some(y=>String(y)===selectedSeason)?selectedSeason:String(current)
  const [profileTeam,setProfileTeam]=useState('total')
  const [profileCompetition,setProfileCompetition]=useState('total')
  const [profileGameHistoryOpen,setProfileGameHistoryOpen]=useState(false)
  const [attendanceHistoryOpen,setAttendanceHistoryOpen]=useState(false)
  const [statDetailOpen,setStatDetailOpen]=useState(null)
  const [coachingOpen,setCoachingOpen]=useState(null)
  const profileYear=Number(profileSeason)
  const playerSeasonGames=allPlayerGames.filter(row=>statYear(row,competitions,seasonTeams)===profileYear)
  const profileTeamOptions=seasonTeamOptions(playerSeasonGames,seasonTeams,profileYear)
  const playerTeamGames=profileTeam==='total'?playerSeasonGames:playerSeasonGames.filter(row=>String(row.team_id)===String(profileTeam))
  const profileCompetitionOptions=playerCompetitionOptions(playerTeamGames,competitions)
  const playerFilteredGames=profileCompetition==='total'?playerTeamGames:playerTeamGames.filter(row=>competitionKeyForStat(row,competitions)===profileCompetition)
  const performance=canSeePlayerStats?battingRates(playerFilteredGames):null
  const selectedPitching=pitchingStats.filter(row=>row.profile_id===person?.id&&statYear(row,competitions,seasonTeams)===profileYear&&(profileTeam==='total'||String(row.team_id)===String(profileTeam))&&(profileCompetition==='total'||competitionKeyForStat(row,competitions)===profileCompetition))
  const pitching=canSeePlayerStats?pitchingStatsForPlayer(person?.id,null,selectedPitching):null
  const selectedProfileTeam=profileTeam==='total'?null:profileTeamOptions.find(t=>String(t.id)===String(profileTeam))||null
  const stats = canSeeAttendance ? attendanceStatsForPerson(person?.id, selectedProfileTeam, attendance, gameAttendance, trainingEvents, calendarEvents, profileYear,{teams:seasonTeams,competitions}) : null
  const cards = playerCards.filter(card=>card.player_id===person?.id && (!team || card.team_id==null || Number(card.team_id)===Number(team.id)))
  const [cardEditor,setCardEditor]=useState(null)
  const [measurementMetric,setMeasurementMetric]=useState(null)
  const [detailsEditor,setDetailsEditor]=useState(false)
  const [profileView,setProfileView]=useState('overview')
  const profileTabs=[['overview','Overzicht'],...(canSeePlayerStats?[['stats','Statistieken']]:[]),['development','Metingen'],...(canSeeAttendance?[['attendance','Aanwezigheid']]:[]),...(canSeePlayerStats?[['coaching','Coaching']]:[])]
  const secondary=(person?.secondary_positions||[]).filter(Boolean)
  const isPitcher=[person?.primary_position,...secondary].some(position=>/(^|[^A-Z])P([^A-Z]|$)/.test(String(position||'').toUpperCase()))
  const throwsLabel=person?.throws_hand==='L'?'Links':person?.throws_hand==='R'?'Rechts':'Niet ingevuld'
  const batsLabel=person?.bats_side==='S'?'Switch':person?.bats_side==='L'?'Links':person?.bats_side==='R'?'Rechts':'Niet ingevuld'
  return <SettingsModal title="Spelersprofiel" onClose={onClose} wide>
    <div className="player-profile-modal">
      <div className="player-profile-hero player-profile-hero-v2">
        <div className="player-profile-avatar-wrap"><ProfileAvatar person={person} size="profile"/>{person?.jersey_number&&<span className="player-profile-number">#{person.jersey_number}</span>}</div>
        <div className="player-profile-identity"><p className="eyebrow orange">{team?.name || 'MIJN OG'}</p><h2>{personName(person)}</h2><p className="player-profile-position">{cleanPosition(person?.primary_position) || 'Positie niet ingevuld'}{secondary.length ? ` · ${cleanPositions(secondary).join(' / ')}` : ''}</p>{person?.is_placeholder&&<p className="player-profile-subline">Nog geen Mijn OG-account</p>}</div>
      </div>
      <nav className="og-tabs og-profile-tabs" aria-label="Spelersprofiel onderdelen">{profileTabs.map(([key,label])=><button type="button" key={key} aria-pressed={profileView===key} onClick={()=>setProfileView(key)}>{label}</button>)}</nav>
      {profileView==='overview'&&<><div className="player-profile-data">
        <div><span>Primaire positie</span><strong>{cleanPosition(person?.primary_position) || 'Niet ingevuld'}</strong></div>
        <div><span>Secundair</span><strong>{secondary.length ? cleanPositions(secondary).join(', ') : 'Niet ingevuld'}</strong></div>
        <div><span>Gooit</span><strong>{throwsLabel}</strong></div>
        <div><span>Slaat</span><strong>{batsLabel}</strong></div>
      </div>
      {canEditPlayerDetails&&<button type="button" className="secondary orange-outline player-details-edit" onClick={()=>setDetailsEditor(true)}><Icon name="edit"/> Spelersgegevens aanpassen</button>}</>}
      {(profileView==='stats'||profileView==='attendance')&&canSeePlayerStats&&<div className="og-section">
        <div className="player-stats-context-filters"><label>Seizoen<select value={profileSeason} onChange={e=>{setProfileSeason(e.target.value);setProfileTeam('total');setProfileCompetition('total')}}>{playerYears.length?playerYears.map(y=><option key={y} value={y}>{y}</option>):<option value={profileYear}>{profileYear}</option>}</select></label><label>Team<select value={profileTeam} onChange={e=>{setProfileTeam(e.target.value);setProfileCompetition('total')}}><option value="total">Alle teams</option>{profileTeamOptions.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}</select></label><label>Competitie<select value={profileCompetition} onChange={e=>setProfileCompetition(e.target.value)}><option value="total">Totaal</option>{profileCompetitionOptions.map(c=><option key={c.key} value={c.key}>{c.name}</option>)}</select></label></div></div>}
      {profileView==='stats'&&canSeePlayerStats&&<section className="player-custom-cards"><article className="player-measurement-card player-game-stats-card"><button type="button" className="og-profile-card-link" onClick={()=>setProfileGameHistoryOpen(true)}>
          <div className="player-measurement-card-head"><span className="player-measurement-card-icon"><Icon name="stats"/></span><div><strong>Wedstrijdstats</strong><small>{profileYear} · {profileTeam==='total'?'Alle teams / invalbeurten':profileTeamOptions.find(t=>t.id===profileTeam)?.name||'Team'} · {profileCompetition==='total'?'Totaal':profileCompetitionOptions.find(c=>c.key===profileCompetition)?.name||'Competitie'}</small></div><Icon name="chevron"/></div></button>
          <div className="player-profile-stats-grid player-profile-stat-buttons">{[['AVG',statRate(performance.avg)],['OB%',statPercent(performance.obp)],['AB',performance.ab||0],['Hits',performance.h||0],['BB',performance.bb||0],['RBI',performance.rbi==null?'—':performance.rbi],['SB',performance.sb==null?'—':performance.sb]].map(([label,value])=><button type="button" key={label} onClick={e=>{e.stopPropagation();setStatDetailOpen(label)}}><span>{label}</span><strong>{value}</strong><small>Bekijk</small></button>)}</div>
        </article>
        {canSeePlayerStats&&(isPitcher||pitching.hasData)&&<article className="player-measurement-card player-game-stats-card">
          <div className="player-measurement-card-head"><span className="player-measurement-card-icon"><Icon name="target"/></span><div><strong>Pitchingstats</strong><small>{profileYear} · {profileCompetition==='total'?'Totaal':profileCompetitionOptions.find(c=>c.key===profileCompetition)?.name||'Competitie'}</small></div></div>
          <div className="player-profile-stats-grid">{[['IP',pitching.ip],['ERA',pitching.era],['WHIP',pitching.whip],['K',pitching.k],['BB',pitching.bb],['Strike %',pitching.strikePct],['FPS %',pitching.fpsPct]].map(([label,value])=><div key={label}><span>{label}</span><strong>{value}</strong></div>)}</div>
        </article>}
      </section>}
      {profileView==='development'&&<section className="player-custom-cards"><div className="player-cards-heading"><h3>Metingen & ontwikkeling</h3></div>
        {cards.map(card=>{
          const metrics=playerCardMetrics.filter(metric=>metric.card_id===card.id)
          return <article className="player-measurement-card" key={card.id}>
            <div className="player-measurement-card-head"><span className="player-measurement-card-icon"><Icon name={card.icon||'stats'}/></span><div><strong>{card.title}</strong><small>{metrics.length} meetpunt{metrics.length===1?'':'en'}</small></div>{canManageCards&&<button className="sheet-icon-button" onClick={()=>setCardEditor(card)} aria-label={`${card.title} instellen`}><Icon name="edit"/></button>}</div>
            {metrics.length?<div className="player-metric-list">{metrics.map(metric=>{
              const history=measurements.filter(row=>Number(row.card_metric_id)===Number(metric.id)||(metric.metric_key&&row.metric_type===metric.metric_key)).sort((a,b)=>new Date(b.measured_at)-new Date(a.measured_at))
              const latest=history[0]
              const best=history.length?[...history].sort((a,b)=>metric.goal_direction==='lower'?Number(a.value)-Number(b.value):Number(b.value)-Number(a.value))[0]:null
              return <button type="button" className="player-metric-row" key={metric.id} onClick={()=>setMeasurementMetric(metric)}><span><strong>{metric.label}</strong><small>{latest?`Laatste meting · ${formatShortDate(latest.measured_at)}`:'Nog niet gemeten'}</small></span><span className="player-metric-result"><strong>{latest?formatCardValue(latest.value,metric.unit):'—'}</strong>{best&&<small>PR {formatCardValue(best.value,metric.unit)}</small>}</span><Icon name="chevron"/></button>
            })}</div>:<p className="muted player-card-empty">Nog geen meetpunten ingesteld.</p>}
          </article>
        })}
        {!cards.length&&<div className="player-cards-empty"><Icon name="stats"/><strong>Nog geen aanvullende metingen</strong><p>Nieuwe metingen worden door de coach vanuit Team stats toegevoegd.</p></div>}
      </section>}
      {profileView==='coaching'&&canSeePlayerStats&&<section className="player-coaching-launchers"><div className="player-cards-heading"><div><p className="eyebrow orange">COACHING & ONTWIKKELING</p><h3>Mijn ontwikkeling</h3></div></div><div className="player-coaching-button-grid"><button type="button" onClick={()=>setCoachingOpen('strengths')}><Icon name="star"/><span><strong>Sterke punten</strong><small>Wat gaat goed</small></span><Icon name="chevron"/></button><button type="button" onClick={()=>setCoachingOpen('development')}><Icon name="target"/><span><strong>Ontwikkelpunten</strong><small>Maximaal 3 actief</small></span><Icon name="chevron"/></button><button type="button" onClick={()=>setCoachingOpen('mental')}><Icon name="heart"/><span><strong>Mental coaching</strong><small>Focus & mentale doelen</small></span><Icon name="chevron"/></button><button type="button" onClick={()=>setCoachingOpen('progress')}><Icon name="stats"/><span><strong>Mijn ontwikkeling</strong><small>Behaalde doelen</small></span><Icon name="chevron"/></button></div></section>}
      {profileView==='attendance'&&canSeeAttendance && <section className="player-attendance-card player-attendance-open" role="button" tabIndex="0" onClick={()=>setAttendanceHistoryOpen(true)} onKeyDown={e=>{if(e.key==='Enter'||e.key===' ')setAttendanceHistoryOpen(true)}}>
        <div className="player-attendance-heading"><div><p className="eyebrow orange">AANWEZIGHEID · {profileYear}</p><h3>{stats.percentage == null ? 'Nog geen percentage' : `${stats.percentage}%`}</h3></div><span className="player-attendance-open-meta">{stats.total} geregistreerde sessie{stats.total===1?'':'s'} <Icon name="chevron"/></span></div>
        {stats.total ? <><div className="attendance-progress"><span style={{width:`${stats.percentage}%`}} /></div><div className="player-attendance-grid">
          <div><strong>{stats.present}</strong><span>Aanwezig</span></div>
          <div><strong>{stats.absent}</strong><span>Afwezig</span></div>
          <div><strong>{stats.injured}</strong><span>Geblesseerd</span></div>
          <div><strong>{stats.late}</strong><span>Te laat</span></div>
          <div className="missed"><strong>{stats.missed}</strong><span>Totaal gemist</span></div>
        </div><small className="player-attendance-note">Percentage = Aanwezig + Te laat ten opzichte van alle definitief geregistreerde sessies.</small></> : <p className="muted">Er zijn nog geen definitief geregistreerde trainingen of wedstrijden.</p>}
      </section>}
    </div>
    {statDetailOpen&&<PlayerStatDetailModal metric={statDetailOpen} person={person} rows={playerFilteredGames} onClose={()=>setStatDetailOpen(null)}/>}
    {coachingOpen&&<PlayerCoachingModal mode={coachingOpen} person={person} team={team} viewerProfile={viewerProfile} viewerMembership={viewerMembership} onClose={()=>setCoachingOpen(null)}/>}
    {profileGameHistoryOpen&&<PlayerGameHistoryModal person={person} rows={playerFilteredGames} competitions={competitions} teams={teams} context={`${profileYear} · ${profileTeam==='total'?'Alle teams':profileTeamOptions.find(t=>t.id===profileTeam)?.name||'Team'} · ${profileCompetition==='total'?'Alle competities':profileCompetitionOptions.find(c=>c.key===profileCompetition)?.name||'Competitie'}`} onClose={()=>setProfileGameHistoryOpen(false)}/>}
    {attendanceHistoryOpen&&<PlayerMissedAttendanceModal person={person} team={selectedProfileTeam} attendance={attendance} gameAttendance={gameAttendance} trainingEvents={trainingEvents} calendarEvents={calendarEvents} seasonYear={profileYear} seasonTeams={seasonTeams} competitions={competitions} onClose={()=>setAttendanceHistoryOpen(false)}/>}
    {cardEditor&&<PlayerCardEditorModal person={person} team={team} card={cardEditor.id?cardEditor:null} metrics={cardEditor.id?playerCardMetrics.filter(metric=>metric.card_id===cardEditor.id):[]} viewerProfile={viewerProfile} onClose={()=>setCardEditor(null)} onSaved={async()=>{setCardEditor(null);await onChanged?.()}} />}
    {measurementMetric&&<PlayerMeasurementModal metric={measurementMetric} person={person} team={team} viewerProfile={viewerProfile} canManage={canManageCards} history={measurements.filter(row=>Number(row.card_metric_id)===Number(measurementMetric.id)||(measurementMetric.metric_key&&row.metric_type===measurementMetric.metric_key))} onClose={()=>setMeasurementMetric(null)} onSaved={async()=>{await onChanged?.()}} />}
    {detailsEditor&&<PlayerDetailsEditorModal person={person} team={team} onClose={()=>setDetailsEditor(false)} onSaved={async()=>{await onChanged?.();setDetailsEditor(false);onClose()}}/>}
  </SettingsModal>
}

export function PlayerDetailsEditorModal({person,team,onClose,onSaved}){
  const [form,setForm]=useState({jersey_number:person?.jersey_number||'',primary_position:person?.primary_position||'',secondary_positions:(person?.secondary_positions||[]).join(', '),throws_hand:person?.throws_hand||'',bats_side:person?.bats_side||''})
  const [busy,setBusy]=useState(false),[feedback,setFeedback]=useState('')
  async function save(){
    setBusy(true);setFeedback('')
    const {error}=await supabase.rpc('update_team_player_details',{p_team_id:Number(team.id),p_profile_id:person.id,p_jersey_number:form.jersey_number.trim()||null,p_primary_position:cleanPosition(form.primary_position)||null,p_secondary_positions:cleanPositions(form.secondary_positions.split(',')),p_throws_hand:form.throws_hand||null,p_bats_side:form.bats_side||null})
    if(error){setFeedback(`Opslaan mislukt: ${error.message}`);setBusy(false);return}
    await onSaved()
  }
  return <SettingsModal title="Spelersgegevens aanpassen" onClose={onClose}><div className="form-stack"><p className="settings-modal-intro">Je past de sportgegevens van <strong>{personName(person)}</strong> aan voor {team?.name}.</p><div className="form-two equal-fields"><label>Rugnummer<input value={form.jersey_number} onChange={e=>setForm({...form,jersey_number:e.target.value})} placeholder="Bijv. 12"/></label><label>Primaire positie<input value={form.primary_position} onChange={e=>setForm({...form,primary_position:e.target.value.toUpperCase()})} placeholder="Bijv. SS"/></label></div><label>Secundaire posities<input value={form.secondary_positions} onChange={e=>setForm({...form,secondary_positions:e.target.value.toUpperCase()})} placeholder="Bijv. 2B, 3B"/><small className="field-help">Scheid meerdere posities met een komma.</small></label><div className="form-two equal-fields"><label>Gooit<select value={form.throws_hand} onChange={e=>setForm({...form,throws_hand:e.target.value})}><option value="">Niet ingesteld</option><option value="R">Rechts</option><option value="L">Links</option></select></label><label>Slaat<select value={form.bats_side} onChange={e=>setForm({...form,bats_side:e.target.value})}><option value="">Niet ingesteld</option><option value="R">Rechts</option><option value="L">Links</option><option value="S">Switch</option></select></label></div>{feedback&&<div className="notice error">{feedback}</div>}<button className="primary" disabled={busy} onClick={save}>{busy?'Opslaan…':'Spelersgegevens opslaan'}</button></div></SettingsModal>
}

export function PlayerCardEditorModal({person,team,card,metrics=[],viewerProfile,onClose,onSaved}){
  const [title,setTitle]=useState(card?.title||'')
  const [icon,setIcon]=useState(card?.icon||'stats')
  const [rows,setRows]=useState(()=>metrics.map(m=>({id:m.id,label:m.label,unit:m.unit||'',goal_direction:m.goal_direction||'higher',metric_key:m.metric_key||metricKeyFromLabel(m.label,m.id)})))
  const [busy,setBusy]=useState(false),[feedback,setFeedback]=useState('')
  function chooseTemplate(template){setTitle(template.title);setIcon(template.icon);setRows(template.metrics.map(([label,unit,goal_direction,metric_key])=>({label,unit,goal_direction,metric_key})))}
  function changeRow(index,key,value){setRows(current=>current.map((row,i)=>i===index?{...row,[key]:value}:row))}
  async function save(){
    if(!title.trim())return setFeedback('Geef de kaart een naam.')
    if(!rows.length||rows.some(row=>!row.label.trim()))return setFeedback('Voeg minimaal één geldig meetpunt toe.')
    setBusy(true);setFeedback('')
    try{
      let cardId=card?.id
      if(cardId){const {error}=await supabase.from('player_cards').update({title:title.trim(),icon,updated_at:new Date().toISOString()}).eq('id',cardId);if(error)throw error}
      else{const {data,error}=await supabase.from('player_cards').insert({player_id:person.id,team_id:team?.id||null,title:title.trim(),icon,sort_order:99,created_by:viewerProfile.id}).select().single();if(error)throw error;cardId=data.id}
      const keptIds=rows.map(row=>row.id).filter(Boolean)
      const removeIds=metrics.filter(metric=>!keptIds.includes(metric.id)).map(metric=>metric.id)
      if(removeIds.length){const {error}=await supabase.from('player_card_metrics').delete().in('id',removeIds);if(error)throw error}
      for(let i=0;i<rows.length;i++){
        const row=rows[i],payload={card_id:cardId,label:row.label.trim(),unit:row.unit.trim(),goal_direction:row.goal_direction,metric_key:row.metric_key||metricKeyFromLabel(row.label,row.id||i),data_source:'measurement',sort_order:i}
        const result=row.id?await supabase.from('player_card_metrics').update(payload).eq('id',row.id):await supabase.from('player_card_metrics').insert(payload)
        if(result.error)throw result.error
      }
      await onSaved()
    }catch(error){setFeedback(error.message||'Kaart opslaan mislukt.');setBusy(false)}
  }
  async function removeCard(){
    if(!card?.id||!window.confirm(`Kaart “${card.title}” met alle metingen verwijderen?`))return
    setBusy(true);const {error}=await supabase.from('player_cards').delete().eq('id',card.id);if(error){setFeedback(error.message);setBusy(false)}else await onSaved()
  }
  return <SettingsModal title="Kaart instellen" onClose={onClose}><div className="form-stack player-card-editor">
    {!card&&<><p className="settings-modal-intro">Kies een template of stel zelf een kaart samen voor {person?.first_name||'deze speelster'}.</p><div className="player-card-template-grid">{playerCardTemplates.map(template=><button type="button" key={template.key} onClick={()=>chooseTemplate(template)}><Icon name={template.icon}/><span><strong>{template.title}</strong><small>{template.metrics.length} meetpunten</small></span></button>)}</div></>}
    <label>Naam kaart<input value={title} onChange={e=>setTitle(e.target.value)} placeholder="Bijv. Catching"/></label>
    <div className="player-card-editor-head"><strong>Meetpunten</strong><button type="button" className="text-button" onClick={()=>setRows([...rows,{label:'',unit:'',goal_direction:'higher',metric_key:''}])}>+ Meetpunt</button></div>
    <div className="player-card-editor-rows">{rows.map((row,index)=><article key={row.id||index}><label>Naam<input value={row.label} onChange={e=>changeRow(index,'label',e.target.value)} placeholder="Bijv. Poptijd"/></label><label>Eenheid<input value={row.unit} onChange={e=>changeRow(index,'unit',e.target.value)} placeholder="sec"/></label><label>Beste is<select value={row.goal_direction} onChange={e=>changeRow(index,'goal_direction',e.target.value)}><option value="lower">Lager</option><option value="higher">Hoger</option></select></label><button type="button" className="sheet-icon-button" onClick={()=>setRows(rows.filter((_,i)=>i!==index))} aria-label="Meetpunt verwijderen"><Icon name="close"/></button></article>)}</div>
    {feedback&&<div className="notice error">{feedback}</div>}
    <button className="primary" disabled={busy} onClick={save}>{busy?'Opslaan…':'Kaart opslaan'}</button>
    {card&&<button className="danger-solid destructive-block-button" disabled={busy} onClick={removeCard}><Icon name="trash"/> Kaart en metingen verwijderen</button>}
  </div></SettingsModal>
}

export function PlayerMeasurementModal({metric,person,team,viewerProfile,canManage,history=[],onClose,onSaved}){
  const [value,setValue]=useState(''),[date,setDate]=useState(new Date().toISOString().slice(0,10)),[note,setNote]=useState(''),[busy,setBusy]=useState(false),[feedback,setFeedback]=useState('')
  const sorted=[...history].sort((a,b)=>new Date(b.measured_at)-new Date(a.measured_at))
  async function save(){
    const number=Number(String(value).replace(',','.'));if(!Number.isFinite(number))return setFeedback('Vul een geldige meetwaarde in.')
    setBusy(true);setFeedback('');const {error}=await supabase.from('player_measurements').insert({card_metric_id:metric.id,profile_id:person.id,team_id:team?.id||null,metric_type:metric.metric_key||metricKeyFromLabel(metric.label,metric.id),value:number,unit:metric.unit||'',measured_at:`${date}T12:00:00`,note:note.trim()||null,created_by:viewerProfile.id})
    if(error){setFeedback(error.message);setBusy(false)}else{setValue('');setNote('');setFeedback('Meting opgeslagen ✓');setBusy(false);await onSaved()}
  }
  async function remove(row){
    if(!window.confirm('Deze meting verwijderen?'))return
    setBusy(true);const {error}=await supabase.from('player_measurements').delete().eq('id',row.id);if(error)setFeedback(error.message);else await onSaved();setBusy(false)
  }
  return <SettingsModal title={metric.label} onClose={onClose}><div className="form-stack player-measurement-modal">
    <div className="measurement-person"><ProfileAvatar person={person} size="small"/><span><strong>{personName(person)}</strong><small>{team?.name||'Mijn OG'}</small></span></div>
    {canManage&&<section className="measurement-entry"><div className="form-two equal-fields"><label>Waarde ({metric.unit||'getal'})<input inputMode="decimal" value={value} onChange={e=>setValue(e.target.value)} placeholder={metric.unit==='sec'?'1,91':'92'}/></label><label>Datum<input type="date" value={date} onChange={e=>setDate(e.target.value)}/></label></div><label>Opmerking (optioneel)<textarea rows="2" value={note} onChange={e=>setNote(e.target.value)} placeholder="Bijv. vanaf normale vanghouding"/></label><button className="primary" disabled={busy} onClick={save}>{busy?'Opslaan…':'Meting opslaan'}</button></section>}
    {feedback&&<div className="push-feedback">{feedback}</div>}
    <div className="measurement-history"><div className="player-card-editor-head"><strong>Meetgeschiedenis</strong><span>{sorted.length}</span></div>{sorted.length?sorted.map(row=><article key={row.id}><span><strong>{formatCardValue(row.value,metric.unit)}</strong><small>{formatLongDate(row.measured_at)}{row.note?` · ${row.note}`:''}</small></span>{canManage&&<button className="sheet-icon-button" onClick={()=>remove(row)} aria-label="Meting verwijderen"><Icon name="trash"/></button>}</article>):<p className="muted">Nog geen metingen ingevoerd.</p>}</div>
  </div></SettingsModal>
}
