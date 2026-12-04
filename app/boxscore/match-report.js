'use client'

import {useState} from 'react'
import {battingTotals} from '../../lib/boxscore-import.mjs'
import {situationSplits,countSplits,recentForm,latestGameDate,pitchOutcome,pitchOutcomeColors} from '../../lib/boxscore-match-report.mjs'

const fmt=v=>v==null?'—':v.toFixed(3).replace(/^0/,'')
const pct=(a,b)=>b?(a/b*100).toFixed(1)+'%':'—'
const dateLabel=d=>d?d.slice(8,10)+'-'+d.slice(5,7)+'-'+d.slice(0,4):'—'
function Table({headers,rows}){return <div className="bs-table-wrap"><table className="bs-table"><thead><tr>{headers.map((h,i)=><th key={i} scope="col">{h}</th>)}</tr></thead><tbody>{rows.map((r,i)=><tr key={i}>{r.map((v,j)=><td key={j}>{v}</td>)}</tr>)}</tbody></table></div>}
function Metric({label,value,detail}){return <div className="bs-season"><span>{label}</span><strong>{value}</strong>{detail&&<small>{detail}</small>}</div>}
function PitchOutcomes({pitches}){
  const categories=Object.entries(pitchOutcomeColors).map(([label,color])=>({label,color,n:pitches.filter(p=>pitchOutcome(p)===label).length}))
  return <div className="bs-report-block"><h3>Pitchuitkomsten</h3><p>{pitches.length} geregistreerde pitches in de gedeelde kaartselectie.</p>
    <div className="bs-report-bars">{categories.map(({label,color,n})=><div key={label} className="bs-report-bar"><span>{label}</span><div className="bs-report-track"><div style={{width:(pitches.length?100*n/pitches.length:0)+'%',background:color}}/></div><strong>{n} · {pct(n,pitches.length)}</strong></div>)}</div>
    <p>Called strikes, swings en fouls zijn herleid uit de originele play-by-play. De verdeling is betrouwbaar als uitkomst, niet als fysieke pitchlocatie.</p></div>
}
function ZoneCard(){
  return <div className="bs-report-block"><h3>AVG per kwart strikezone</h3><div className="bs-zone-preview" aria-label="Vier strikezonekwadranten zonder betrouwbare locatiegegevens">{['Hoog links','Hoog rechts','Laag links','Laag rechts'].map(label=><div key={label}><span>{label}</span><strong>—</strong><small>Geen locatie</small></div>)}</div><p>De bron gebruikt scorecodes in plaats van onafhankelijke werplocaties. Daarom is een echte AVG per kwart niet berekenbaar. Bekijk hieronder AVG per beslissende count als alternatief.</p></div>
}
export default function MatchReport({rows,events,loaded,complete,matchupLabel}){
  const [endOverride,setEndOverride]=useState('')
  const total=battingTotals(rows),latest=latestGameDate(rows),end=endOverride||latest
  const form=recentForm(rows,end)
  const pitches=events.filter(p=>Number(p.pitch_pitches)>0)
  const splits=situationSplits(events)
  const countRows=countSplits(events).filter(r=>r.pa>0||r.ab>0)
  const situationRows=splits.rows.map(r=>[r.label,r.pa,r.ab,r.h,fmt(r.avg),fmt(r.obp),fmt(r.slg),r.hr,r.rbi,pct(r.so,r.pa)])
  return <div className="bs-match-report">
    <div className="bs-section-header"><div><p className="eyebrow orange">Loopspel &amp; vorm</p><h3>Wedstrijdvoorbereiding</h3><p>Loopspel en vorm over de gekozen seizoen- en faseselectie. Niet beperkt tot een pitcher, count of slagresultaat.</p></div></div>
    <div className="bs-coverage"><Metric label="Stolen bases" value={total.sb}/><Metric label="Caught stealing" value={total.cs}/><Metric label="Stealpogingen" value={total.sb+total.cs}/><Metric label="SB%" value={pct(total.sb,total.sb+total.cs)}/></div>
    <div className="bs-report-block">
      <div className="bs-section-header"><div><h3>Vorm afgelopen 3 weken</h3><p>21 kalenderdagen inclusief de peildatum. Standaard eindigt de periode op de laatst opgeslagen wedstrijd in deze selectie, ook buiten het seizoen.</p></div></div>
      <div className="bs-fields"><label>Peildatum<input className="bs-input" type="date" value={end} onChange={e=>setEndOverride(e.target.value)}/></label><div className="bs-actions"><button className="secondary bs-button" onClick={()=>setEndOverride('')}>Laatste wedstrijd</button><button className="secondary bs-button" onClick={()=>{const d=new Date();setEndOverride(d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0'))}}>Vandaag</button></div></div>
      {form?<><div className="bs-coverage"><Metric label="AVG · 21 dagen" value={fmt(form.recent.stats.avg)} detail={form.recent.stats.h+' H / '+form.recent.stats.ab+' AB'}/><Metric label="OBP" value={fmt(form.recent.stats.obp)}/><Metric label="SLG" value={fmt(form.recent.stats.slg)}/><Metric label="Wedstrijden" value={form.recent.games} detail={form.recent.stats.pa+' PA'}/></div>
        <p>{dateLabel(form.recent.from)} t/m {dateLabel(form.recent.to)}. {form.recent.games===0?'Geen opgeslagen wedstrijden in deze periode.':form.recent.stats.pa<20?'Kleine steekproef; voorzichtig interpreteren.':''}</p>
        <Table headers={['Periode','Van','T/m','G','PA','AB','H','AVG','OBP','SLG','HR','K%','BB%','SB','CS']} rows={[form.previous,...form.weeks,form.recent].map(r=>[r.label,dateLabel(r.from),dateLabel(r.to),r.games,r.stats.pa,r.stats.ab,r.stats.h,fmt(r.stats.avg),fmt(r.stats.obp),fmt(r.stats.slg),r.stats.hr,pct(r.stats.so,r.stats.pa),pct(r.stats.bb,r.stats.pa),r.stats.sb,r.stats.cs])}/>
      </>:<p>Geen bruikbare wedstrijddatum in deze selectie.</p>}
    </div>
    <div className="bs-section-header"><div><p className="eyebrow orange">Situational hitting</p><h3>Slaggedrag &amp; honkbezetting</h3><p>Gedeelde kaartfilters: {matchupLabel}. De afzonderlijke kaartuitkomstfilters tellen hier niet mee.</p></div></div>
    {!loaded?<div className="bs-empty"><p>Laad de wedstrijdacties om de splits te zien.</p></div>:<>
      {!complete&&<p className="notice error">De play-by-play is mogelijk onvolledig. De cijfers hieronder zijn alleen over geladen acties.</p>}
      <div className="bs-report-grid"><PitchOutcomes pitches={pitches}/><ZoneCard/></div>
      <div className="bs-report-block"><h3>Prestaties met lopers op de honken</h3><p>Honkbezetting direct vóór de beslissende spelactie. RISP en bases loaded zijn overlappende deelgroepen van lopers op de honken. {splits.unknown? 'Onbekende honkbezetting: '+splits.unknown+' acties, niet in de deelgroepen.':''}</p>
        <Table headers={['Situatie','PA','AB','H','AVG','OBP','SLG','HR','RBI','K%']} rows={situationRows}/>
      </div>
      <div className="bs-report-block"><h3>AVG per count</h3><p>Count vóór de beslissende pitch, niet alle PA die ooit die count bereikten. PA zonder geldige count staan niet in deze uitsplitsing.</p>
        {countRows.length?<Table headers={['Count','PA','AB','H','AVG','OBP','SLG','HR','K%']} rows={countRows.map(r=>[r.label,r.pa,r.ab,r.h,fmt(r.avg),fmt(r.obp),fmt(r.slg),r.hr,pct(r.so,r.pa)])}/>:<p>Geen geldige count bij de geselecteerde slagbeurten.</p>}
      </div>
    </>}
  </div>
}
