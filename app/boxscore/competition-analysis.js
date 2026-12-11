'use client'

import {numericColumn} from '../../lib/ui-layout.mjs'

import {useEffect,useMemo,useRef,useState} from 'react'
import {competitionSummary,formatIP} from '../../lib/boxscore-competition.mjs'

const fmt=v=>v==null?'—':Number(v).toFixed(3).replace(/^0/,'')
const dec=v=>v==null?'—':Number(v).toFixed(2)
const pct=v=>v==null?'—':(100*v).toFixed(1)+'%'
const show=v=>v==null?'—':v
const col=(label,key,format=show)=>({label,key,format})
const person=[col('Speelster','name'),col('Team','team')]
const record=[col('W','wins'),col('L','losses'),col('Gelijk','ties'),col('W%','winRate',pct)]
const batting=[col('PA','pa'),col('AB','ab'),col('H','h'),col('AVG','avg',fmt),col('OBP','obp',fmt),col('SLG','slg',fmt),col('OPS','ops',fmt),col('HR','hr'),col('BB%','bbRate',pct),col('K%','kRate',pct)]
const pitching=[col('IP','pitch_outs',formatIP),col('BF','pitch_bf'),col('ERA','era',dec),col('WHIP','whip',dec),col('SO','pitch_so'),col('BB','pitch_bb'),col('H','pitch_h'),col('HR','pitch_hr'),col('K%','pitchKRate',pct),col('BB%','pitchBBRate',pct),col('Strike%','strikeRate',pct),col('Pitches','pitch_pitches'),col('WP','pitch_wp')]
const catching=[col('SB tegen','field_sba'),col('CS','field_csb'),col('Pogingen','catchAttempts'),col('CS%','csRate',pct),col('PB','field_pb')]
const running=[col('SB','sb'),col('CS','cs'),col('Pogingen','attempts'),col('SB%','sbRate',pct)]
const titles={teams:'Teamanalyse',pitchers:'Pitchers',catchers:'Catchers',runners:'Loopspel'}
const descriptions={teams:'Vergelijk ploegen en open het profiel van een tegenstander.',pitchers:'Vergelijk werpsters op officiële pitchingstatistieken.',catchers:'Wie staat steals toe en wie stopt het loopspel?',runners:'Welke speelsters stelen vaak en met welk succes?'}

function StatTable({columns,rows,defaultSort='name',descending=false,onSelect}){
  const [sort,setSort]=useState({key:defaultSort,desc:descending})
  const sorted=[...rows].sort((a,b)=>{
    const x=a[sort.key],y=b[sort.key]
    if(x==null&&y==null)return String(a.name).localeCompare(String(b.name),'nl')
    if(x==null)return 1;if(y==null)return -1
    const cmp=typeof x==='number'&&typeof y==='number'?x-y:String(x).localeCompare(String(y),'nl')
    return (sort.desc?-cmp:cmp)||String(a.name).localeCompare(String(b.name),'nl')
  })
  const numericKeys=new Set(columns.filter(c=>numericColumn(rows,c.key)).map(c=>c.key))
  if(!sorted.length)return <div className="bs-empty"><h3>Geen resultaten</h3><p>Pas de filters of de minimumsteekproef aan.</p></div>
  return <div className="bs-table-wrap"><table className="bs-table bs-leaderboard"><thead><tr>{columns.map(c=><th key={c.key} scope="col" className={numericKeys.has(c.key)?'bs-number':undefined} aria-sort={sort.key===c.key?(sort.desc?'descending':'ascending'):'none'}><button type="button" className="bs-sort" onClick={()=>setSort({key:c.key,desc:sort.key===c.key?!sort.desc:typeof sorted[0]?.[c.key]==='number'})}>{c.label}{sort.key===c.key?(sort.desc?' ↓':' ↑'):''}</button></th>)}</tr></thead><tbody>{sorted.map(r=><tr key={r.key||r.name}>{columns.map(c=><td key={c.key} className={numericKeys.has(c.key)?'bs-number':undefined}>{c.key==='name'&&onSelect?<button className="bs-team-link" onClick={()=>onSelect(r.name)}>{r.name}</button>:c.format(r[c.key])}</td>)}</tr>)}</tbody></table></div>
}
function KPI({items}){
  return <div className="bs-player-header"><div className="bs-kpis">{items.map(([label,value])=><div className="bs-kpi" key={label}><span>{label}</span><strong>{value}</strong></div>)}</div></div>
}
function Heading({title,description}){return <div className="bs-section-header"><div><h3>{title}</h3>{description&&<p>{description}</p>}</div></div>}

