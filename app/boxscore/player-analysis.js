'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { eventKey, plateAppearancePitches } from '../../lib/boxscore-plate-appearance.mjs'
import { battingTotals } from '../../lib/boxscore-import.mjs'
import PerformanceTrend from './performance-trend'
import MatchReport from './match-report'
import {pitchOutcome,pitchOutcomeColors,eventBatting} from '../../lib/boxscore-match-report.mjs'
import { PitchMap, SprayMap } from './location-charts'
import { classifyContact as resultOf, contactColors as hitColors, selectMatchup, contactTypeLabels, contactTypeLabel } from '../../lib/boxscore-scouting.mjs'
import { buildPlayerIndex, identityFor, normalizePlayerName as normal } from '../../lib/boxscore-player-identity.mjs'

const fmt=v=>v==null?'—':v.toFixed(3).replace(/^0/,'')
const pct=(n,d)=>d?(100*n/d).toFixed(1)+'%':'—'
const num=v=>v==null||v===''?null:Number.isFinite(Number(v))?Number(v):null
const contact=p=>Number(p.hittype)>0||Number(p.hitdistance)>0
const pitch=p=>Number(p.pitch_pitches)>0
const locatedPitch=p=>pitch(p)&&num(p.pitchheight)>0&&num(p.pitchoutside)!=null
const locatedHit=p=>contact(p)&&num(p.hitdistance)>0&&num(p.hitpull)!=null&&Math.abs(Number(p.hitpull))<=90

function Table({headers,rows}) {
  return <div className="bs-table-wrap"><table className="bs-table"><thead><tr>{headers.map((h,i)=><th scope="col" key={i}>{h}</th>)}</tr></thead><tbody>{rows.map((r,i)=><tr key={i}>{r.map((v,j)=><td key={j}>{v}</td>)}</tr>)}</tbody></table></div>
}

// Contact share uses all displayed contact actions. AVG uses official AB and H
// only, so sacrifices are not counted as unsuccessful at-bats.
function ContactCell({plays,total}){
  const stats=eventBatting(plays)
  return <div className="bs-contact-cell"><span>{pct(plays.length,total)}</span><small title={stats.h+' hits / '+stats.ab+' at-bats'}>AVG {fmt(stats.avg)} <span>({stats.h}/{stats.ab})</span></small></div>
}

