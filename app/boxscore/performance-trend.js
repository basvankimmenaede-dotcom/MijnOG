'use client'

import { useState } from 'react'
import { battingTotals } from '../../lib/boxscore-import.mjs'
import { battingGames, sortGames, dated, dateLabel, period, trendPoints, gameOpponent } from '../../lib/boxscore-performance-trend.mjs'

const metrics=[
  {key:'avg',label:'AVG',name:'Slaggemiddelde',color:'#d95712'},
  {key:'obp',label:'OBP',name:'On-base percentage',color:'#278557'},
  {key:'slg',label:'SLG',name:'Slugging',color:'#454b56'},
  {key:'kRate',label:'K%',name:'Strikeoutpercentage',color:'#b34d4d',percent:true},
  {key:'bbRate',label:'BB%',name:'Walkpercentage',color:'#278557',percent:true}
]
const format=(value,metric)=>value==null?'—':metric.percent?(value*100).toFixed(1)+'%':value.toFixed(3).replace(/^0/,'')
const delta=(before,after,metric)=>{
  if(before==null||after==null)return '—'
  const diff=after-before,absolute=Math.abs(diff)
  const text=metric.percent?(absolute*100).toFixed(1)+' pp':absolute.toFixed(3).replace(/^0/,'')
  if(Math.round(absolute*(metric.percent?1000:1000))===0)return metric.percent?'0,0 pp':'.000'
  return (diff>0?'+':'−')+text
}

function Table({headers,rows}) {
  return <div className="bs-table-wrap"><table className="bs-table"><thead><tr>{headers.map((h,i)=><th key={i} scope="col">{h}</th>)}</tr></thead><tbody>{rows.map((r,i)=><tr key={i}>{r.map((v,j)=><td key={j}>{v}</td>)}</tr>)}</tbody></table></div>
}

