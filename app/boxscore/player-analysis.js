'use client'

import { useMemo, useRef, useState } from 'react'
import { battingTotals } from '../../lib/boxscore-import.mjs'

const fmt=v=>v==null?'—':v.toFixed(3).replace(/^0/,'')
const pct=(n,d)=>d?(100*n/d).toFixed(1)+'%':'—'
const num=v=>v==null||v===''?null:Number.isFinite(Number(v))?Number(v):null
const validId=v=>Number.isSafeInteger(Number(v))&&Number(v)>0
const normal=v=>String(v||'').trim().toLowerCase().replace(/\s+/g,' ')
const contact=p=>Number(p.hittype)>0||Number(p.hitdistance)>0
const pitch=p=>Number(p.pitch_pitches)>0
const locatedPitch=p=>pitch(p)&&num(p.pitchheight)>0&&num(p.pitchoutside)!=null
const locatedHit=p=>contact(p)&&num(p.hitdistance)>0&&num(p.hitpull)!=null&&Math.abs(Number(p.hitpull))<=90
const resultOf=p=>Number(p.homerun)>0?'HR':Number(p.h)>0?'Hit':'Geen hit'
const hitColors={HR:'#c2410c',Hit:'#15803d','Geen hit':'#475569'}
const typeLabels={1:'Grondbal (1)',2:'Line drive (2)',3:'Fly ball (3)',4:'Pop-up (4)'}

function Table({headers,rows}) {
  return <div className="bs-table-wrap"><table className="bs-table"><thead><tr>{headers.map((h,i)=><th scope="col" key={i}>{h}</th>)}</tr></thead><tbody>{rows.map((r,i)=><tr key={i}>{r.map((v,j)=><td key={j}>{v}</td>)}</tr>)}</tbody></table></div>
}

