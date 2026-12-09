'use client'

import { useEffect, useState, useRef } from 'react'
import { supabase } from '../../lib/supabase'
import PlayerAnalysis from './player-analysis'
import CompetitionAnalysis from './competition-analysis'
import ScoutingExport from './scouting-export'
import './boxscore.css'

const SEASONS=[2024,2025,2026,2027].map(y=>'sb'+y)
const analysisViews=['teams','pitchers','catchers','runners']

const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms))
function Table({headers,rows}) {return <div className="bs-table-wrap"><table className="bs-table"><thead><tr>{headers.map((h,i)=><th scope="col" key={i}>{h}</th>)}</tr></thead><tbody>{rows.map((r,i)=><tr key={i}>{r.map((v,j)=><td key={j}>{v}</td>)}</tr>)}</tbody></table></div>}
function NavIcon({name}) {
  const paths={report:<><rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V2h6v2M8 9h8M8 13h8M8 17h5"/></>,teams:<><circle cx="9" cy="8" r="3"/><path d="M3 19v-2a6 6 0 0 1 12 0v2M16 5a3 3 0 0 1 0 6m2 3a5 5 0 0 1 3 5"/></>,pitchers:<><circle cx="12" cy="12" r="9"/><path d="M5 6c5 3 5 9 0 12M19 6c-5 3-5 9 0 12"/></>,catchers:<><path d="M12 3 3 7v5c0 5 4 8 9 10 5-2 9-5 9-10V7zM8 12l3 3 5-5"/></>,runners:<><path d="M3 18h6l4-7 3 4h5M7 6l5 2 4-2m-5 5-5 2H3"/><circle cx="14" cy="3" r="1.5"/></>,scouting:<><path d="M3 19V5M3 19h18"/><path d="m6 15 4-5 4 3 6-7"/><path d="M16 6h4v4"/></>,games:<><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 11h18M8 15h2m4 0h2"/></>,import:<><path d="M12 3v12m-5-5 5 5 5-5"/><path d="M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4"/></>}
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name]}</svg>
}