function FormChart({points,metric,mode}) {
  const [hoverDate,setHoverDate]=useState(null)
  const [pinnedDate,setPinnedDate]=useState(null)
  const values=points.map(p=>p.stats[metric.key]).filter(v=>v!=null&&Number.isFinite(v))
  if(!values.length)return <div className="bs-empty"><h3>Nog geen vormcurve</h3><p>Geen berekenbare waarde voor deze periode. Kies een kleiner venster of importeer meer wedstrijden.</p></div>
  const cumulative=mode==='season'
  const max=Math.max(.2,Math.ceil(Math.max(...values)/.1)*.1)
  const times=points.map(p=>Date.parse(p.date+'T00:00:00Z'))
  const span=times.at(-1)-times[0]
  const x=i=>span?50+(times[i]-times[0])/span*485:292.5
  const y=v=>158-v/max*132
  const labelIndices=new Set([0,points.length-1])
  let lastLabel=x(0)
  for(let i=1;i<points.length-1;i++)if(x(i)-lastLabel>=88&&x(points.length-1)-x(i)>=65){labelIndices.add(i);lastLabel=x(i)}
  const lastIndex=points.findLastIndex(p=>p.stats[metric.key]!=null)
  const activeIndex=points.findIndex(p=>p.date===(hoverDate||pinnedDate))
  const active=points[activeIndex]
  const toggle=date=>setPinnedDate(old=>old===date?null:date)
  return <div className="bs-chart-card">
    <strong>{metric.label} · {cumulative?'cumulatief vanaf de seizoensstart':'voortschrijdend over '+mode+' wedstrijden'}</strong>
    <div className="bs-trend-plot">
      <svg viewBox="0 0 610 198" role="group" aria-label={metric.name+' per wedstrijddag. Kies een datum om de tegenstanders te bekijken.'} style={{display:'block',width:'100%'}} onPointerLeave={()=>setHoverDate(null)}>
        {[0,.25,.5,.75,1].map(f=><g key={f}><line x1="50" x2="535" y1={y(max*f)} y2={y(max*f)} stroke="#e8e4df"/><text x="43" y={y(max*f)+4} fontSize="11" textAnchor="end" fill="#6b6762">{metric.percent?Math.round(max*f*100)+'%':(max*f).toFixed(2)}</text></g>)}
        {points.map((p,i)=>{const v=p.stats[metric.key],prev=points[i-1]?.stats[metric.key];return <g key={p.date}>
          {labelIndices.has(i)&&<text x={x(i)} y="181" fontSize="11" textAnchor="middle" fill="#6b6762">{dateLabel(p.last)}</text>}
          {i>0&&prev!=null&&v!=null&&<line x1={x(i-1)} y1={y(prev)} x2={x(i)} y2={y(v)} stroke={metric.color} strokeWidth="2.6" strokeLinecap="round"/>}
          {v!=null&&<circle cx={x(i)} cy={y(v)} r={i===lastIndex?4.8:3.3} fill={metric.color}/>}
          {i===lastIndex&&v!=null&&<text x={x(i)+9} y={y(v)+4} fontSize="12" fontWeight="700" fill={metric.color}>{format(v,metric)}</text>}
        </g>})}
        {active&&<g pointerEvents="none"><line x1={x(activeIndex)} x2={x(activeIndex)} y1="15" y2="167" stroke={metric.color} strokeWidth="1.3" strokeDasharray="4 3"/>{active.stats[metric.key]!=null&&<circle cx={x(activeIndex)} cy={y(active.stats[metric.key])} r="6.5" stroke="white" strokeWidth="2" fill={metric.color}/>}</g>}
        {points.map((p,i)=>{
          const left=i===0?36:(x(i-1)+x(i))/2
          const right=i===points.length-1?550:(x(i)+x(i+1))/2
          return <rect key={p.date} className="bs-trend-hit" x={left} y="10" width={right-left} height="180" fill="transparent" tabIndex={0} role="button" aria-pressed={pinnedDate===p.date} aria-label={p.date+' · '+format(p.stats[metric.key],metric)+' · '+p.dayGames.map(gameOpponent).join(', ')} onPointerEnter={e=>{if(e.pointerType!=='touch')setHoverDate(p.date)}} onFocus={()=>setHoverDate(p.date)} onBlur={()=>setHoverDate(null)} onClick={()=>toggle(p.date)} onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();toggle(p.date)}else if(e.key==='Escape'){setHoverDate(null);setPinnedDate(null)}}}><title>{p.date+' · '+format(p.stats[metric.key],metric)+' · '+p.dayGames.map(gameOpponent).join(', ')}</title></rect>
        })}
      </svg>
      {active&&<div className="bs-trend-tooltip" style={{left:(x(activeIndex)/610*100)+'%',transform:x(activeIndex)>305?'translateX(-100%)':undefined}} role="status">
        <strong>{active.date.split('-').reverse().join('-')} · {active.dayGames.length} {active.dayGames.length===1?'wedstrijd':'wedstrijden'}</strong>
        <div className="bs-trend-tooltip-total"><span>{cumulative?'Seizoen t/m datum':'Laatste '+mode+' wedstrijden'}</span><b>{metric.label} {format(active.stats[metric.key],metric)}</b><small>{active.games} wedstrijden · {active.stats.h} H / {active.stats.ab} AB · {active.stats.pa} PA</small></div>
        {active.dayGames.map((row,i)=><div className="bs-trend-game" key={row.game?.game_id??i}><b>vs. {gameOpponent(row)}</b><small>{row.stats?.h??0} H / {row.stats?.ab??0} AB · {row.stats?.pa??0} PA · {metric.label} {format(battingTotals([row])[metric.key],metric)}</small></div>)}
        {active.dayGames.length>1&&<small>Dag totaal: {active.dayStats.h} H / {active.dayStats.ab} AB · {metric.label} {format(active.dayStats[metric.key],metric)}</small>}
      </div>}
    </div>
    <small>Hover of tik op een datum voor de tegenstander(s) en de cijfers per wedstrijd. {cumulative?'Elk punt bevat alle wedstrijden met PA vanaf de start van het geselecteerde seizoen en de gekozen fase.':'Elk punt bevat de laatste '+mode+' wedstrijden met PA t/m die datum.'} Doubleheaders worden samengevoegd op datum. De gemiddelden zijn gebaseerd op opgetelde statistieken, niet op het gemiddelde van wedstrijdpercentages.</small>
  </div>
}