function pitchDomain(plays) {
  let x=60,y=70
  for(const p of plays.filter(locatedPitch)){x=Math.max(x,Math.abs(Number(p.pitchoutside)));y=Math.max(y,Number(p.pitchheight))}
  return {x:Math.ceil(x/10)*10,y:Math.ceil(y/10)*10}
}
function pitchGrid(plays,domain) {
  const valid=plays.filter(locatedPitch)
  const cols=12, rows=7, cells=Array.from({length:rows*cols},()=>0)
  for(const p of valid){
    const c=Math.min(cols-1,Math.max(0,Math.floor((Number(p.pitchoutside)+domain.x)/(2*domain.x)*cols)))
    const r=Math.min(rows-1,Math.max(0,Math.floor((domain.y-Number(p.pitchheight))/domain.y*rows)))
    cells[r*cols+c]++
  }
  return {valid,cols,rows,cells}
}
function PitchMap({plays,domain,title}) {
  const {valid,cols,rows,cells}=pitchGrid(plays,domain)
  const W=360,H=288,x0=45,y0=20,w=292,h=215,cw=w/cols,ch=h/rows
  return <div className="bs-chart-card">
    <strong>{title}</strong>
    <p style={{fontSize:12,margin:'6px 0'}}>{valid.length} / {plays.length} pitches met bruikbare locatie</p>
    {!valid.length?<p>Geen locatiegegevens in deze selectie.</p>:<svg role="img" aria-label="Pitchlocaties, heatmap van geregistreerde broncoördinaten" viewBox={'0 0 '+W+' '+H} style={{width:'100%',maxHeight:310,display:'block'}}>
      <rect x={x0} y={y0} width={w} height={h} rx="2" fill="#f7f5f2" stroke="#b8b2aa"/>
      {cells.map((n,i)=>{const share=n/valid.length;const col=i%cols,row=Math.floor(i/cols);return <g key={i}><rect x={x0+col*cw} y={y0+row*ch} width={cw} height={ch} fill={n?'#d95712':'#f7f5f2'} fillOpacity={n?Math.min(1,.12+.88*share/.12):1} stroke="#e8e4df" strokeWidth=".6"><title>{n} pitches ({pct(n,valid.length)} van bekende locaties)</title></rect>{n>0&&<text x={x0+(col+.5)*cw} y={y0+(row+.62)*ch} fontSize="9" textAnchor="middle" fill={share>.07?'#171717':'#343434'}>{n}</text>}</g>})}
      <line x1={x0+w/2} x2={x0+w/2} y1={y0} y2={y0+h} stroke="#64748b" strokeDasharray="3 3"/>
      {[-1,-.5,0,.5,1].map(f=><text key={f} x={x0+(f+1)*w/2} y={y0+h+14} textAnchor="middle" fontSize="10" fill="currentColor">{Math.round(f*domain.x)}</text>)}
      {[0,.25,.5,.75,1].map(f=><text key={f} x={x0-6} y={y0+(1-f)*h+3} textAnchor="end" fontSize="10" fill="currentColor">{Math.round(f*domain.y)}</text>)}
      <text x={x0+w/2} y={H-9} textAnchor="middle" fontSize="11" fill="currentColor">Horizontale bronwaarde</text>
      <text transform="translate(11 127) rotate(-90)" textAnchor="middle" fontSize="11" fill="currentColor">Hoogtebronwaarde</text>
    </svg>}
    <small>Donkerder = groter aandeel van de bekende locaties (schaal 0–12%+). Geen gekalibreerde strikezone.</small>
  </div>
}
function SprayMap({plays,maxDistance,title}) {
  const valid=plays.filter(locatedHit)
  const origin={x:180,y:252},radius=190
  const xy=(angle,d)=>{const a=angle*Math.PI/180,r=d/maxDistance*radius;return [origin.x+Math.sin(a)*r,origin.y-Math.cos(a)*r]}
  const arc=(angle,d)=>{const a=xy(-angle,d),b=xy(angle,d);return 'M '+a.join(' ')+' A '+(d/maxDistance*radius)+' '+(d/maxDistance*radius)+' 0 0 1 '+b.join(' ')}
  const left=xy(-45,maxDistance),right=xy(45,maxDistance)
  const base=radius*.29
  const diamond=origin.x+','+origin.y+' '+(origin.x-base/Math.sqrt(2))+','+(origin.y-base/Math.sqrt(2))+' '+origin.x+','+(origin.y-base*Math.sqrt(2))+' '+(origin.x+base/Math.sqrt(2))+','+(origin.y-base/Math.sqrt(2))
  return <div className="bs-chart-card">
    <strong>{title}</strong>
    <p style={{fontSize:12,margin:'6px 0'}}>{valid.length} / {plays.length} contactacties met bruikbare richting en afstand</p>
    {!valid.length?<p>Geen slaglocaties in deze selectie.</p>:<svg role="img" aria-label="Indicatieve spray chart op basis van bronrichting en bronafstand" viewBox="0 0 360 285" style={{width:'100%',maxHeight:310,display:'block'}}>
      <path d={'M '+origin.x+' '+origin.y+' L '+left.join(' ')+' A '+radius+' '+radius+' 0 0 1 '+right.join(' ')+' Z'} fill="#dcfce7" stroke="#86a789"/>
      {[.33,.66,1].map(f=><g key={f}><path d={arc(45,maxDistance*f)} fill="none" stroke="#86a789" strokeDasharray="4 3"/><text x={origin.x+5} y={origin.y-radius*f-4} fontSize="10" fill="#166534">{Math.round(maxDistance*f)}</text></g>)}
      <polygon points={diamond} fill="#f0d7b6" stroke="#a16207" strokeWidth="1.2"/>
      <line x1={origin.x} y1={origin.y} x2={left[0]} y2={left[1]} stroke="#64748b"/>
      <line x1={origin.x} y1={origin.y} x2={right[0]} y2={right[1]} stroke="#64748b"/>
      <text x="64" y="46" fontSize="12" textAnchor="middle" fill="currentColor">LF</text><text x="180" y="40" fontSize="12" textAnchor="middle" fill="currentColor">CF</text><text x="296" y="46" fontSize="12" textAnchor="middle" fill="currentColor">RF</text>
      {valid.map((p,i)=>{const [cx,cy]=xy(Number(p.hitpull),Number(p.hitdistance));const kind=resultOf(p);return <circle key={String(p.game_id)+'-'+p.id+'-'+i} cx={cx} cy={cy} r={kind==='HR'?4.5:3.3} fill={hitColors[kind]} fillOpacity=".75" stroke="#fff" strokeWidth=".55"><title>{kind+' · richting '+p.hitpull+' · afstand '+p.hitdistance+' · launch '+(num(p.hitlaunch)>0?p.hitlaunch:'onbekend/0')+' · '+(p.narrative||'')}</title></circle>})}
      <text x="180" y="274" textAnchor="middle" fontSize="10" fill="currentColor">Home plate · afstanden in bronwaarden</text>
    </svg>}
    <div className="bs-legend">{Object.entries(hitColors).map(([k,c])=><span key={k}><span style={{color:c}}>●</span> {k}</span>)}</div>
    <small>Indicatieve ligging; geen gemeten landingspunten. Links/rechts vanuit home plate.</small>
  </div>
}
function TrendChart({trend}) {
  const metrics=[['AVG','avg','#d95712'],['OBP','obp','#278557'],['SLG','slg','#454b56']]
  const max=Math.max(1,...trend.flatMap(t=>metrics.map(([,key])=>t.stats[key]??0)))
  const x=i=>48+i*284/Math.max(1,trend.length-1)
  const y=v=>172-v/max*140
  return <div className="bs-chart-card"><strong>Ontwikkeling slagstatistieken</strong><svg viewBox="0 0 360 212" style={{width:'100%',display:'block',maxHeight:300}} role="img" aria-label="AVG, OBP en SLG per seizoen">
    {[0,.25,.5,.75,1].map(f=><g key={f}><line x1="48" x2="332" y1={y(max*f)} y2={y(max*f)} stroke="#d5dbe0"/><text x="40" y={y(max*f)+4} fontSize="10" textAnchor="end" fill="currentColor">{(max*f).toFixed(2)}</text></g>)}
    {trend.map((t,i)=><text key={t.year} x={x(i)} y="193" textAnchor="middle" fontSize="11" fill="currentColor">{t.year.slice(2)}</text>)}
    {metrics.map(([label,key,color])=><g key={key}>{trend.map((t,i)=>{const val=t.stats[key];const prev=trend[i-1]?.stats[key];return <g key={t.year}>{i>0&&prev!=null&&val!=null&&<line x1={x(i-1)} y1={y(prev)} x2={x(i)} y2={y(val)} stroke={color} strokeWidth="2.4"/>}{val!=null&&<circle cx={x(i)} cy={y(val)} r="4" fill={color}><title>{t.year.slice(2)+' '+label+' '+fmt(val)}</title></circle>}</g>})}</g>)}
  </svg><div className="bs-legend">{metrics.map(([label,,color])=><span key={label} style={{color}}>{label}</span>)}</div></div>
}

