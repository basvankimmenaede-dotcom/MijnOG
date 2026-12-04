'use client'

import { useState, useRef } from 'react'
import { supabase } from '../../lib/supabase'
import { battingTotals } from '../../lib/boxscore-import.mjs'

const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms))
const fmt=v=>v==null?'—':v.toFixed(3).replace(/^0/,'')
const panel={border:'1px solid #d5dbe0',borderRadius:10,padding:16,margin:'14px 0'}
const control={padding:'9px 13px',margin:'4px 6px 4px 0',borderRadius:7}
const table={width:'100%',borderCollapse:'collapse',textAlign:'left',fontSize:13}
const cell={padding:'7px 8px',borderBottom:'1px solid #d5dbe0',whiteSpace:'nowrap'}
function Table({headers,rows}) {return <div style={{overflowX:'auto'}}><table style={table}><thead><tr>{headers.map((h,i)=><th style={cell} key={i}>{h}</th>)}</tr></thead><tbody>{rows.map((r,i)=><tr key={i}>{r.map((v,j)=><td style={cell} key={j}>{v}</td>)}</tr>)}</tbody></table></div>}

export default function BoxscorePage() {
  const [competition,setCompetition]=useState('sb2026')
  const [state,setState]=useState(null)
  const [busy,setBusy]=useState(false)
  const [status,setStatus]=useState('')
  const [error,setError]=useState('')
  const [team,setTeam]=useState('')
  const [phase,setPhase]=useState('')
  const [query,setQuery]=useState('')
  const [player,setPlayer]=useState('')
  const [detail,setDetail]=useState(null)
  const [limit,setLimit]=useState(3)
  const [consent,setConsent]=useState(false)
  const stop=useRef(false), running=useRef(false), nextFetch=useRef(0)
  async function api(body=null, game=null, season=competition) {
    const {data}=await supabase.auth.getSession()
    if(!data?.session?.access_token) throw new Error('Log eerst in op MijnOG op deze preview.')
    const url='/api/boxscore/import?competition='+season+(game?'&game='+game:'')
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
  async function refresh(season=competition) {const s=await api(null,null,season);setState(s);return s}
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
  const playerMap=new Map()
  for(const g of visible) for(const p of g.players||[]) if(!playerMap.has(p.id))playerMap.set(p.id,p)
  const players=[...playerMap.values()].filter(p=>p.name.toLowerCase().includes(query.toLowerCase())).sort((a,b)=>a.name.localeCompare(b.name))
  const selected=playerMap.get(Number(player))
  const playerRows=selected?visible.flatMap(g=>(g.players||[]).filter(p=>p.id===selected.id).map(p=>({...p,game:g}))):[]
  const totals=battingTotals(playerRows)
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
        setState(old=>({...old,imported:[...old.imported.filter(x=>x.game_id!==res.game.game_id),res.game]}))
        count++
      }
      setStatus(count+' wedstrijd(en) verwerkt. '+(stop.current?'Import gestopt.':'Klaar.'))
    })
  }
  const detailPlays=(detail?.plays||[]).filter(p=>!selected||Number(p.batterid)===selected.id||Number(p.pitcherid)===selected.id)
  return <main style={{maxWidth:1150,margin:'24px auto',padding:20}}>
    <a href="/">← MijnOG</a><h1>Boxscore · Import & scouting</h1>
    <p>Alleen voor beheerders. Boxscore-data blijft gescheiden van iScore. Log in op deze preview voordat je begint.</p>
    <section style={panel}>
      <h2>1. Wedstrijden importeren</h2>
      <label>Seizoen <select style={control} disabled={busy} value={competition} onChange={e=>{setCompetition(e.target.value);setState(null);setTeam('');setPhase('');setPlayer('');setDetail(null);setError('');setStatus('')}}>{[2024,2025,2026,2027].map(y=><option key={y} value={'sb'+y}>{y}</option>)}</select></label>
      <button style={control} disabled={busy} onClick={()=>task(()=>refresh())}>Opgeslagen data laden</button>
      <p><label><input type="checkbox" checked={consent} disabled={busy} onChange={e=>setConsent(e.target.checked)}/> Ik heb gecontroleerd dat geautomatiseerd ophalen en bewaren volgens de voorwaarden van de bron is toegestaan.</label></p>
      <button style={control} disabled={busy||!consent} onClick={loadSchedule}>Wedstrijdschema ophalen</button>
      {state&&<>
        <p><strong>{importedIds.size} / {schedule.length}</strong> afgeronde wedstrijden opgeslagen · {state.scheduledTotal} gepland in bron · {imported.reduce((n,g)=>n+g.pitch_count,0)} pitches</p>
        <progress value={schedule.filter(g=>importedIds.has(g.game_id)).length} max={Math.max(1,schedule.length)} style={{width:'100%'}}/>
        <div>
          <label>Team <select style={control} value={team} disabled={busy} onChange={e=>{setTeam(e.target.value);setPlayer('');setDetail(null)}}><option value="">Alle teams</option>{teams.map(t=><option key={t}>{t}</option>)}</select></label>
          <label>Fase <select style={control} value={phase} disabled={busy} onChange={e=>{setPhase(e.target.value);setPlayer('');setDetail(null)}}><option value="">Alle fases</option>{phases.map(t=><option key={t}>{t}</option>)}</select></label>
        </div>
        <p>{pending.length} nog te importeren binnen selectie.</p>
        <label>Aantal per run <select style={control} value={limit} disabled={busy} onChange={e=>setLimit(Number(e.target.value))}>{[1,3,10,25,200].map(x=><option key={x} value={x}>{x===200?'Max. 200':x}</option>)}</select></label>
        <button style={control} disabled={busy||!pending.length||!consent} onClick={runImport}>Start / hervat import</button>
        {busy&&<button style={control} onClick={()=>{stop.current=true;setStatus('Stop na huidige wedstrijd…')}}>Stop import</button>}
        <p>Laat dit tabblad open. Na elk verzoek wacht de import minimaal 5,5 seconden. Bij een tijdelijke interne limiet probeert hij automatisch opnieuw. Bij andere fouten stopt de import; opgeslagen wedstrijden blijven behouden.</p>
      </>}
      {status&&<p role="status">{status}</p>}{error&&<p role="alert" style={{color:'#b91c1c'}}>{error}</p>}
    </section>
    {state&&<section style={panel}>
      <h2>2. Speelster analyseren</h2>
      <input style={control} placeholder="Zoek naam (bijv. van Gurp)" value={query} onChange={e=>setQuery(e.target.value)}/>
      <select style={control} value={player} onChange={e=>{setPlayer(e.target.value);setDetail(null)}}><option value="">Selecteer speelster</option>{players.map(p=><option key={p.id} value={p.id}>{p.name} · {p.team}</option>)}</select>
      {selected&&<>
        <h3>{selected.name} · {playerRows.length} geïmporteerde wedstrijden</h3>
        <Table headers={['PA','AB','H','BB','SO','HR','SB','AVG','OBP','SLG']} rows={[[totals.pa,totals.ab,totals.h,totals.bb,totals.so,totals.hr,totals.sb,fmt(totals.avg),fmt(totals.obp),fmt(totals.slg)]]}/>
        <p>Alleen de huidige seizoen-, team- en fasefilters. Geen samenvoeging van verschillende speler-ID's of seizoenen.</p>
        <Table headers={['Datum','Wedstrijd','PA','H','BB','SO','HR','Pitches gegooid','']} rows={playerRows.map(p=>[p.game.game_date?.slice(0,10),p.game.home_team+' – '+p.game.away_team,p.stats.pa,p.stats.h,p.stats.bb,p.stats.so,p.stats.hr,p.stats.pitch_pitches,<button disabled={busy} onClick={()=>task(async()=>setDetail(await api(null,p.game.game_id)))}>Play-by-play</button>])}/>
      </>}
    </section>}
    {state&&<section style={panel}><h2>3. Wedstrijden uitlezen</h2>
      <Table headers={['Datum','Wedstrijd','Uitslag','Fase','Pitches','']} rows={visible.map(g=>[g.game_date?.slice(0,10),g.home_team+' – '+g.away_team,g.home_runs+' – '+g.away_runs,g.phase,g.pitch_count,<button disabled={busy} onClick={()=>task(async()=>{setPlayer('');setDetail(await api(null,g.game_id))})}>Open</button>])}/>
    </section>}
    {detail&&<section style={panel}>
      <button style={control} onClick={()=>setDetail(null)}>Sluiten</button>
      <h2>{detail.game.home_team} – {detail.game.away_team}</h2>
      <p>{detail.game.game_date} · {detail.game.home_runs}–{detail.game.away_runs}</p>
      <Table headers={['Speelster','Team','PA','H','BB','SO','HR','Pitches']} rows={detail.game.players.filter(p=>!selected||p.id===selected.id).map(p=>[p.name,p.team,p.stats.pa,p.stats.h,p.stats.bb,p.stats.so,p.stats.hr,p.stats.pitch_pitches])}/>
      <h3>Play-by-play · {detailPlays.length} acties</h3>
      <p>Pitchhoogte en pitchoutside zijn originele scorecodes, nog niet gekalibreerd als strikezone-coördinaten.</p>
      <Table headers={['Inning','Helft','Slagvrouw','Pitcher','Count','Pitches','Hoogtecode','Buitencode','Actie']} rows={detailPlays.map(p=>[p.inning,p.home?'Onder':'Boven',detail.game.players.find(x=>x.id===Number(p.batterid))?.name||p.batterid,detail.game.players.find(x=>x.id===Number(p.pitcherid))?.name||p.pitcherid,p.balls+'-'+p.strikes,p.pitch_pitches,p.pitch_pitches?p.pitchheight:'—',p.pitch_pitches?p.pitchoutside:'—',p.narrative])}/>
    </section>}
  </main>
}