export default function PerformanceTrend({trend,year}) {
  const [mode,setMode]=useState('season')
  const windowSize=mode==='season'?5:Number(mode)
  const [metricKey,setMetricKey]=useState('avg')
  const metric=metrics.find(m=>m.key===metricKey)||metrics[0]
  const available=trend.filter(t=>battingGames(t.rows).length>0)
  const active=year==='all'?available[available.length-1]:trend.find(t=>t.year===year)
  const eligible=battingGames(active?.rows||[])
  const games=sortGames(eligible.filter(dated))
  const points=trendPoints(games,mode)
  const recent=games.slice(-windowSize)
  const previous=games.length>=windowSize*2?games.slice(-windowSize*2,-windowSize):[]
  const last=battingTotals(recent),prior=battingTotals(previous)
  const canCompare=previous.length===windowSize&&recent.length===windowSize
  const comparisonRows=available.map(t=>({...t,batting:battingGames(t.rows).length}))
  const earlier=comparisonRows.at(-2),later=comparisonRows.at(-1)

  return <>
    <div className="bs-section-header"><div><p className="eyebrow orange">Ontwikkeling</p><h3>Vorm binnen het seizoen{active?' · '+active.year.slice(2):''}</h3><p>Volg de cumulatieve prestaties door het seizoen of bekijk de recente vorm.</p></div></div>
    {!games.length?<div className="bs-empty"><h3>Geen vormdata</h3><p>Er zijn geen gedateerde wedstrijden met slagbeurten in deze selectie.</p></div>:<>
      <div className="bs-fields">
        <label>Periode<select className="bs-select" value={mode} onChange={e=>setMode(e.target.value)}><option value="season">Hele seizoen</option>{[3,5,10].map(n=><option key={n} value={String(n)}>{n} wedstrijden</option>)}</select></label>
        <label>Statistiek<select className="bs-select" value={metricKey} onChange={e=>setMetricKey(e.target.value)}>{metrics.map(m=><option key={m.key} value={m.key}>{m.label} · {m.name}</option>)}</select></label>
      </div>
      {year==='all'&&<p>Vormanalyse toont het meest recente seizoen met slagdata. Kies bovenaan een ander seizoen om diens vorm te bekijken.</p>}
      <FormChart key={(active?.year||'')+'|'+mode+'|'+metricKey} points={points} metric={metric} mode={mode}/>
      <h4>{mode==='season'?'Recente vorm · laatste 5 wedstrijden':'Recente vorm'}</h4>
      <div className="bs-fields">
        <div className="bs-season"><span>Laatste {recent.length} wedstrijden</span><strong>{format(last[metric.key],metric)}</strong><small>{period(recent)} · {last.pa} PA / {last.ab} AB</small></div>
        <div className="bs-season"><span>Vorige {windowSize} wedstrijden</span><strong>{canCompare?format(prior[metric.key],metric):'—'}</strong><small>{canCompare?period(previous)+' · '+prior.pa+' PA / '+prior.ab+' AB':'Nog onvoldoende wedstrijden'}</small></div>
        <div className="bs-season"><span>Verschil {metric.label}</span><strong>{canCompare?delta(prior[metric.key],last[metric.key],metric):'—'}</strong><small>{canCompare?'Twee niet-overlappende periodes':'Minimaal '+windowSize*2+' wedstrijden nodig'}</small></div>
      </div>
      <Table headers={['Statistiek','Vorige '+windowSize,'Laatste '+recent.length,'Verschil']} rows={metrics.map(m=>[m.label,canCompare?format(prior[m.key],m):'—',format(last[m.key],m),canCompare?delta(prior[m.key],last[m.key],m):'—'])}/>
      {(!canCompare||last.pa<20||(canCompare&&prior.pa<20))&&<p className="notice">Kleine steekproef: {canCompare?'een of beide periodes bevatten minder dan 20 PA.':'er is nog geen volledige vergelijkingsperiode.'} Beschouw deze cijfers als indicatie, niet als bewijs van vooruitgang of achteruitgang.</p>}
      {eligible.length!==games.length&&<p>{eligible.length-games.length} wedstrijd(en) zonder bruikbare datum zijn buiten de vormanalyse gehouden.</p>}
      <p>Alleen geïmporteerde wedstrijden met minstens één PA, binnen de gekozen fase. Ontbrekende wedstrijden kunnen de vormcurve vertekenen.</p>
    </>}
    <div className="bs-section-header"><div><p className="eyebrow orange">Jaarvergelijking</p><h3>Ontwikkeling over seizoenen</h3><p>Vergelijk jaartotalen binnen de gekozen competitiefase.</p></div></div>
    {comparisonRows.length<2?<div className="bs-empty"><h3>{comparisonRows.length===1?'Alleen '+comparisonRows[0].year.slice(2)+' beschikbaar':'Geen seizoensdata'}</h3><p>Een jaar-op-jaartrend verschijnt zodra minimaal twee seizoenen met slagdata zijn geïmporteerd.</p></div>:<>
      <div className="bs-coverage">{metrics.map(m=><div key={m.key} className="bs-season"><span>{m.label} · {earlier.year.slice(2)} → {later.year.slice(2)}</span><strong>{delta(earlier.stats[m.key],later.stats[m.key],m)}</strong><small>{format(earlier.stats[m.key],m)} → {format(later.stats[m.key],m)}</small></div>)}</div>
      <p>Vergelijking tussen de laatste twee beschikbare seizoenen: {earlier.stats.pa} versus {later.stats.pa} PA. Verschillen in tegenstand, fase en datadekking kunnen het beeld beïnvloeden.</p>
    </>}
    {comparisonRows.length>0&&<Table headers={['Seizoen','Wedstrijden met PA','PA','AB','H','BB','SO','HR','SB','AVG','OBP','SLG','K%','BB%']} rows={[...comparisonRows].sort((a,b)=>b.year.localeCompare(a.year)).map(t=>[t.year.slice(2),t.batting,t.stats.pa,t.stats.ab,t.stats.h,t.stats.bb,t.stats.so,t.stats.hr,t.stats.sb,...metrics.map(m=>format(t.stats[m.key],m))])}/>}
    <p>Een seizoen zonder slagdata wordt niet als nulprestatie weergegeven. Gebruik de fasefilter om vergelijkbare wedstrijden te selecteren; verschillende competitieniveaus zijn niet automatisch gelijkwaardig.</p>
  </>
}