export default function CompetitionAnalysis({view,seasons,allStates,api,onOpenGame,busy}){
  const active=Object.hasOwn(titles,view)
  const [year,setYear]=useState('sb2026'),[phase,setPhase]=useState('Reguliere Competitie'),[team,setTeam]=useState('')
  const [minimum,setMinimum]=useState(0),[revision,setRevision]=useState(0)
  const [loaded,setLoaded]=useState(null),[loading,setLoading]=useState(false),[error,setError]=useState(''),[progress,setProgress]=useState(0)
  const cache=useRef(new Map()),apiRef=useRef(api)
  apiRef.current=api
  const meta=allStates[year]
  const expected=meta?.imported?.length||0
  const fingerprint=(meta?.imported||[]).map(g=>g.game_id+':'+g.imported_at).sort().join(',')
  const key=year+'|'+fingerprint
  const sourceReady=Boolean(meta)
  useEffect(()=>{
    if(!active||!sourceReady)return
    let cancelled=false
    const cached=cache.current.get(key)
    if(cached){setLoaded({key,games:cached});setError('');setLoading(false);return}
    if(!expected){setLoaded({key,games:[]});setError('');setLoading(false);return}
    setLoaded(null);setError('');setLoading(true);setProgress(0)
    async function load(){
      const games=[],seen=new Set()
      try{
        let offset=0
        while(offset!==null){
          const res=await apiRef.current(null,null,year,null,offset)
          if(cancelled)return
          if(res.competition!==year||!Array.isArray(res.games)||!(res.nextOffset===null||res.nextOffset===offset+20))throw Error('Ongeldige analyse-respons.')
          for(const g of res.games){
            if(seen.has(g.game_id))throw Error('Wedstrijd dubbel geladen. Vernieuw de gegevens.')
            seen.add(g.game_id);games.push(g)
          }
          setProgress(games.length)
          offset=res.nextOffset
          if(games.length>expected)throw Error('Er zijn nieuwe wedstrijden opgeslagen. Vernieuw eerst de gegevens bovenaan.')
        }
        if(games.length!==expected)throw Error('Niet alle opgeslagen wedstrijden geladen. Vernieuw de gegevens bovenaan.')
        cache.current.set(key,games)
        setLoaded({key,games})
      }catch(e){if(!cancelled)setError(e.message||'Analyse laden mislukt.')}
      finally{if(!cancelled)setLoading(false)}
    }
    void load()
    return()=>{cancelled=true}
  },[active,sourceReady,key,year,expected,revision])
  const games=loaded?.key===key?loaded.games:[]
  const phases=[...new Set(games.map(g=>g.phase).filter(Boolean))].sort()
  const activePhase=phases.includes(phase)?phase:''
  const filtered=games.filter(g=>!activePhase||g.phase===activePhase)
  const teams=[...new Set(filtered.flatMap(g=>[g.home_team,g.away_team]).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'nl'))
  const activeTeam=teams.includes(team)?team:''
  const league=useMemo(()=>competitionSummary(games,activePhase),[games,activePhase])
  const selected=useMemo(()=>activeTeam?competitionSummary(games,activePhase,activeTeam):league,[games,activePhase,activeTeam,league])
  const t=activeTeam?selected.teams[0]:null
  const pitchers=selected.players.filter(p=>p.pitchGames>0)
  const catchers=selected.players.filter(p=>p.catchGames>0)
  const runners=selected.players.filter(p=>p.attempts>0)
  const teamColumns=[col('Team','name'),col('G','games'),...record,col('Runs','rf'),col('Tegen','ra'),col('+/-','runDiff'),col('R/G','rpg',dec),col('AVG','avg',fmt),col('OBP','obp',fmt),col('OPS','ops',fmt),col('ERA','era',dec),col('WHIP','whip',dec),col('SB','sb'),col('CS','cs'),col('SB tegen','field_sba'),col('CS% catcher','csRate',pct),col('Errors','field_e'),col('FLD%','fieldPct',pct)]
  const pitcherColumns=[...person,col('G als P','pitchGames'),...pitching]
  const catcherColumns=[...person,col('G als C','catchGames'),...catching]
  const runnerColumns=[...person,col('G','games'),col('PA','pa'),col('OBP','obp',fmt),...running]
  const phaseSchedule=(meta?.schedule||[]).filter(g=>!activePhase||g.phase===activePhase)
  const coverageGames=filtered.filter(g=>!activeTeam||g.home_team===activeTeam||g.away_team===activeTeam)
  const coverageSchedule=phaseSchedule.filter(g=>!activeTeam||g.home_team===activeTeam||g.away_team===activeTeam)
  const minLabel=view==='pitchers'?'Minimum innings':view==='catchers'||view==='runners'?'Minimum pogingen':''
  const minOptions=view==='pitchers'?[0,5,10,20,40]:[0,5,10,20,40]
  const min=view==='teams'?0:minimum
  return <>
    <div className="bs-section-header"><div><p className="eyebrow orange">Competitiescouting</p><h2>{titles[view]||'Competitie'}</h2><p>{descriptions[view]}</p></div><button className="secondary bs-button" disabled={loading||!sourceReady} onClick={()=>{cache.current.delete(key);setRevision(n=>n+1)}}>Analyse vernieuwen</button></div>
    <div className="bs-fields">
      <label>Seizoen<select className="bs-select" value={year} onChange={e=>{setYear(e.target.value);setPhase('Reguliere Competitie');setTeam('');setMinimum(0)}}>{seasons.map(y=><option key={y} value={y}>{y.slice(2)} · {allStates[y]?.imported?.length||0} wedstrijden</option>)}</select></label>
      <label>Competitiefase<select className="bs-select" value={activePhase} onChange={e=>{setPhase(e.target.value);setTeam('')}}><option value="">Alle fases</option>{phases.map(p=><option key={p}>{p}</option>)}</select></label>
      <label>Team<select className="bs-select" value={activeTeam} onChange={e=>setTeam(e.target.value)}><option value="">Alle teams</option>{teams.map(t=><option key={t}>{t}</option>)}</select></label>
      {minLabel&&<label>{minLabel}<select className="bs-select" value={min} onChange={e=>setMinimum(Number(e.target.value))}>{minOptions.map(n=><option value={n} key={n}>{n===0?'Geen minimum':n}</option>)}</select></label>}
    </div>
    {!sourceReady?<p>Laad eerst de opgeslagen wedstrijdgegevens.</p>:loading?<div className="bs-empty"><h3>Competitiegegevens laden</h3><p>{progress} / {expected} wedstrijden verwerkt</p><progress className="bs-progress" value={progress} max={Math.max(1,expected)}/></div>:error?<p role="alert" className="notice error">{error}</p>:!games.length?<div className="bs-empty"><h3>Geen wedstrijden opgeslagen</h3><p>Kies een ander seizoen of importeer wedstrijden.</p></div>:<>
      <p className="bs-subtle"><strong>{coverageGames.length} / {coverageSchedule.length||'onbekend'}</strong> afgeronde wedstrijden opgeslagen binnen selectie. {activePhase||'Alle competitiefases'} · alleen beschikbare data. Verschillende competitieniveaus zijn niet automatisch vergelijkbaar.</p>
      {view==='teams'&&<>
        <Heading title="Competitieoverzicht" description="Klik op een team voor een volledig scoutingprofiel. Klik op een kolomtitel om te sorteren."/>
        <StatTable key="team-table" columns={teamColumns} rows={league.teams} defaultSort="winRate" descending onSelect={setTeam}/>
        {t&&<>
          <Heading title={t.name}/>
          <KPI items={[[ 'AVG',fmt(t.avg)],['OPS',fmt(t.ops)],['ERA',dec(t.era)],['W-L',t.wins+'-'+t.losses]]}/>
          <Heading title="Tegen welke teams presteren ze goed?" description="Eigen resultaten en statistieken per tegenstander."/>
          <StatTable key="opponents" columns={[col('Tegenstander','name'),col('G','games'),...record,col('Runs','rf'),col('Tegen','ra'),col('AVG','avg',fmt),col('OPS','ops',fmt),col('ERA','era',dec),...running,...catching]} rows={selected.opponents} defaultSort="games" descending/>
          <Heading title="Slagvrouwen" description="Batting, power en discipline; alle speelsters met minimaal één PA."/>
          <StatTable key="team-batters" columns={[col('Speelster','name'),col('G','games'),...batting,...running]} rows={selected.players.filter(p=>p.pa>0)} defaultSort="pa" descending/>
          <Heading title="Pitchingstaff"/><StatTable key="team-pitchers" columns={pitcherColumns} rows={pitchers} defaultSort="pitch_outs" descending/>
          <Heading title="Catchers"/><StatTable key="team-catchers" columns={catcherColumns} rows={catchers} defaultSort="catchAttempts" descending/>
          <Heading title="Verdediging" description="Putouts, assists, errors en fielding percentage over alle posities."/>
          <StatTable key="fielders" columns={[col('Speelster','name'),col('G','games'),col('PO','field_po'),col('A','field_a'),col('E','field_e'),col('FLD%','fieldPct',pct)]} rows={selected.players.filter(p=>p.field_po+p.field_a+p.field_e>0)} defaultSort="field_e" descending/>
          <Heading title="Wedstrijden"/>
          <div className="bs-table-wrap"><table className="bs-table"><thead><tr>{['Datum','Wedstrijd','Uitslag','Fase',''].map((h,i)=><th key={i}>{h}</th>)}</tr></thead><tbody>{[...coverageGames].sort((a,b)=>String(b.game_date).localeCompare(String(a.game_date))).map(g=><tr key={g.game_id}><td>{String(g.game_date||'').slice(0,10)}</td><td>{g.home_team} – {g.away_team}</td><td>{g.home_runs} – {g.away_runs}</td><td>{g.phase}</td><td><button disabled={busy} onClick={()=>onOpenGame(g.game_id,year)}>Open</button></td></tr>)}</tbody></table></div>
        </>}
      </>}
      {view==='pitchers'&&<>
        <Heading title="Pitching leaderboard" description="ERA per 7 innings. WHIP = hits + walks per inning. IP wordt opgeteld in outs, niet als decimaal."/>
        <StatTable key="pitchers" columns={pitcherColumns} rows={pitchers.filter(p=>p.pitch_outs>=min*3)} defaultSort="pitch_outs" descending/>
      </>}
      {view==='catchers'&&<>
        <Heading title="Catcher leaderboard" description="CS% = caught stealing / (stolen bases toegestaan + caught stealing). G als C = wedstrijden waarin de speelster als catcher staat geregistreerd, ook invalbeurten."/>
        <StatTable key="catchers" columns={catcherColumns} rows={catchers.filter(p=>p.catchAttempts>=min)} defaultSort="catchAttempts" descending/>
        <p>Bron: officiële catcherregels (field_sba, field_csb en field_pb), niet afgeleid uit de startopstelling. Een CS is een resultaat van de verdediging; het percentage meet niet uitsluitend de armkwaliteit van de catcher. Geen catcher-innings in de bron: geen inningsratio's.</p>
      </>}
      {view==='runners'&&<>
        <Heading title="Loopspel per team"/><StatTable key="team-runners" columns={[col('Team','name'),col('G','games'),...running]} rows={selected.teams} defaultSort="sb" descending/>
        <Heading title="Baserunning leaderboard" description="SB% = geslaagde steals / alle officiële stealpogingen. Pickoffs zonder CS staan hier niet als stealpoging."/>
        <StatTable key="runners" columns={runnerColumns} rows={runners.filter(p=>p.attempts>=min)} defaultSort="sb" descending/>
      </>}
      <p className="bs-subtle">Alle getallen worden uit de opgeslagen boxscores herberekend. Een streepje betekent dat de noemer ontbreekt of nul is. Gebruik de minimumfilter om percentages bij kleine steekproeven te beoordelen.</p>
    </>}
  </>
}