function pitchDomain(plays) {
  let x=60,y=70
  for(const p of plays.filter(locatedPitch)){x=Math.max(x,Math.abs(Number(p.pitchoutside)));y=Math.max(y,Number(p.pitchheight))}
  return {x:Math.ceil(x/10)*10,y:Math.ceil(y/10)*10}
}
export default function PlayerAnalysis({seasons,allStates,api,onOpenGame,busy,reportMode=false}) {
  const [query,setQuery]=useState('')
  const [player,setPlayer]=useState('')
  const [phase,setPhase]=useState('')
  const [year,setYear]=useState('all')
  const [role,setRole]=useState('batter')
  const [pitchFilter,setPitchFilter]=useState('all')
  const [against,setAgainst]=useState('all')
  const [hitType,setHitType]=useState('all')
  const [hitResult,setHitResult]=useState('all')
  const [opponent,setOpponent]=useState('all')
  const [hand,setHand]=useState('all')
  const [countFilter,setCountFilter]=useState('all')
  const [compare,setCompare]=useState(false)
  const [locations,setLocations]=useState(null)
  const [loading,setLoading]=useState(false)
  const requestId=useRef(0)
  const [atBat,setAtBat]=useState(null)
  const atBatRequest=useRef(0)
  function clearAtBat(){atBatRequest.current++;setAtBat(null)}
  useEffect(()=>{atBatRequest.current++;setAtBat(null)},[player,year,phase,role,against,opponent,hand,countFilter,hitType,hitResult,compare])
  async function selectContact(hit){
    const key=eventKey(hit)
    if(atBat?.key===key){clearAtBat();return}
    const generation=++atBatRequest.current
    setPitchFilter('all')
    setAtBat({key,hit,status:'loading',pitches:[]})
    try{
      const data=await api(null,hit.game_id,hit.season)
      if(generation!==atBatRequest.current)return
      if(!Array.isArray(data?.plays)||String(data.game?.game_id)!==String(hit.game_id)||data.game?.competition!==hit.season)throw new Error('Wedstrijdgegevens ontbreken.')
      const result=plateAppearancePitches(data.plays,hit)
      if(!result||!result.pitches.length)throw new Error('Geen geregistreerde pitches voor deze slagbeurt.')
      setAtBat({key,hit,status:'ready',...result})
    }catch(e){if(generation===atBatRequest.current)setAtBat({key,hit,status:'error',pitches:[],error:e.message||'Slagbeurt laden mislukt.'})}
  }

  const games=useMemo(()=>seasons.flatMap(season=>(allStates[season]?.imported||[]).map(g=>({...g,competition:season}))),[seasons,allStates])
  const {playerMap,aliasMap}=useMemo(()=>buildPlayerIndex(games),[games])
  const players=[...playerMap.values()].filter(p=>[...p.names].some(n=>normal(n).includes(normal(query)))).sort((a,b)=>a.name.localeCompare(b.name,'nl')||a.id.localeCompare(b.id))
  const selected=playerMap.get(player)
  const allRows=selected?games.flatMap(g=>(g.players||[]).filter(p=>identityFor(aliasMap,g.competition,p.id)===player).map(p=>({...p,game:g,season:g.competition}))):[]
  const phases=[...new Set(allRows.map(r=>r.game.phase).filter(Boolean))].sort()
  const playerRows=allRows.filter(r=>!phase||r.game.phase===phase)
  const trend=seasons.map(season=>{const rows=playerRows.filter(p=>p.season===season);return {year:season,rows,games:rows.length,stats:battingTotals(rows)}})
  const currentRows=playerRows.filter(r=>year==='all'||r.season===year)
  const total=battingTotals(currentRows)

  async function loadLocations(id) {
    const who=playerMap.get(String(id))
    const generation=++requestId.current
    if(!who){setLocations(null);setLoading(false);return}
    clearAtBat();setLoading(true);setLocations(null)
    const aliases=[...who.aliases.entries()].sort((a,b)=>a[0].localeCompare(b[0]))
    try {
      const results=await Promise.allSettled(aliases.map(([y,sourceId])=>api(null,null,y,sourceId)))
      if(generation!==requestId.current)return
      const byYear={},errors=[]
      results.forEach((result,i)=>{
        const [y,sourceId]=aliases[i]
        if(result.status==='fulfilled'&&Array.isArray(result.value?.plays)&&String(result.value.playerId)===String(sourceId)&&result.value.competition===y)byYear[y]=result.value
        else errors.push(y.slice(2)+': '+(result.reason?.message||'Ongeldige respons'))
      })
      setLocations({id:String(id),aliases:new Map(aliases),byYear,errors})
    } finally {if(generation===requestId.current)setLoading(false)}
  }
  function choose(id){
    const profile=playerMap.get(id)
    setPlayer(id);setPhase(reportMode&&games.some(g=>g.competition===profile?.latestSeason&&g.phase==='Reguliere Competitie'&&(g.players||[]).some(p=>identityFor(aliasMap,g.competition,p.id)===id))?'Reguliere Competitie':'');setYear(reportMode?(profile?.latestSeason||'all'):'all');setRole('batter');setPitchFilter('all');setAgainst('all');setHitType('all');setHitResult('all');setOpponent('all');setHand('all');setCountFilter('all');setCompare(false)
    void loadLocations(id)
  }
  const activeLocations=locations?.id===player?locations:null
  // Baserunning uses the same season/phase selection as official SB/CS,
  // not the batter's pitch or contact filters.
  const stealGameKeys=new Set(currentRows.map(r=>r.season+':'+r.game.game_id))
  const stealAttempts=activeLocations?Object.entries(activeLocations.byYear).flatMap(([season,data])=>(data.stealAttempts||[]).filter(a=>stealGameKeys.has(season+':'+a.game_id)).map(a=>({...a,season}))):[]
  const stealFrequencyGames=activeLocations?Object.entries(activeLocations.byYear).flatMap(([season,data])=>(data.stealFrequencyGames||[]).filter(g=>stealGameKeys.has(season+':'+g.game_id))):[]
  const stealLoaded=!!activeLocations&&Object.values(activeLocations.byYear).some(data=>Array.isArray(data.stealAttempts))
  const events=activeLocations?Object.entries(activeLocations.byYear).flatMap(([season,data])=>data.plays.map(p=>({...p,season,batter_key:identityFor(aliasMap,season,p.batterid),pitcher_key:identityFor(aliasMap,season,p.pitcherid)}))).filter(p=>!phase||p.phase===phase):[]
  const roleEvents=selectMatchup(events,{player,role})
  const scope=roleEvents.filter(p=>compare||year==='all'||p.season===year)
  const againstId=p=>role==='batter'?p.pitcher_key:p.batter_key
  const againstName=p=>{const key=againstId(p),profile=playerMap.get(key);return (profile?.name||(role==='batter'?p.pitcher_name:p.batter_name)||'Onbekend')+(profile?.ambiguous?' · '+p.season.slice(2)+' · ID '+(role==='batter'?p.pitcherid:p.batterid):'')}
  const teamOf=p=>role==='batter'?p.pitcher_team:p.batter_team
  const handOf=p=>(role==='batter'?p.pitcher_throws:p.batter_bats)||'unknown'
  const teams=[...new Set(scope.map(teamOf).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'nl'))
  const activeOpponent=teams.includes(opponent)?opponent:'all'
  const againstOptions=new Map()
  for(const p of scope){
    if(activeOpponent!=='all'&&teamOf(p)!==activeOpponent)continue
    if(hand!=='all'&&handOf(p)!==hand)continue
    const id=againstId(p)
    if(!id)continue
    const old=againstOptions.get(id)
    againstOptions.set(id,{name:againstName(p),count:(old?.count||0)+(pitch(p)?1:0)})
  }
  const activeAgainst=againstOptions.has(against)?against:'all'
  const sortedAgainst=[...againstOptions].sort((a,b)=>a[1].name.localeCompare(b[1].name,'nl'))
  const matchup=selectMatchup(events,{player,role,opponent:activeOpponent,against:activeAgainst,hand,count:countFilter})
  const firstPitchMatchup=countFilter==='all'?matchup:selectMatchup(events,{player,role,opponent:activeOpponent,against:activeAgainst,hand,count:'all'})
  const pitchEvents=matchup.filter(pitch)
  const hitEvents=matchup.filter(contact)
  const pitchFiltered=pitchEvents.filter(p=>pitchFilter==='all'||pitchOutcome(p)===pitchFilter)
  const hitFiltered=hitEvents.filter(p=>(hitType==='all'||String(p.hittype??0)===hitType)&&(hitResult==='all'||resultOf(p)===hitResult))
  const domain=pitchDomain(roleEvents.filter(pitch))
  const chartYears=compare?seasons.filter(y=>activeLocations?.byYear[y]):[year]
  const activeAtBat=atBat&&hitFiltered.some(p=>eventKey(p)===atBat.key)&&chartYears.some(y=>y==='all'||y===atBat.hit.season)?atBat:null
  const atBatFor=y=>activeAtBat&&(y==='all'||y===activeAtBat.hit.season)?activeAtBat:null
  const bySeason=(rows,y)=>rows.filter(p=>y==='all'||p.season===y)
  const coverage=seasons.map(y=>{const p=bySeason(pitchFiltered,y),h=bySeason(hitFiltered,y),pl=p.filter(locatedPitch),hl=h.filter(locatedHit),launch=hl.filter(v=>num(v.hitlaunch)>0);return {y,p,h,pl,hl,launch}})
  const stale=activeLocations&&seasons.some(y=>selected?.aliases.get(y)!==activeLocations.aliases?.get(y)||allRows.filter(r=>r.season===y).length!==(activeLocations.byYear[y]?.games||0))
  const hasData=Object.values(allStates).some(s=>s?.imported?.length)
  return <>
    <div className="bs-section-header"><div>{!reportMode&&<p className="eyebrow orange">Spelersprofiel</p>}<h2>{reportMode?'Wedstrijdvoorbereiding':'Speelster analyseren'}</h2>{!reportMode&&<p>Volg de ontwikkeling over alle opgeslagen seizoenen, onafhankelijk van club.</p>}</div><span className="type-chip">{playerMap.size} speelsters</span></div>
    {!hasData?<div className="bs-empty"><h3>Nog geen scoutingdata</h3><p>Importeer wedstrijden via Importbeheer of vernieuw opgeslagen gegevens.</p></div>:<div className="bs-fields">
      <label>Zoek op naam<input className="bs-input" placeholder="Zoek speelster" value={query} onChange={e=>setQuery(e.target.value)}/></label>
      <label>Speelster<select className="bs-select" value={player} onChange={e=>choose(e.target.value)}><option value="">Selecteer speelster</option>{players.map(p=><option key={p.id} value={p.id}>{p.name}{p.ambiguous?' · '+p.latestSeason.slice(2)+' · ID '+p.aliases.get(p.latestSeason):''} · {p.seasons.size} seizoen(en)</option>)}</select></label>
    </div>}
    {hasData&&!selected&&<div className="bs-empty"><h3>Kies een speelster</h3>{!reportMode&&<p>Bekijk slagstatistieken, meerjarige trends, pitchlocaties en spray charts.</p>}</div>}
    {selected&&<>
      <div className="bs-player-header"><div>{!reportMode&&<p className="eyebrow">Scoutingprofiel</p>}<h3>{selected.name}</h3><p>{currentRows.length} wedstrijden · {year==='all'?'Alle seizoenen':year.slice(2)}{phase?' · '+phase:''}</p></div>
        <div className="bs-kpis">{[['PA',total.pa],['AVG',fmt(total.avg)],['OBP',fmt(total.obp)],['SLG',fmt(total.slg)]].map(([label,value])=><div className="bs-kpi" key={label} data-stat={label}><span>{label}</span><strong>{value}</strong></div>)}</div>
      </div>
      {selected.ambiguous?<p role="status">Identiteit controleren: dezelfde naam komt meerdere keren in één seizoen voor, of de naam bij dit bron-ID wisselt. Deze profielen zijn niet automatisch samengevoegd.</p>:!reportMode&&selected.seasons.size>1&&<p>{selected.seasons.size} seizoenen gekoppeld op volledige naam, onafhankelijk van club en Boxscore-ID.</p>}
      <div className="bs-fields"><label>Seizoen <select className="bs-select" value={year} onChange={e=>{setYear(e.target.value);setCompare(false);setAgainst('all');setOpponent('all')}}><option value="all">Alle seizoenen</option>{seasons.map(y=><option key={y} value={y}>{y.slice(2)}</option>)}</select></label>
      <label>Fase <select className="bs-select" value={phase} onChange={e=>{setPhase(e.target.value);setAgainst('all');setOpponent('all')}}><option value="">Alle fases</option>{phases.map(p=><option key={p}>{p}</option>)}</select></label></div>
      {!reportMode&&<p>{currentRows.length} geïmporteerde wedstrijden in selectie. Een onvolledig seizoen is geen volledig jaartotaal.</p>}
      <Table headers={['PA','AB','H','BB','SO','HR','SB','AVG','OBP','SLG','K%','BB%']} rows={[[total.pa,total.ab,total.h,total.bb,total.so,total.hr,total.sb,fmt(total.avg),fmt(total.obp),fmt(total.slg),pct(total.so,total.pa),pct(total.bb,total.pa)]]}/>
      {!reportMode&&<PerformanceTrend trend={trend} year={year}/>}
      <div className="bs-section-header"><div>{!reportMode&&<p className="eyebrow orange">Wedstrijdanalyse</p>}<h3>{reportMode?'Kaarten':'Locatieanalyse'}</h3>{!reportMode&&<p>Geregistreerde pitchuitkomsten en indicatieve slaglocaties vanuit de opgeslagen Boxscore-data.</p>}</div><button className="secondary bs-button" disabled={loading} onClick={()=>loadLocations(player)}>{loading?'Laden…':reportMode?'Vernieuwen':'Locaties vernieuwen'}</button></div>
      {loading&&<p role="status">Pitch- en slaggegevens uit de opgeslagen wedstrijden laden…</p>}
      {activeLocations&&<>
        {activeLocations.errors.length>0&&<p role="alert" className="notice error">Niet alle seizoenen konden worden geladen: {activeLocations.errors.join('; ')}.</p>}
        {stale&&<p role="status">Er zijn nieuwe wedstrijden of nog niet geladen seizoenen. Vernieuw de locatiegegevens om alles mee te nemen.</p>}
        {!reportMode&&<label className="bs-check"><input type="checkbox" checked={compare} onChange={e=>{setCompare(e.target.checked);setAgainst('all');setOpponent('all')}}/> Kaarten per seizoen naast elkaar vergelijken</label>}
        <div className="bs-section-header"><div><h4>{reportMode?'Filters':'Pitch map & Spray chart'}</h4>{!reportMode&&<p>Dezelfde wedstrijdselectie geldt voor beide kaarten. In pitcherperspectief zie je de tegen jou geslagen ballen.</p>}</div><button className="secondary bs-button" onClick={()=>{clearAtBat();setAgainst('all');setOpponent('all');setHand('all');setCountFilter('all');setPitchFilter('all');setHitType('all');setHitResult('all')}}>Filters wissen</button></div>
        <div className="bs-fields">
          {!reportMode&&<label>Perspectief <select className="bs-select" value={role} onChange={e=>{setRole(e.target.value);setAgainst('all');setOpponent('all');setHand('all');setCountFilter('all');setPitchFilter('all');setHitType('all');setHitResult('all')}}><option value="batter">Als slagvrouw</option><option value="pitcher">Als pitcher</option></select></label>}
          <label>Tegenstander <select className="bs-select" value={activeOpponent} onChange={e=>{setOpponent(e.target.value);setAgainst('all')}}><option value="all">Alle tegenstanders</option>{teams.map(t=><option key={t}>{t}</option>)}</select></label>
          <label>{role==='batter'?'Pitcher against':'Batter against'} <select className="bs-select" value={activeAgainst} onChange={e=>setAgainst(e.target.value)}><option value="all">{role==='batter'?'Alle pitchers':'Alle slagvrouwen'}</option>{sortedAgainst.map(([id,item])=><option key={id} value={id}>{item.name} · {item.count} pitches</option>)}</select></label>
          <label>{role==='batter'?'Werphandigheid pitcher':'Slaghandigheid tegenstander'} <select className="bs-select" value={hand} onChange={e=>{setHand(e.target.value);setAgainst('all')}}><option value="all">Alle</option><option value="L">Linkshandig</option><option value="R">Rechtshandig</option><option value="S">Switch</option><option value="unknown">Onbekend</option></select></label>
          <label>Count vóór pitch <select className="bs-select" value={countFilter} onChange={e=>setCountFilter(e.target.value)}><option value="all">Alle counts</option>{Array.from({length:12},(_,i)=>Math.floor(i/3)+'-'+i%3).map(v=><option key={v}>{v}</option>)}<option value="unknown">Onbekend</option></select></label>
          {reportMode&&<label>Contacttype (spray) <select className="bs-select" value={hitType} onChange={e=>setHitType(e.target.value)}><option value="all">Alle contacttypes</option>{[...new Set([...Object.keys(contactTypeLabels),...hitEvents.map(p=>String(p.hittype??0))])].sort().map(k=><option key={k} value={k}>{contactTypeLabel(k)}</option>)}</select></label>}
        </div>
        {!reportMode&&<p>Gedeelde filters hierboven gelden voor beide kaarten; hieronder zijn uitkomstfilters per kaart.</p>}
        <div className={compare?"bs-maps":"bs-maps bs-side-by-side"}>
          <div className="bs-map-section">{!reportMode&&<h4>Pitch map</h4>}
            {!reportMode&&<div className="bs-fields"><label>Pitchresultaat <select className="bs-select" value={pitchFilter} onChange={e=>setPitchFilter(e.target.value)}><option value="all">Alle pitches</option>{Object.keys(pitchOutcomeColors).map(k=><option key={k}>{k}</option>)}</select></label></div>}
            <div className="bs-map-grid">{chartYears.map(y=><PitchMap key={role+'-'+y} plays={atBatFor(y)?atBatFor(y).pitches.filter(p=>pitchFilter==='all'||pitchOutcome(p)===pitchFilter):bySeason(pitchFiltered,y)} atBat={atBatFor(y)} onClearAtBat={()=>{clearAtBat();setPitchFilter('all')}} domain={domain} role={role} pitchFilter={pitchFilter} onPitchFilter={setPitchFilter} compact={reportMode} title={y==='all'?'Alle seizoenen':y.slice(2)}/>)}</div>
          </div>
          <div className="bs-map-section">{!reportMode&&<h4>Spray chart</h4>}
            {!reportMode&&<div className="bs-fields"><label>Contacttype <select className="bs-select" value={hitType} onChange={e=>setHitType(e.target.value)}><option value="all">Alle contacttypes</option>{[...new Set([...Object.keys(contactTypeLabels),...hitEvents.map(p=>String(p.hittype??0))])].sort().map(k=><option key={k} value={k}>{contactTypeLabel(k)}</option>)}</select></label>
            <label>Slagresultaat <select className="bs-select" value={hitResult} onChange={e=>setHitResult(e.target.value)}><option value="all">Alle resultaten</option>{Object.keys(hitColors).map(k=><option key={k}>{k}</option>)}</select></label></div>}
            <div className="bs-map-grid">{chartYears.map(y=><SprayMap key={role+'-'+y} plays={bySeason(hitFiltered,y)} role={role} hitResult={hitResult} onHitResult={value=>{clearAtBat();setHitResult(value)}} selectedHit={activeAtBat?.key||null} onSelectHit={selectContact} compact={reportMode} title={y==='all'?'Alle seizoenen':y.slice(2)}/>)}</div>
          </div>
        </div>
        {!reportMode&&<><h4>Locatietrends per jaar</h4>
        <p>Slagrichting is gebaseerd op geregistreerde acties met bekende richting en afstand. Richtingszones: links &lt; −15, midden −15 t/m +15, rechts &gt; +15. Pitchcodes worden hieronder uitsluitend als technische brondata getoond; ze geven geen betrouwbare echte werplocaties aan.</p>
        <details><summary>Technische brondata en datadekking</summary><Table headers={['Seizoen','Pitchcodes bekend / totaal','Gem. hoogtecode','Gem. horizontale code','Contact bekend / totaal','Links','Midden','Rechts','Gem. bronafstand','Gem. launch (>0)']} rows={coverage.map(t=>{const average=(a,k)=>a.length?(a.reduce((s,p)=>s+Number(p[k]),0)/a.length).toFixed(1):'—';return activeLocations.byYear[t.y]?[t.y.slice(2),t.pl.length+' / '+t.p.length,average(t.pl,'pitchheight'),average(t.pl,'pitchoutside'),t.hl.length+' / '+t.h.length,pct(t.hl.filter(p=>Number(p.hitpull)<-15).length,t.hl.length),pct(t.hl.filter(p=>Math.abs(Number(p.hitpull))<=15).length,t.hl.length),pct(t.hl.filter(p=>Number(p.hitpull)>15).length,t.hl.length),average(t.hl,'hitdistance'),average(t.launch,'hitlaunch')]:[t.y.slice(2),activeLocations.errors.some(e=>e.startsWith(t.y.slice(2)+':'))?'Niet geladen':'Geen data',...Array(8).fill('—')]})}/></details>
        <Table headers={['Seizoen','Contactacties',role==='pitcher'?'AVG tegen':'AVG', 'Grondbal','Line drive','Fly ball','Pop-up','Overig/onbekend']} rows={coverage.map(t=>{
          if(!activeLocations.byYear[t.y])return [t.y.slice(2),'Geen data',...Array(6).fill('—')]
          const unrestricted=role==='batter'&&activeOpponent==='all'&&activeAgainst==='all'&&hand==='all'&&countFilter==='all'
          const seasonStats=unrestricted?trend.find(s=>s.year===t.y)?.stats:eventBatting(bySeason(matchup,t.y))
          return [t.y.slice(2),t.h.length,<div className="bs-contact-cell"><strong>{fmt(seasonStats?.avg)}</strong><small>{seasonStats?.h??0}/{seasonStats?.ab??0} H/AB</small></div>,...[1,2,3,4].map(k=><ContactCell plays={t.h.filter(p=>Number(p.hittype)===k)} total={t.h.length}/>),<ContactCell plays={t.h.filter(p=>![1,2,3,4].includes(Number(p.hittype)))} total={t.h.length}/>]
        })}/>
        <p className="bs-subtle">AVG per seizoen betreft de gekozen fase en gedeelde tegenstander-, pitcher-, hand- en countfilters, zonder beperking op contacttype of slagresultaat. Per contacttype: aandeel van de getoonde contactacties, plus AVG (H/AB). Sacrifices tellen niet mee als AB; bij nul AB staat een streepje.</p></>}
      </>}
      {reportMode&&<MatchReport key={player+'|'+year+'|'+phase} rows={currentRows} events={bySeason(matchup,year)} firstPitchEvents={bySeason(firstPitchMatchup,year)} stealAttempts={stealAttempts} stealFrequencyGames={stealFrequencyGames} stealLoaded={stealLoaded} loaded={!!activeLocations} complete={!!activeLocations&&!stale&&!activeLocations.errors.length} matchupLabel={[year==='all'?'Alle seizoenen':year.slice(2),phase||'Alle fases',activeOpponent||'Alle tegenstanders',activeAgainst==='all'?'Alle pitchers':againstOptions.get(activeAgainst)?.name,hand==='all'?'Alle werphanden':hand,countFilter==='all'?'Alle counts':countFilter].join(' · ')}/>}
      {!reportMode&&<><h4>Wedstrijden in selectie</h4>
      <Table headers={['Seizoen','Datum','Wedstrijd','PA','H','BB','SO','HR','Pitches gegooid','']} rows={[...currentRows].sort((a,b)=>String(b.game.game_date).localeCompare(String(a.game.game_date))).map(p=>[p.season.slice(2),p.game.game_date?.slice(0,10),p.game.home_team+' – '+p.game.away_team,p.stats.pa,p.stats.h,p.stats.bb,p.stats.so,p.stats.hr,p.stats.pitch_pitches,<button disabled={busy} onClick={()=>onOpenGame(p.game.game_id,p.season,Number(p.id))} >Play-by-play</button>])}/></>}
    </>}
  </>
}
