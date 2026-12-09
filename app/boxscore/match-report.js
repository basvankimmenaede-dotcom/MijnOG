'use client'

import {useState} from 'react'
import {battingTotals} from '../../lib/boxscore-import.mjs'
import {summarizeStealFrequency} from '../../lib/boxscore-steal-frequency.mjs'
import {situationSplits,countSplits,recentForm,latestGameDate,pitchOutcome,pitchOutcomeColors,firstPitchStats} from '../../lib/boxscore-match-report.mjs'

const fmt=v=>v==null?'—':v.toFixed(3).replace(/^0/,'')
const pct=(a,b)=>b?(a/b*100).toFixed(1)+'%':'—'
const dateLabel=d=>d?d.slice(8,10)+'-'+d.slice(5,7)+'-'+d.slice(0,4):'—'
function Table({headers,rows}){return <div className="bs-table-wrap"><table className="bs-table"><thead><tr>{headers.map((h,i)=><th key={i} scope="col">{h}</th>)}</tr></thead><tbody>{rows.map((r,i)=><tr key={i}>{r.map((v,j)=><td key={j}>{v}</td>)}</tr>)}</tbody></table></div>}
function Metric({label,value,detail}){return <div className="bs-season"><span>{label}</span><strong>{value}</strong>{detail&&<small>{detail}</small>}</div>}
function PitchOutcomes({pitches}){
  const categories=Object.entries(pitchOutcomeColors).map(([label,color])=>({label,color,n:pitches.filter(p=>pitchOutcome(p)===label).length}))
  return <div className="bs-report-block"><h3>Pitchuitkomsten · {pitches.length}</h3>
    <div className="bs-report-bars">{categories.map(({label,color,n})=><div key={label} className="bs-report-bar"><span>{label}</span><div className="bs-report-track"><div style={{width:(pitches.length?100*n/pitches.length:0)+'%',background:color}}/></div><strong>{n} · {pct(n,pitches.length)}</strong></div>)}</div>
    <small className="bs-report-source-note">AVG per kwart strikezone: geen locatiegegevens.</small></div>
}
function FirstPitch({events}){
  const s=firstPitchStats(events)
  const detail=n=>n+' / '+s.known+' pitches'
  return <div className="bs-report-block"><div className="bs-section-header"><h3>First pitch · 0-0</h3><small className="bs-report-source-note">Onafhankelijk van countfilter</small></div>
    <div className="bs-coverage"><Metric label="Eerste pitches" value={s.total}/><Metric label="Swing%" value={pct(s.swings,s.known)} detail={detail(s.swings)}/><Metric label="Contact%" value={pct(s.contact,s.known)} detail={detail(s.contact)}/><Metric label="In play%" value={pct(s.inPlay,s.known)} detail={detail(s.inPlay)}/></div>
    {s.unknown>0&&<small className="bs-report-source-note">{s.unknown} onbekende pitchuitkomsten buiten de percentages</small>}
  </div>
}
function StealPattern({attempts,official,loaded}){
  const total=official.sb+official.cs
  if(!total)return <div className="bs-report-block"><h3>Stealpatroon</h3><p>Geen officiële stealpogingen in deze selectie.</p></div>
  if(!loaded)return <div className="bs-report-block"><h3>Stealpatroon</h3><p>Laad of vernieuw de wedstrijdacties voor de timing van de stealpogingen.</p></div>
  const byPitch=attempts.filter(a=>Number.isSafeInteger(a.pitchNumber)&&a.pitchNumber>0)
  const byCount=attempts.filter(a=>a.count!=null)
  const byOutcome=attempts.filter(a=>a.pitchOutcome!=null)
  const first=byPitch.filter(a=>a.pitchNumber===1).length
  const zero=byCount.filter(a=>a.count==='0-0').length
  const tally=(list,key,order)=>{
    const groups=new Map()
    for(const a of list){const k=a[key];const group=groups.get(k)||{label:k,sb:0,cs:0,n:0};if(a.result==='SB')group.sb++;else if(a.result==='CS')group.cs++;group.n++;groups.set(k,group)}
    return [...groups.values()].sort(order||((a,b)=>b.n-a.n||String(a.label).localeCompare(String(b.label),'nl')))
  }
  const pitchGroups=tally(byPitch,'pitchNumber',(a,b)=>a.label-b.label)
  const countGroups=tally(byCount,'count')
  const outcomeGroups=tally(byOutcome,'pitchOutcome')
  const tableRows=(groups,denom,formatter=x=>x)=>groups.map(r=>[formatter(r.label),r.sb,r.cs,r.n,pct(r.n,denom),pct(r.sb,r.n)])
  const head=['','SB','CS','Pogingen','Aandeel','SB%']
  const bases={ '1st':'1B','2nd':'2B','3rd':'3B',home:'Thuis' }
  const maxPitch=Math.max(1,...pitchGroups.map(r=>r.n))
  return <div className="bs-report-block">
    <div className="bs-section-header"><div><h3>Stealpatroon · op welke pitch?</h3><p>Timing binnen de slagbeurt van de slagvrouw aan slag, niet vanaf het bereiken van een honk.</p></div><small className="bs-report-source-note">{attempts.length} / {total} pogingen herleid</small></div>
    <div className="bs-coverage"><Metric label="1e pitch" value={pct(first,byPitch.length)} detail={first+' / '+byPitch.length+' met pitchnummer'}/><Metric label="Bij 0-0" value={pct(zero,byCount.length)} detail={zero+' / '+byCount.length+' bekende counts'}/><Metric label="Vaakste count" value={countGroups[0]?.label||'—'} detail={countGroups[0]?countGroups[0].n+' pogingen':''}/><Metric label="Timing bekend" value={pct(byPitch.length,total)} detail={byPitch.length+' / '+total+' officieel'}/></div>
    {byPitch.length>0&&<div className="bs-report-bars" aria-label="Verdeling van stealpogingen per pitchnummer">{pitchGroups.map(g=><div className="bs-report-bar" key={g.label}><span>Pitch {g.label}</span><div className="bs-report-track"><div style={{width:(100*g.n/maxPitch)+'%',background:'var(--og-orange,#f36f21)'}}/></div><strong>{g.n} · {pct(g.n,byPitch.length)}</strong></div>)}</div>}
    <div className="bs-report-grid">
      <div><h4>Per pitchnummer</h4>{pitchGroups.length?<Table headers={['Pitch',...head.slice(1)]} rows={tableRows(pitchGroups,byPitch.length,n=>n)}/>:<p>Geen betrouwbaar pitchnummer.</p>}</div>
      <div><h4>Per count vóór pitch</h4>{countGroups.length?<Table headers={['Count',...head.slice(1)]} rows={tableRows(countGroups,byCount.length)}/>:<p>Geen betrouwbare count.</p>}</div>
    </div>
    <h4>Pitchuitkomst tijdens de steal</h4>
    {outcomeGroups.length?<Table headers={['Uitkomst',...head.slice(1)]} rows={tableRows(outcomeGroups,byOutcome.length)}/>:<p>Geen bekende pitchuitkomst.</p>}
    <small className="bs-report-source-note">Aandelen zijn percentages van bekende stealpogingen, niet de kans dat ze steelt wanneer ze op een honk staat. {total-attempts.length>0?(total-attempts.length)+' officiële pogingen konden niet individueel worden herleid. ':''}{total-byPitch.length>0?(total-byPitch.length)+' pogingen zonder betrouwbaar pitchnummer. ':''}{total-byCount.length>0?(total-byCount.length)+' pogingen zonder betrouwbare count. ':''}{byPitch.length<10?'Kleine steekproef; voorzichtig interpreteren. ':''}Fysieke pitchlocatie en pitchtype zijn niet betrouwbaar beschikbaar.</small>
    {attempts.length>0&&<details><summary>Alle herleide stealpogingen ({attempts.length})</summary><Table headers={['Datum','Tegenstander','Pitcher','Inning','Pitch','Count','Uitkomst','SB/CS','Honk (registratie)']} rows={[...attempts].sort((a,b)=>String(b.game_date).localeCompare(String(a.game_date))||Number(a.event_id)-Number(b.event_id)).map(a=>[dateLabel(String(a.game_date||'').slice(0,10)),a.pitcher_team||'—',a.pitcher_name||'—',a.inning??'—',a.pitchNumber??'—',a.count??'—',a.pitchOutcome??'—',a.result,(bases[a.base]||a.base)+' · '+a.action])}/></details>}
  </div>
}
export default function MatchReport({rows,events,firstPitchEvents=events,stealAttempts=[],stealFrequencyGames=[],stealLoaded=false,loaded,complete,matchupLabel}){
  const [endOverride,setEndOverride]=useState('')
  const total=battingTotals(rows),latest=latestGameDate(rows),end=endOverride||latest
  const frequency=summarizeStealFrequency(stealFrequencyGames,rows.length)
  const form=recentForm(rows,end)
  const pitches=events.filter(p=>Number(p.pitch_pitches)>0)
  const splits=situationSplits(events)
  const countRows=countSplits(events).filter(r=>r.pa>0||r.ab>0)
  const situationRows=splits.rows.map(r=>[r.label,r.pa,r.ab,r.h,fmt(r.avg),fmt(r.obp),fmt(r.slg),r.hr,r.rbi,pct(r.so,r.pa)])
  return <div className="bs-match-report">
    <h3>Loopspel · seizoen/fase</h3>
    <div className="bs-coverage"><Metric label="Stealpogingen" value={total.sb+total.cs}/><Metric label="SB" value={total.sb}/><Metric label="CS" value={total.cs}/><Metric label="SB%" value={pct(total.sb,total.sb+total.cs)}/><Metric label="Stealfrequentie" value={pct(frequency.attempts,frequency.opportunities)} detail={frequency.attempts+' / '+frequency.opportunities+' vrije stealmogelijkheden'}/></div>
    <div className="bs-report-block"><h3>Stealfrequentie per pitch</h3><Table headers={['Pitch','Mogelijkheden','Pogingen','Frequentie']} rows={frequency.buckets.map(g=>['Pitch '+g.label,g.opportunities,g.attempts,pct(g.attempts,g.opportunities)])}/><small className="bs-report-source-note">{frequency.validGames} / {frequency.expectedGames} wedstrijden herleid. Alleen pitches met vrij volgend honk (incl. thuis); {frequency.excludedAttempts} pogingen buiten deze definitie, {frequency.unknownPitch} mogelijkheden zonder betrouwbaar pitchnummer. Frequentie is niet hetzelfde als aandeel van alle pogingen.</small></div>
    <StealPattern attempts={stealAttempts} official={total} loaded={stealLoaded}/>
    <div className="bs-report-block">
      <div className="bs-section-header"><div><h3>Vorm · afgelopen 21 dagen</h3></div></div>
      <div className="bs-fields"><label>Peildatum<input className="bs-input" type="date" value={end} onChange={e=>setEndOverride(e.target.value)}/></label><div className="bs-actions"><button className="secondary bs-button" onClick={()=>setEndOverride('')}>Laatste wedstrijd</button><button className="secondary bs-button" onClick={()=>{const d=new Date();setEndOverride(d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0'))}}>Vandaag</button></div></div>
      {form?<><div className="bs-coverage"><Metric label="AVG · 21 dagen" value={fmt(form.recent.stats.avg)} detail={form.recent.stats.h+' H / '+form.recent.stats.ab+' AB'}/><Metric label="OBP" value={fmt(form.recent.stats.obp)}/><Metric label="SLG" value={fmt(form.recent.stats.slg)}/><Metric label="Wedstrijden" value={form.recent.games} detail={form.recent.stats.pa+' PA'}/></div>
        <p>{dateLabel(form.recent.from)} t/m {dateLabel(form.recent.to)}. {form.recent.games===0?'Geen opgeslagen wedstrijden in deze periode.':form.recent.stats.pa<20?'Kleine steekproef; voorzichtig interpreteren.':''}</p>
        <Table headers={['Periode','Van','T/m','G','PA','AB','H','AVG','OBP','SLG','HR','K%','BB%','SB','CS']} rows={[form.previous,...form.weeks,form.recent].map(r=>[r.label,dateLabel(r.from),dateLabel(r.to),r.games,r.stats.pa,r.stats.ab,r.stats.h,fmt(r.stats.avg),fmt(r.stats.obp),fmt(r.stats.slg),r.stats.hr,pct(r.stats.so,r.stats.pa),pct(r.stats.bb,r.stats.pa),r.stats.sb,r.stats.cs])}/>
      </>:<p>Geen bruikbare wedstrijddatum in deze selectie.</p>}
    </div>
    <div className="bs-section-header"><div><h3>Situational hitting</h3><small className="bs-report-source-note">{matchupLabel}</small></div></div>
    {!loaded?<div className="bs-empty"><p>Laad de wedstrijdacties om de splits te zien.</p></div>:<>
      {!complete&&<p className="notice error">De play-by-play is mogelijk onvolledig. De cijfers hieronder zijn alleen over geladen acties.</p>}
      <FirstPitch events={firstPitchEvents}/>
      <PitchOutcomes pitches={pitches}/>
      <div className="bs-report-block"><h3>Lopers op de honken</h3>{splits.unknown>0&&<small className="bs-report-source-note">{splits.unknown} acties zonder bekende honkbezetting</small>}
        <Table headers={['Situatie','PA','AB','H','AVG','OBP','SLG','HR','RBI','K%']} rows={situationRows}/>
      </div>
      <div className="bs-report-block"><h3>AVG per beslissende count</h3>
        {countRows.length?<Table headers={['Count','PA','AB','H','AVG','OBP','SLG','HR','K%']} rows={countRows.map(r=>[r.label,r.pa,r.ab,r.h,fmt(r.avg),fmt(r.obp),fmt(r.slg),r.hr,pct(r.so,r.pa)])}/>:<p>Geen geldige count bij de geselecteerde slagbeurten.</p>}
      </div>
    </>}
  </div>
}