export default function PlayerAnalysis({seasons,allStates,api,onOpenGame,busy}) {
  const [query,setQuery]=useState('')
  const [player,setPlayer]=useState('')
  const [phase,setPhase]=useState('')
  const [year,setYear]=useState('all')
  const [role,setRole]=useState('batter')
  const [pitchFilter,setPitchFilter]=useState('all')
  const [hitType,setHitType]=useState('all')
  const [hitResult,setHitResult]=useState('all')
  const [compare,setCompare]=useState(false)
  const [locations,setLocations]=useState(null)
  const [loading,setLoading]=useState(false)
  const requestId=useRef(0)

  const games=useMemo(()=>seasons.flatMap(season=>(allStates[season]?.imported||[]).map(g=>({...g,competition:season}))),[seasons,allStates])
  const playerMap=useMemo(()=>{
    const map=new Map()
    for(const g of games) for(const p of g.players||[]){
      if(!validId(p.id)||!p.name)continue
      const id=String(p.id),item=map.get(id)||{id,name:p.name,names:new Set(),seasons:new Set()}
      item.names.add(p.name);item.seasons.add(g.competition);map.set(id,item)
    }
    return map
  },[games])
  const namesCount=new Map()
  for(const p of playerMap.values())namesCount.set(normal(p.name),(namesCount.get(normal(p.name))||0)+1)
  const players=[...playerMap.values()].filter(p=>[...p.names].some(n=>normal(n).includes(normal(query)))).sort((a,b)=>a.name.localeCompare(b.name,'nl')||Number(a.id)-Number(b.id))
  const selected=playerMap.get(player)
  const allRows=selected?games.flatMap(g=>(g.players||[]).filter(p=>String(p.id)===player).map(p=>({...p,game:g,season:g.competition}))):[]
  const phases=[...new Set(allRows.map(r=>r.game.phase).filter(Boolean))].sort()
  const playerRows=allRows.filter(r=>!phase||r.game.phase===phase)
  const trend=seasons.map(season=>{const rows=playerRows.filter(p=>p.season===season);return {year:season,rows,games:rows.length,stats:battingTotals(rows)}})
  const currentRows=playerRows.filter(r=>year==='all'||r.season===year)
  const total=battingTotals(currentRows)

  async function loadLocations(id) {
    const who=playerMap.get(String(id))
    const generation=++requestId.current
    if(!who){setLocations(null);setLoading(false);return}
    setLoading(true);setLocations(null)
    const years=seasons.filter(y=>who.seasons.has(y))
    try {
      const results=await Promise.allSettled(years.map(y=>api(null,null,y,Number(id))))
      if(generation!==requestId.current)return
      const byYear={},errors=[]
      results.forEach((result,i)=>{
        const y=years[i]
        if(result.status==='fulfilled'&&Array.isArray(result.value?.plays)&&String(result.value.playerId)===String(id)&&result.value.competition===y)byYear[y]=result.value
        else errors.push(y.slice(2)+': '+(result.reason?.message||'Ongeldige respons'))
      })
      setLocations({id:String(id),byYear,errors})
    } finally {if(generation===requestId.current)setLoading(false)}
  }
  function choose(id){
    setPlayer(id);setPhase('');setYear('all');setRole('batter');setPitchFilter('all');setHitType('all');setHitResult('all');setCompare(false)
    void loadLocations(id)
  }
  const activeLocations=locations?.id===player?locations:null
  const events=activeLocations?Object.entries(activeLocations.byYear).flatMap(([season,data])=>data.plays.map(p=>({...p,season}))).filter(p=>!phase||p.phase===phase):[]
  const pitchEvents=events.filter(p=>pitch(p)&&String(role==='batter'?p.batterid:p.pitcherid)===player)
  const hitEvents=events.filter(p=>contact(p)&&String(p.batterid)===player)
  const pitchFiltered=pitchEvents.filter(p=>pitchFilter==='all'||(pitchFilter==='strike'?Number(p.pitch_strikes)>0:pitchFilter==='ball'?Number(p.pitch_balls)>0:!(Number(p.pitch_strikes)>0||Number(p.pitch_balls)>0)))
  const hitFiltered=hitEvents.filter(p=>(hitType==='all'||String(p.hittype??0)===hitType)&&(hitResult==='all'||resultOf(p)===hitResult))
  const domain=pitchDomain(pitchEvents)
  const maxDistance=Math.max(330,Math.ceil(Math.max(0,...hitEvents.filter(locatedHit).map(p=>Number(p.hitdistance)))/50)*50)
  const chartYears=compare?seasons.filter(y=>activeLocations?.byYear[y]):[year]
  const bySeason=(rows,y)=>rows.filter(p=>y==='all'||p.season===y)
  const coverage=seasons.map(y=>{const p=bySeason(pitchFiltered,y),h=bySeason(hitFiltered,y),pl=p.filter(locatedPitch),hl=h.filter(locatedHit),launch=hl.filter(v=>num(v.hitlaunch)>0);return {y,p,h,pl,hl,launch}})
  const stale=activeLocations&&seasons.some(y=>allRows.filter(r=>r.season===y).length!==(activeLocations.byYear[y]?.games||0))
  const hasData=Object.values(allStates).some(s=>s?.imported?.length)
  return <>
    <div className="bs-section-header"><div><p className="eyebrow orange">Spelersprofiel</p><h2>Speelster analyseren</h2><p>Volg de ontwikkeling over alle opgeslagen seizoenen, onafhankelijk van club.</p></div><span className="type-chip">{playerMap.size} speelsters</span></div>
    <div className="bs-coverage" aria-label="Datadekking per seizoen">{seasons.map(y=>{const s=allStates[y],n=s?.imported?.length||0,total=s?.schedule?.length||0;return <div className="bs-season" key={y}><strong>{y.slice(2)}</strong><span>{s?n+' / '+total+' wedstrijden':'Niet geladen'}</span><progress className="bs-progress" aria-label={'Dekking '+y.slice(2)} max={Math.max(1,total)} value={Math.min(n,Math.max(1,total))}/><small>{total?Math.round(n/total*100)+'% geïmporteerd':s?'Geen schema':'Gegevens vernieuwen'}</small></div>})}</div>
    {!hasData?<div className="bs-empty"><h3>Nog geen scoutingdata</h3><p>Importeer wedstrijden via Importbeheer of vernieuw opgeslagen gegevens.</p></div>:<div className="bs-fields">
      <label>Zoek op naam<input className="bs-input" placeholder="Bijv. Suka van Gurp" value={query} onChange={e=>setQuery(e.target.value)}/></label>
      <label>Speelster<select className="bs-select" value={player} onChange={e=>choose(e.target.value)}><option value="">Selecteer speelster</option>{players.map(p=><option key={p.id} value={p.id}>{p.name}{namesCount.get(normal(p.name))>1?' · ID '+p.id:''} · {p.seasons.size} seizoen(en)</option>)}</select></label>
    </div>}
    {hasData&&!selected&&<div className="bs-empty"><h3>Kies een speelster</h3><p>Bekijk slagstatistieken, meerjarige trends, pitchlocaties en spray charts.</p></div>}
    {selected&&<>
      <div className="bs-player-header"><div><p className="eyebrow">Scoutingprofiel</p><h3>{selected.name}</h3><p>{currentRows.length} wedstrijden · {year==='all'?'Alle seizoenen':year.slice(2)}{phase?' · '+phase:''}</p></div>
        <div className="bs-kpis">{[['AVG',fmt(total.avg)],['OBP',fmt(total.obp)],['SLG',fmt(total.slg)],['PA',total.pa]].map(([label,value])=><div className="bs-kpi" key={label}><span>{label}</span><strong>{value}</strong></div>)}</div>
      </div>
      {(namesCount.get(normal(selected.name))>1||selected.names.size>1)&&<p role="status">Identiteit controleren: de bron bevat meerdere ID's met dezelfde naam of verschillende namen bij dit ID. Verschillende ID's worden niet automatisch samengevoegd.</p>}
      <div className="bs-fields"><label>Seizoen <select className="bs-select" value={year} onChange={e=>{setYear(e.target.value);setCompare(false)}}><option value="all">Alle seizoenen</option>{seasons.map(y=><option key={y} value={y}>{y.slice(2)}</option>)}</select></label>
      <label>Fase <select className="bs-select" value={phase} onChange={e=>setPhase(e.target.value)}><option value="">Alle fases</option>{phases.map(p=><option key={p}>{p}</option>)}</select></label></div>
      <p>{currentRows.length} geïmporteerde wedstrijden in selectie. Een onvolledig seizoen is geen volledig jaartotaal.</p>
      <Table headers={['PA','AB','H','BB','SO','HR','SB','AVG','OBP','SLG','K%','BB%']} rows={[[total.pa,total.ab,total.h,total.bb,total.so,total.hr,total.sb,fmt(total.avg),fmt(total.obp),fmt(total.slg),pct(total.so,total.pa),pct(total.bb,total.pa)]]}/>
      <div className="bs-section-header"><div><p className="eyebrow orange">Ontwikkeling</p><h3>Trend per seizoen</h3><p>Vergelijk de beschikbare wedstrijddata over meerdere jaren.</p></div></div>
      <TrendChart trend={trend}/>
      <Table headers={['Seizoen','Wedstrijden','PA','AB','H','BB','SO','HR','SB','AVG','OBP','SLG','K%','BB%']} rows={trend.map(t=>t.games?[t.year.slice(2),t.games,t.stats.pa,t.stats.ab,t.stats.h,t.stats.bb,t.stats.so,t.stats.hr,t.stats.sb,fmt(t.stats.avg),fmt(t.stats.obp),fmt(t.stats.slg),pct(t.stats.so,t.stats.pa),pct(t.stats.bb,t.stats.pa)]:[t.year.slice(2),'Geen data',...Array(12).fill('—')])}/>
      <div className="bs-section-header"><div><p className="eyebrow orange">Wedstrijdanalyse</p><h3>Locatieanalyse</h3><p>Pitchpatronen en contactverdeling vanuit de opgeslagen Boxscore-data.</p></div><button className="secondary bs-button" disabled={loading} onClick={()=>loadLocations(player)}>{loading?'Locaties laden…':'Locaties vernieuwen'}</button></div>
      {loading&&<p role="status">Pitch- en slaggegevens uit de opgeslagen wedstrijden laden…</p>}
      {activeLocations&&<>
        {activeLocations.errors.length>0&&<p role="alert" className="notice error">Niet alle seizoenen konden worden geladen: {activeLocations.errors.join('; ')}.</p>}
        {stale&&<p role="status">Er zijn nieuwe wedstrijden of nog niet geladen seizoenen. Vernieuw de locatiegegevens om alles mee te nemen.</p>}
        <label className="bs-check"><input type="checkbox" checked={compare} onChange={e=>setCompare(e.target.checked)}/> Kaarten per seizoen naast elkaar vergelijken</label>
        <div className={compare?"bs-maps":"bs-maps bs-side-by-side"}><div className="bs-map-section"><h4>Pitch map</h4>
        <div className="bs-fields"><label>Perspectief <select className="bs-select" value={role} onChange={e=>setRole(e.target.value)}><option value="batter">Pitches ontvangen als slagvrouw</option><option value="pitcher">Pitches gegooid als pitcher</option></select></label>
        <label>Resultaat <select className="bs-select" value={pitchFilter} onChange={e=>setPitchFilter(e.target.value)}><option value="all">Alle pitches</option><option value="strike">Geregistreerde strikes</option><option value="ball">Geregistreerde balls</option><option value="other">Overige pitches</option></select></label></div>
        <div className="bs-map-grid">{chartYears.map(y=><PitchMap key={y} plays={bySeason(pitchFiltered,y)} domain={domain} title={y==='all'?'Alle seizoenen':y.slice(2)}/>)}</div></div>
        <div className="bs-map-section"><h4>Spray chart</h4>
        <div className="bs-fields"><label>Contacttype <select className="bs-select" value={hitType} onChange={e=>setHitType(e.target.value)}><option value="all">Alle contacttypes</option>{[...new Set(hitEvents.map(p=>String(p.hittype??0)))].sort().map(k=><option key={k} value={k}>{typeLabels[k]||'Typecode '+k}</option>)}</select></label>
        <label>Resultaat <select className="bs-select" value={hitResult} onChange={e=>setHitResult(e.target.value)}><option value="all">Alle resultaten</option>{Object.keys(hitColors).map(k=><option key={k}>{k}</option>)}</select></label></div>
        <div className="bs-map-grid">{chartYears.map(y=><SprayMap key={y} plays={bySeason(hitFiltered,y)} maxDistance={maxDistance} title={y==='all'?'Alle seizoenen':y.slice(2)}/>)}</div></div></div>
        <h4>Locatietrends per jaar</h4>
        <p>Percentages worden berekend over acties met bekende locatie, met de huidige fase- en resultaatfilters. Richtingszones: links &lt; −15, midden −15 t/m +15, rechts &gt; +15. De hoogte- en afstandwaarden blijven in bron-eenheden.</p>
        <Table headers={['Seizoen','Pitches bekend / totaal','Gem. hoogtecode','Gem. horizontale code','Contact bekend / totaal','Links','Midden','Rechts','Gem. afstand','Gem. launch (>0)']} rows={coverage.map(t=>{const average=(a,k)=>a.length?(a.reduce((s,p)=>s+Number(p[k]),0)/a.length).toFixed(1):'—';return activeLocations.byYear[t.y]?[t.y.slice(2),t.pl.length+' / '+t.p.length,average(t.pl,'pitchheight'),average(t.pl,'pitchoutside'),t.hl.length+' / '+t.h.length,pct(t.hl.filter(p=>Number(p.hitpull)<-15).length,t.hl.length),pct(t.hl.filter(p=>Math.abs(Number(p.hitpull))<=15).length,t.hl.length),pct(t.hl.filter(p=>Number(p.hitpull)>15).length,t.hl.length),average(t.hl,'hitdistance'),average(t.launch,'hitlaunch')]:[t.y.slice(2),activeLocations.errors.some(e=>e.startsWith(t.y.slice(2)+':'))?'Niet geladen':'Geen data',...Array(8).fill('—')]})}/>
        <Table headers={['Seizoen','Contactacties','Grondbal (1)','Line drive (2)','Fly ball (3)','Pop-up (4)','Overig/onbekend']} rows={coverage.map(t=>activeLocations.byYear[t.y]?[t.y.slice(2),t.h.length,...[1,2,3,4].map(k=>pct(t.h.filter(p=>Number(p.hittype)===k).length,t.h.length)),pct(t.h.filter(p=>![1,2,3,4].includes(Number(p.hittype))).length,t.h.length)]:[t.y.slice(2),'Geen data',...Array(5).fill('—')])}/>
      </>}
      <h4>Wedstrijden in selectie</h4>
      <Table headers={['Seizoen','Datum','Wedstrijd','PA','H','BB','SO','HR','Pitches gegooid','']} rows={[...currentRows].sort((a,b)=>String(b.game.game_date).localeCompare(String(a.game.game_date))).map(p=>[p.season.slice(2),p.game.game_date?.slice(0,10),p.game.home_team+' – '+p.game.away_team,p.stats.pa,p.stats.h,p.stats.bb,p.stats.so,p.stats.hr,p.stats.pitch_pitches,<button disabled={busy} onClick={()=>onOpenGame(p.game.game_id,p.season,Number(player))}>Play-by-play</button>])}/>
    </>}
  </>
}
