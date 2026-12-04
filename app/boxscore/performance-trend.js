'use client'

import { useState } from 'react'
import { battingTotals } from '../../lib/boxscore-import.mjs'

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
const gameDate=row=>String(row.game?.game_date||'').slice(0,10)
const dated=row=>/^\d{4}-\d{2}-\d{2}$/.test(gameDate(row))&&Number.isFinite(Date.parse(gameDate(row)))
const dateLabel=row=>{const d=gameDate(row);return d.slice(8,10)+'-'+d.slice(5,7)}
const period=rows=>rows.length?dateLabel(rows[0])+' t/m '+dateLabel(rows[rows.length-1]):'—'
const battingGames=rows=>rows.filter(r=>Number(r.stats?.pa)>0)
const sortGames=rows=>[...rows].sort((a,b)=>gameDate(a).localeCompare(gameDate(b))||Number(a.game?.game_id)-Number(b.game?.game_id))

function Table({headers,rows}) {
  return <div className="bs-table-wrap"><table className="bs-table"><thead><tr>{headers.map((h,i)=><th key={i} scope="col">{h}</th>)}</tr></thead><tbody>{rows.map((r,i)=><tr key={i}>{r.map((v,j)=><td key={j}>{v}</td>)}</tr>)}</tbody></table></div>
}

function FormChart({points,metric,windowSize}) {
  const values=points.map(p=>p.stats[metric.key]).filter(v=>v!=null&&Number.isFinite(v))
  if(values.length<2)return <div className="bs-empty"><h3>Nog geen vormcurve</h3><p>Minimaal twee volledige vensters met een berekenbare waarde nodig. Kies een kleiner venster of importeer meer wedstrijden.</p></div>
  const max=Math.max(.2,Math.ceil(Math.max(...values)/.1)*.1)
  const x=i=>50+i*485/Math.max(1,points.length-1)
  const y=v=>158-v/max*132
  const labelIndices=new Set([0,points.length-1])
  for(let i=1;i<4;i++)labelIndices.add(Math.round(i*(points.length-1)/4))
  const lastIndex=points.findLastIndex(p=>p.stats[metric.key]!=null)
  return <div className="bs-chart-card">
    <strong>{metric.label} · voortschrijdend over {windowSize} wedstrijden</strong>
    <svg viewBox="0 0 610 198" role="img" aria-label={metric.name+' per '+windowSize+' opeenvolgende gespeelde wedstrijden'} style={{display:'block',width:'100%',maxHeight:280}}>
      {[0,.25,.5,.75,1].map(f=><g key={f}><line x1="50" x2="535" y1={y(max*f)} y2={y(max*f)} stroke="#e8e4df"/><text x="43" y={y(max*f)+4} fontSize="11" textAnchor="end" fill="#6b6762">{metric.percent?Math.round(max*f*100)+'%':(max*f).toFixed(2)}</text></g>)}
      {points.map((p,i)=>{const v=p.stats[metric.key],prev=points[i-1]?.stats[metric.key];return <g key={i}>
        {labelIndices.has(i)&&<text x={x(i)} y="181" fontSize="11" textAnchor="middle" fill="#6b6762">{dateLabel(p.last)}</text>}
        {i>0&&prev!=null&&v!=null&&<line x1={x(i-1)} y1={y(prev)} x2={x(i)} y2={y(v)} stroke={metric.color} strokeWidth="2.6" strokeLinecap="round"/>}
        {v!=null&&<circle cx={x(i)} cy={y(v)} r={i===lastIndex?4.8:3.3} fill={metric.color}><title>{p.period+' · '+format(v,metric)+' · '+p.stats.pa+' PA / '+p.stats.ab+' AB'}</title></circle>}
        {i===lastIndex&&v!=null&&<text x={x(i)+9} y={y(v)+4} fontSize="12" fontWeight="700" fill={metric.color}>{format(v,metric)}</text>}
      </g>})}
    </svg>
    <small>Elk punt wordt opnieuw berekend uit de opgetelde statistieken van de laatste {windowSize} geïmporteerde wedstrijden met PA, niet uit een gemiddelde van percentages. De horizontale as volgt wedstrijdvolgorde; de datum is die van de laatste wedstrijd in elk venster.</small>
  </div>
}

export default function PerformanceTrend({trend,year}) {
  const [windowSize,setWindowSize]=useState(5)
  const [metricKey,setMetricKey]=useState('avg')
  const metric=metrics.find(m=>m.key===metricKey)||metrics[0]
  const available=trend.filter(t=>battingGames(t.rows).length>0)
  const active=year==='all'?available[available.length-1]:trend.find(t=>t.year===year)
  const eligible=battingGames(active?.rows||[])
  const games=sortGames(eligible.filter(dated))
  const points=[]
  for(let i=windowSize-1;i<games.length;i++){
    const rows=games.slice(i-windowSize+1,i+1)
    points.push({stats:battingTotals(rows),last:rows[rows.length-1],period:period(rows)})
  }
  const recent=games.slice(-windowSize)
  const previous=games.length>=windowSize*2?games.slice(-windowSize*2,-windowSize):[]
  const last=battingTotals(recent),prior=battingTotals(previous)
  const canCompare=previous.length===windowSize&&recent.length===windowSize
  const comparisonRows=available.map(t=>({...t,batting:battingGames(t.rows).length}))
  const earlier=comparisonRows.at(-2),later=comparisonRows.at(-1)

  return <>
    <div className="bs-section-header"><div><p className="eyebrow orange">Ontwikkeling</p><h3>Vorm binnen het seizoen{active?' · '+active.year.slice(2):''}</h3><p>Hoe presteert de speelster recent ten opzichte van eerdere wedstrijden?</p></div></div>
    {!games.length?<div className="bs-empty"><h3>Geen vormdata</h3><p>Er zijn geen gedateerde wedstrijden met slagbeurten in deze selectie.</p></div>:<>
      <div className="bs-fields">
        <label>Periode<select className="bs-select" value={windowSize} onChange={e=>setWindowSize(Number(e.target.value))}>{[3,5,10].map(n=><option key={n} value={n}>{n} wedstrijden</option>)}</select></label>
        <label>Statistiek<select className="bs-select" value={metricKey} onChange={e=>setMetricKey(e.target.value)}>{metrics.map(m=><option key={m.key} value={m.key}>{m.label} · {m.name}</option>)}</select></label>
      </div>
      {year==='all'&&<p>Vormanalyse toont het meest recente seizoen met slagdata. Kies bovenaan een ander seizoen om diens vorm te bekijken.</p>}
      <FormChart points={points} metric={metric} windowSize={windowSize}/>
      <h4>Recente vorm</h4>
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