export default function BoxscorePage() {
  const [view,setView]=useState('scouting')
  const [competition,setCompetition]=useState('sb2026')
  const [allStates,setAllStates]=useState({})
  const state=allStates[competition]||null
  const [busy,setBusy]=useState(false)
  const [status,setStatus]=useState('')
  const [error,setError]=useState('')
  const [team,setTeam]=useState('')
  const [phase,setPhase]=useState('')
  const [detailPlayer,setDetailPlayer]=useState(null)
  const [detail,setDetail]=useState(null)
  const [limit,setLimit]=useState(3)
  const [consent,setConsent]=useState(false)
  const stop=useRef(false), running=useRef(false), nextFetch=useRef(0)
  async function api(body=null, game=null, season=competition, playerId=null, analysisOffset=null) {
    const {data}=await supabase.auth.getSession()
    if(!data?.session?.access_token) throw new Error('Log eerst in op MijnOG op deze preview.')
    const url='/api/boxscore/import?competition='+season+(game?'&game='+game:'')+(playerId?'&player='+playerId:'')+(analysisOffset!==null?'&analysis=competition&offset='+analysisOffset:'')
    const response=await fetch(url,{method:body?'POST':'GET',cache:'no-store',headers:{Authorization:'Bearer '+data.session.access_token,...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify({...body,competition:season})}:{}),signal:AbortSignal.timeout(48000)})
    const result=await response.json()
    if(!response.ok) throw Object.assign(new Error(result.error||'HTTP '+response.status),{status:response.status})
    return result
  }
  async function task(fn) {
    if(running.current)return
    running.current=true;setBusy(true);setError('');setStatus('');stop.current=false
    try{await fn()}catch(e){setError(e.message||'Actie mislukt.')}
    finally{setBusy(false);running.current=false}
  }
  async function refresh() {
    const results=await Promise.allSettled(SEASONS.map(season=>api(null,null,season)))
    const loaded={},failed=[]
    results.forEach((result,i)=>{if(result.status==='fulfilled')loaded[SEASONS[i]]=result.value;else failed.push(SEASONS[i].slice(2)+': '+(result.reason?.message||'Onbekende fout'))})
    setAllStates(old=>({...old,...loaded}))
    if(failed.length)throw new Error('Niet alle seizoenen geladen: '+failed.join('; '))
  }
  async function openGame(gameId,season,playerId=null){await task(async()=>{const result=await api(null,gameId,season);setDetailPlayer(playerId);setDetail(result);setView('games')})}
  async function sourceAction(body){
    // Pace from completion, not browser request start. The database gate remains authoritative.
    for(let attempt=0;attempt<3;attempt++){
      await delay(Math.max(0,nextFetch.current-Date.now()))
      if(stop.current)return null
      try{return await api(body)}catch(e){
        // Retry only our own database gate rejection, never an upstream Boxscore failure.
        if(e.status!==429||!e.message.startsWith('Wacht minimaal vijf seconden tussen Boxscore-verzoeken.')||attempt===2)throw e
        setStatus('Boxscore-limiet bereikt. Automatisch opnieuw proberen…')
      }finally{nextFetch.current=Date.now()+5500}
    }
  }
  const schedule=state?.schedule||[]
  const imported=state?.imported||[]
  const importedIds=new Set(imported.map(g=>g.game_id))
  const matches=g=>(!team||g.home_team===team||g.away_team===team)&&(!phase||g.phase===phase)
  const teams=[...new Set(schedule.flatMap(g=>[g.home_team,g.away_team]).filter(Boolean))].sort()
  const phases=[...new Set(schedule.map(g=>g.phase).filter(Boolean))].sort()
  const pending=schedule.filter(g=>matches(g)&&!importedIds.has(g.game_id))
  const visible=imported.filter(matches)
  async function loadSchedule(){await task(async()=>{if(!consent)throw new Error('Bevestig eerst toegestaan API-gebruik.');const res=await sourceAction({action:'schedule'});if(!res){setStatus('Import gestopt.');return}await refresh();setStatus('Wedstrijdschema opgeslagen.')})}
  async function runImport(){
    await task(async()=>{
      if(!consent)throw new Error('Bevestig eerst toegestaan API-gebruik.')
      const queue=pending.slice(0,limit)
      let count=0
      for(const g of queue){
        if(stop.current)break
        setStatus('Import '+(count+1)+' / '+queue.length+' — '+g.home_team+' / '+g.away_team)
        const res=await sourceAction({action:'import',gameId:g.game_id})
        if(!res)break
        setAllStates(old=>({...old,[competition]:{...old[competition],imported:[...(old[competition]?.imported||[]).filter(x=>x.game_id!==res.game.game_id),res.game]}}))
        count++
      }
      setStatus(count+' wedstrijd(en) verwerkt. '+(stop.current?'Import gestopt.':'Klaar.'))
    })
  }
  const detailPlays=(detail?.plays||[]).filter(p=>detailPlayer==null||Number(p.batterid)===detailPlayer||Number(p.pitcherid)===detailPlayer)
  useEffect(()=>{void task(()=>refresh())},[])
  useEffect(()=>{if(view==='games'&&detail)document.getElementById('bs-game-detail')?.scrollIntoView({block:'start',behavior:'smooth'})},[view,detail])
  function chooseSeason(value){setCompetition(value);setTeam('');setPhase('');setDetail(null)}
  const seasonField=<label>Seizoen<select className="bs-select" disabled={busy} value={competition} onChange={e=>chooseSeason(e.target.value)}>{SEASONS.map(y=><option key={y} value={y}>{y.slice(2)}</option>)}</select></label>
  const teamField=<label>Team<select className="bs-select" value={team} disabled={busy} onChange={e=>{setTeam(e.target.value);setDetail(null)}}><option value="">Alle teams</option>{teams.map(t=><option key={t}>{t}</option>)}</select></label>
  const phaseField=<label>Fase<select className="bs-select" value={phase} disabled={busy} onChange={e=>{setPhase(e.target.value);setDetail(null)}}><option value="">Alle fases</option>{phases.map(t=><option key={t}>{t}</option>)}</select></label>
  const savedGames=Object.values(allStates).reduce((n,s)=>n+(s.imported?.length||0),0)

  return <main className="bs-shell">
    <header className="topbar bs-topbar">
      <a className="brand-lockup" href="/"><img className="brand-logo" src="/og-logo.png" alt="Onze Gezellen"/><span className="brand-name">Mijn OG</span></a>
      <a className="bs-back" href="/">← Terug naar Mijn OG</a>
    </header>
    <div className="bs-content">
      <div className="bs-heading">
        <div><p className="eyebrow orange">Coaching · Boxscore</p><h1>Scouting</h1><p>Wedstrijddata, speelsterontwikkeling en locatieanalyse · {savedGames} opgeslagen wedstrijden</p></div>
        <button className="secondary bs-button" disabled={busy} onClick={()=>task(()=>refresh())}>{busy?'Bezig…':'Gegevens vernieuwen'}</button>
      </div>
      <nav className="bs-nav" aria-label="Boxscore navigatie">
        {[['scouting','Speelsters'],['report','Wedstrijdvoorbereiding'],['teams','Teams'],['pitchers','Pitchers'],['catchers','Catchers'],['runners','Loopspel'],['games','Wedstrijden'],['import','Importbeheer']].map(([key,label])=><button key={key} type="button" aria-current={view===key?'page':undefined} onClick={()=>setView(key)}><NavIcon name={key}/>{label}</button>)}
      </nav>
      {(busy||status||error)&&<div className="bs-notices">
        {busy&&<p className="subtle-loading" role="status">{status||'Gegevens laden…'}</p>}
        {!busy&&status&&<p className="notice success" role="status">{status}</p>}
        {error&&<p className="notice error" role="alert">{error}</p>}
        {busy&&view!=='import'&&<button className="secondary bs-button" onClick={()=>{stop.current=true;setStatus('Stop na huidige actie…')}}>Stop lopende actie</button>}
      </div>}
      <section className="bs-panel" hidden={view!=='scouting'}><PlayerAnalysis seasons={SEASONS} allStates={allStates} api={api} onOpenGame={openGame} busy={busy}/></section>
      <section className="bs-panel bs-prep" hidden={view!=='report'}>{view==='report'&&<ScoutingExport seasons={SEASONS} allStates={allStates} api={api} busy={busy}/>}<PlayerAnalysis reportMode seasons={SEASONS} allStates={allStates} api={api} onOpenGame={openGame} busy={busy}/></section>
      <section className="bs-panel" hidden={!analysisViews.includes(view)}><CompetitionAnalysis view={view} seasons={SEASONS} allStates={allStates} api={api} onOpenGame={openGame} busy={busy}/></section>
      <section className="bs-panel" hidden={view!=='import'}>
        <div className="bs-section-header"><div><p className="eyebrow orange">Databeheer</p><h2>Wedstrijden importeren</h2><p>Alleen voor beheerders. Boxscore-data blijft gescheiden van iScore.</p></div></div>
        <div className="bs-coverage" aria-label="Datadekking per seizoen">{SEASONS.map(y=>{const s=allStates[y],n=s?.imported?.length||0,total=s?.schedule?.length||0;return <div className="bs-season" key={y}><strong>{y.slice(2)}</strong><span>{s?n+' / '+total+' wedstrijden':'Niet geladen'}</span><progress className="bs-progress" aria-label={'Dekking '+y.slice(2)} max={Math.max(1,total)} value={Math.min(n,Math.max(1,total))}/><small>{total?Math.round(n/total*100)+'% geïmporteerd':s?'Geen schema':'Gegevens vernieuwen'}</small></div>})}</div>
        <div className="bs-fields">{seasonField}</div>
        <label className="bs-check"><input type="checkbox" checked={consent} disabled={busy} onChange={e=>setConsent(e.target.checked)}/> Ik heb gecontroleerd dat geautomatiseerd ophalen en bewaren volgens de voorwaarden van de bron is toegestaan.</label>
        <div className="bs-actions"><button className="secondary bs-button" disabled={busy||!consent} onClick={loadSchedule}>Wedstrijdschema ophalen</button></div>
        {state&&<>
          <div className="bs-coverage">
            <div className="bs-season"><span>Opgeslagen</span><strong>{importedIds.size}</strong><small>wedstrijden</small></div>
            <div className="bs-season"><span>Afgerond in bron</span><strong>{schedule.length}</strong><small>{state.scheduledTotal} gepland</small></div>
            <div className="bs-season"><span>Pitchdata</span><strong>{imported.reduce((n,g)=>n+g.pitch_count,0)}</strong><small>pitches</small></div>
            <div className="bs-season"><span>In selectie</span><strong>{pending.length}</strong><small>nog te importeren</small></div>
          </div>
          <progress className="bs-progress" aria-label="Importvoortgang" value={schedule.filter(g=>importedIds.has(g.game_id)).length} max={Math.max(1,schedule.length)}/>
          <div className="bs-fields">{teamField}{phaseField}<label>Aantal per run<select className="bs-select" value={limit} disabled={busy} onChange={e=>setLimit(Number(e.target.value))}>{[1,3,10,25,200].map(x=><option key={x} value={x}>{x===200?'Max. 200':x}</option>)}</select></label></div>
          <div className="bs-actions"><button className="primary bs-button" disabled={busy||!pending.length||!consent} onClick={runImport}>Start / hervat import</button>
          {busy&&<button className="secondary bs-button" onClick={()=>{stop.current=true;setStatus('Stop na huidige wedstrijd…')}}>Stop import</button>}</div>
          <p>Laat dit tabblad open. Na elk verzoek wacht de import minimaal 5,5 seconden. Bij een tijdelijke interne limiet probeert hij automatisch opnieuw. Bij andere fouten stopt de import; opgeslagen wedstrijden blijven behouden.</p>
        </>}
      </section>
      <section className="bs-panel" hidden={view!=='games'}>
        <div className="bs-section-header"><div><p className="eyebrow orange">Wedstrijdarchief</p><h2>Wedstrijden</h2><p>Open een opgeslagen wedstrijd voor de volledige play-by-play.</p></div><span className="type-chip">{visible.length} wedstrijden</span></div>
        <div className="bs-fields">{seasonField}{teamField}{phaseField}</div>
        {detail&&<div className="bs-map-section bs-detail-top" id="bs-game-detail">
          <div className="bs-section-header"><div><p className="eyebrow orange">Wedstrijddetail</p><h3>{detail.game.home_team} – {detail.game.away_team}</h3><p>{detail.game.competition?.slice(2)} · {detail.game.game_date} · {detail.game.home_runs}–{detail.game.away_runs}</p></div><button className="secondary bs-button" onClick={()=>setDetail(null)}>Sluiten</button></div>
          <Table headers={['Speelster','Team','PA','H','BB','SO','HR','Pitches']} rows={detail.game.players.filter(p=>detailPlayer==null||Number(p.id)===detailPlayer).map(p=>[p.name,p.team,p.stats.pa,p.stats.h,p.stats.bb,p.stats.so,p.stats.hr,p.stats.pitch_pitches])}/>
          <h4>Play-by-play · {detailPlays.length} acties</h4>
          <p>Pitchhoogte en pitchoutside zijn originele scorecodes, nog niet gekalibreerd als strikezone-coördinaten.</p>
          <Table headers={['Inning','Helft','Slagvrouw','Pitcher','Count','Pitches','Hoogtecode','Buitencode','Actie']} rows={detailPlays.map(p=>[p.inning,p.home?'Onder':'Boven',detail.game.players.find(x=>x.id===Number(p.batterid))?.name||p.batterid,detail.game.players.find(x=>x.id===Number(p.pitcherid))?.name||p.pitcherid,p.balls+'-'+p.strikes,p.pitch_pitches,p.pitch_pitches?p.pitchheight:'—',p.pitch_pitches?p.pitchoutside:'—',p.narrative])}/>
        </div>}
        {visible.length?<Table headers={['Datum','Wedstrijd','Uitslag','Fase','Pitches','']} rows={visible.map(g=>[g.game_date?.slice(0,10),g.home_team+' – '+g.away_team,g.home_runs+' – '+g.away_runs,g.phase,g.pitch_count,<button disabled={busy} onClick={()=>openGame(g.game_id,competition)}>Open</button>])}/>:<div className="bs-empty"><h3>Geen wedstrijden in deze selectie</h3><p>Pas de filters aan of voeg wedstrijden toe via Importbeheer.</p></div>}
      </section>
      <p className="bs-subtle">Boxscore · externe wedstrijddata · uitsluitend voor clubbeheerders</p>
    </div>
  </main>
}
