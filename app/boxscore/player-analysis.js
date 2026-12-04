'use client'

import { useMemo, useRef, useState } from 'react'
import { battingTotals } from '../../lib/boxscore-import.mjs'
import PerformanceTrend from './performance-trend'
import { PitchMap, SprayMap } from './location-charts'
import { classifyContact as resultOf, contactColors as hitColors } from '../../lib/boxscore-scouting.mjs'

const fmt=v=>v==null?'—':v.toFixed(3).replace(/^0/,'')
const pct=(n,d)=>d?(100*n/d).toFixed(1)+'%':'—'
const num=v=>v==null||v===''?null:Number.isFinite(Number(v))?Number(v):null
const validId=v=>Number.isSafeInteger(Number(v))&&Number(v)>0
const normal=v=>String(v||'').trim().toLowerCase().replace(/\s+/g,' ')
const contact=p=>Number(p.hittype)>0||Number(p.hitdistance)>0
const pitch=p=>Number(p.pitch_pitches)>0
const locatedPitch=p=>pitch(p)&&num(p.pitchheight)>0&&num(p.pitchoutside)!=null
const locatedHit=p=>contact(p)&&num(p.hitdistance)>0&&num(p.hitpull)!=null&&Math.abs(Number(p.hitpull))<=90
const typeLabels={1:'Grondbal (1)',2:'Line drive (2)',3:'Fly ball (3)',4:'Pop-up (4)'}

function Table({headers,rows}) {
  return <div className="bs-table-wrap"><table className="bs-table"><thead><tr>{headers.map((h,i)=><th scope="col" key={i}>{h}</th>)}</tr></thead><tbody>{rows.map((r,i)=><tr key={i}>{r.map((v,j)=><td key={j}>{v}</td>)}</tr>)}</tbody></table></div>
}

function pitchDomain(plays) {
  let x=60,y=70
  for(const p of plays.filter(locatedPitch)){x=Math.max(x,Math.abs(Number(p.pitchoutside)));y=Math.max(y,Number(p.pitchheight))}
  return {x:Math.ceil(x/10)*10,y:Math.ceil(y/10)*10}
}
export default function PlayerAnalysis({seasons,allStates,api,onOpenGame,busy}) {
  const [query,setQuery]=useState('')
  const [player,setPlayer]=useState('')
  const [phase,setPhase]=useState('')
  const [year,setYear]=useState('all')
  const [role,setRole]=useState('batter')
  const [pitchFilter,setPitchFilter]=useState('all')
  const [against,setAgainst]=useState('all')
  const [hitType,setHitType]=useState('all')
  const [hitResult,setHitResult]=useState('all')
  const [hitOpponent,setHitOpponent]=useState('all')
  const [hitPitcher,setHitPitcher]=useState('all')
  const [hitHand,setHitHand]=useState('all')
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
    setPlayer(id);setPhase('');setYear('all');setRole('batter');setPitchFilter('all');setAgainst('all');setHitType('all');setHitResult('all');setHitOpponent('all');setHitPitcher('all');setHitHand('all');setCompare(false)
    void loadLocations(id)
  }
  const activeLocations=locations?.id===player?locations:null
  const events=activeLocations?Object.entries(activeLocations.byYear).flatMap(([season,data])=>data.plays.map(p=>({...p,season}))).filter(p=>!phase||p.phase===phase):[]
  const pitchEvents=events.filter(p=>pitch(p)&&String(role==='batter'?p.batterid:p.pitcherid)===player)
  const againstId=p=>String(role==='batter'?p.pitcherid:p.batterid)
  const againstName=p=>(role==='batter'?p.pitcher_name:p.batter_name)||playerMap.get(againstId(p))?.name||'Onbekend'
  const againstOptions=new Map()
  for(const p of pitchEvents){if(!compare&&year!=='all'&&p.season!==year)continue;const id=againstId(p);if(!validId(id))continue;const old=againstOptions.get(id);againstOptions.set(id,{name:againstName(p),count:(old?.count||0)+1})}
  const activeAgainst=againstOptions.has(against)?against:'all'
  const sortedAgainst=[...againstOptions].sort((a,b)=>a[1].name.localeCompare(b[1].name,'nl'))
  const hitEvents=events.filter(p=>contact(p)&&String(p.batterid)===player)
  const pitchFiltered=pitchEvents.filter(p=>(activeAgainst==='all'||againstId(p)===activeAgainst)&&(pitchFilter==='all'||(pitchFilter==='strike'?Number(p.pitch_strikes)>0:pitchFilter==='ball'?Number(p.pitch_balls)>0:!(Number(p.pitch_strikes)>0||Number(p.pitch_balls)>0))))
  const hitScope=hitEvents.filter(p=>compare||year==='all'||p.season===year)
  const hitTeams=[...new Set(hitScope.map(p=>p.pitcher_team).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'nl'))
  const activeHitOpponent=hitTeams.includes(hitOpponent)?hitOpponent:'all'
  const hitPitchers=new Map()
  for(const p of hitScope){if(activeHitOpponent!=='all'&&p.pitcher_team!==activeHitOpponent)continue;const id=String(p.pitcherid);if(!validId(id))continue;hitPitchers.set(id,p.pitcher_name||playerMap.get(id)?.name||'Onbekend')}
  const activeHitPitcher=hitPitchers.has(hitPitcher)?hitPitcher:'all'
  const hitFiltered=hitEvents.filter(p=>(hitType==='all'||String(p.hittype??0)===hitType)&&(hitResult==='all'||resultOf(p)===hitResult)&&(activeHitOpponent==='all'||p.pitcher_team===activeHitOpponent)&&(activeHitPitcher==='all'||String(p.pitcherid)===activeHitPitcher)&&(hitHand==='all'||(p.pitcher_throws||'unknown')===hitHand))
  const domain=pitchDomain(pitchEvents)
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
      <div className="bs-fields"><label>Seizoen <select className="bs-select" value={year} onChange={e=>{setYear(e.target.value);setCompare(false);setAgainst('all');setHitOpponent('all');setHitPitcher('all')}}><option value="all">Alle seizoenen</option>{seasons.map(y=><option key={y} value={y}>{y.slice(2)}</option>)}</select></label>
      <label>Fase <select className="bs-select" value={phase} onChange={e=>{setPhase(e.target.value);setAgainst('all');setHitOpponent('all');setHitPitcher('all')}}><option value="">Alle fases</option>{phases.map(p=><option key={p}>{p}</option>)}</select></label></div>
      <p>{currentRows.length} geïmporteerde wedstrijden in selectie. Een onvolledig seizoen is geen volledig jaartotaal.</p>
      <Table headers={['PA','AB','H','BB','SO','HR','SB','AVG','OBP','SLG','K%','BB%']} rows={[[total.pa,total.ab,total.h,total.bb,total.so,total.hr,total.sb,fmt(total.avg),fmt(total.obp),fmt(total.slg),pct(total.so,total.pa),pct(total.bb,total.pa)]]}/>
      <PerformanceTrend trend={trend} year={year}/>
      <div className="bs-section-header"><div><p className="eyebrow orange">Wedstrijdanalyse</p><h3>Locatieanalyse</h3><p>Geregistreerde pitchuitkomsten en indicatieve slaglocaties vanuit de opgeslagen Boxscore-data.</p></div><button className="secondary bs-button" disabled={loading} onClick={()=>loadLocations(player)}>{loading?'Locaties laden…':'Locaties vernieuwen'}</button></div>
      {loading&&<p role="status">Pitch- en slaggegevens uit de opgeslagen wedstrijden laden…</p>}
      {activeLocations&&<>
        {activeLocations.errors.length>0&&<p role="alert" className="notice error">Niet alle seizoenen konden worden geladen: {activeLocations.errors.join('; ')}.</p>}
        {stale&&<p role="status">Er zijn nieuwe wedstrijden of nog niet geladen seizoenen. Vernieuw de locatiegegevens om alles mee te nemen.</p>}
        <label className="bs-check"><input type="checkbox" checked={compare} onChange={e=>{setCompare(e.target.checked);setAgainst('all');setHitOpponent('all');setHitPitcher('all')}}/> Kaarten per seizoen naast elkaar vergelijken</label>
        <div className={compare?"bs-maps":"bs-maps bs-side-by-side"}><div className="bs-map-section"><h4>Pitch map</h4>
        <div className="bs-fields"><label>Perspectief <select className="bs-select" value={role} onChange={e=>{setRole(e.target.value);setAgainst('all')}}><option value="batter">Pitches ontvangen als slagvrouw</option><option value="pitcher">Pitches gegooid als pitcher</option></select></label>
        <label>Resultaat <select className="bs-select" value={pitchFilter} onChange={e=>setPitchFilter(e.target.value)}><option value="all">Alle pitches</option><option value="strike">Geregistreerde strikes</option><option value="ball">Geregistreerde balls</option><option value="other">Overige pitches</option></select></label>
        <label>{role==='batter'?'Pitcher against':'Batter against'} <select className="bs-select" value={activeAgainst} onChange={e=>setAgainst(e.target.value)}><option value="all">{role==='batter'?'Alle pitchers':'Alle slagvrouwen'}</option>{sortedAgainst.map(([id,item])=><option key={id} value={id}>{item.name} · {item.count} pitches</option>)}</select></label></div>
        <div className="bs-map-grid">{chartYears.map(y=><PitchMap key={y} plays={bySeason(pitchFiltered,y)} domain={domain} role={role} title={y==='all'?'Alle seizoenen':y.slice(2)}/>)}</div></div>
        <div className="bs-map-section"><h4>Spray chart</h4>
        <div className="bs-fields"><label>Contacttype <select className="bs-select" value={hitType} onChange={e=>setHitType(e.target.value)}><option value="all">Alle contacttypes</option>{[...new Set(hitEvents.map(p=>String(p.hittype??0)))].sort().map(k=><option key={k} value={k}>{typeLabels[k]||'Typecode '+k}</option>)}</select></label>
        <label>Resultaat <select className="bs-select" value={hitResult} onChange={e=>setHitResult(e.target.value)}><option value="all">Alle resultaten</option>{Object.keys(hitColors).map(k=><option key={k}>{k}</option>)}</select></label>
        <label>Tegenstander <select className="bs-select" value={activeHitOpponent} onChange={e=>{setHitOpponent(e.target.value);setHitPitcher('all')}}><option value="all">Alle tegenstanders</option>{hitTeams.map(t=><option key={t}>{t}</option>)}</select></label>
        <label>Pitcher against <select className="bs-select" value={activeHitPitcher} onChange={e=>setHitPitcher(e.target.value)}><option value="all">Alle pitchers</option>{[...hitPitchers].sort((a,b)=>a[1].localeCompare(b[1],'nl')).map(([id,name])=><option key={id} value={id}>{name}</option>)}</select></label>
        <label>Werphandigheid <select className="bs-select" value={hitHand} onChange={e=>setHitHand(e.target.value)}><option value="all">Alle pitchers</option><option value="L">Linkshandig</option><option value="R">Rechtshandig</option><option value="S">Switch</option><option value="unknown">Onbekend</option></select></label></div>
        <div className="bs-map-grid">{chartYears.map(y=><SprayMap key={y} plays={bySeason(hitFiltered,y)} hitResult={hitResult} onHitResult={setHitResult} title={y==='all'?'Alle seizoenen':y.slice(2)}/>)}</div></div></div>
        <h4>Locatietrends per jaar</h4>
        <p>Slagrichting is gebaseerd op geregistreerde acties met bekende richting en afstand. Richtingszones: links &lt; −15, midden −15 t/m +15, rechts &gt; +15. Pitchcodes worden hieronder uitsluitend als technische brondata getoond; ze geven geen betrouwbare echte werplocaties aan.</p>
        <details><summary>Technische brondata en datadekking</summary><Table headers={['Seizoen','Pitchcodes bekend / totaal','Gem. hoogtecode','Gem. horizontale code','Contact bekend / totaal','Links','Midden','Rechts','Gem. bronafstand','Gem. launch (>0)']} rows={coverage.map(t=>{const average=(a,k)=>a.length?(a.reduce((s,p)=>s+Number(p[k]),0)/a.length).toFixed(1):'—';return activeLocations.byYear[t.y]?[t.y.slice(2),t.pl.length+' / '+t.p.length,average(t.pl,'pitchheight'),average(t.pl,'pitchoutside'),t.hl.length+' / '+t.h.length,pct(t.hl.filter(p=>Number(p.hitpull)<-15).length,t.hl.length),pct(t.hl.filter(p=>Math.abs(Number(p.hitpull))<=15).length,t.hl.length),pct(t.hl.filter(p=>Number(p.hitpull)>15).length,t.hl.length),average(t.hl,'hitdistance'),average(t.launch,'hitlaunch')]:[t.y.slice(2),activeLocations.errors.some(e=>e.startsWith(t.y.slice(2)+':'))?'Niet geladen':'Geen data',...Array(8).fill('—')]})}/></details>
        <Table headers={['Seizoen','Contactacties','Grondbal (1)','Line drive (2)','Fly ball (3)','Pop-up (4)','Overig/onbekend']} rows={coverage.map(t=>activeLocations.byYear[t.y]?[t.y.slice(2),t.h.length,...[1,2,3,4].map(k=>pct(t.h.filter(p=>Number(p.hittype)===k).length,t.h.length)),pct(t.h.filter(p=>![1,2,3,4].includes(Number(p.hittype))).length,t.h.length)]:[t.y.slice(2),'Geen data',...Array(5).fill('—')])}/>
      </>}
      <h4>Wedstrijden in selectie</h4>
      <Table headers={['Seizoen','Datum','Wedstrijd','PA','H','BB','SO','HR','Pitches gegooid','']} rows={[...currentRows].sort((a,b)=>String(b.game.game_date).localeCompare(String(a.game.game_date))).map(p=>[p.season.slice(2),p.game.game_date?.slice(0,10),p.game.home_team+' – '+p.game.away_team,p.stats.pa,p.stats.h,p.stats.bb,p.stats.so,p.stats.hr,p.stats.pitch_pitches,<button disabled={busy} onClick={()=>onOpenGame(p.game.game_id,p.season,Number(player))}>Play-by-play</button>])}/>
    </>}
  </>
}
