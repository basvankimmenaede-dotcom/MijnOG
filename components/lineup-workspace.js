'use client'

import { DialogFocus } from './dialog-focus'
import {useEffect,useState} from 'react'
import {supabase} from '../lib/supabase'
import {LineupMakerModal} from './lineup'
import {Icon} from './ui'
import {lineupSummary,lineupRate,lineupPct,matchBoxscoreProfiles,boxscoreLineupRows} from '../lib/lineup-stats.mjs'
import {eventTransportKey,eventKeyCandidates} from '../lib/events'
import {formatShortDate} from '../lib/format'
import {personName} from '../lib/people'

export function LineupWorkspace({team,profiles,memberships,gameStats=[],games=[],gameAttendance=[],profile,session,onClose}){
 const [rows,setRows]=useState([]),[editing,setEditing]=useState(null),[error,setError]=useState(''),[busy,setBusy]=useState(false),[year,setYear]=useState('2026'),[official,setOfficial]=useState(null),[sourceStatus,setSourceStatus]=useState(''),[targets,setTargets]=useState({})
 const roster=profiles.filter(p=>memberships.some(m=>String(m.team_id)===String(team.id)&&m.member_role==='player'&&m.profile_id===p.id))
 const stats=official?.year===year?official.rows:gameStats.filter(r=>String(r.game_date).startsWith(year)&&roster.some(p=>p.id===r.profile_id))
 async function load(){const {data,error}=await supabase.from('lineup_drafts').select('*').eq('team_id',team.id).order('updated_at',{ascending:false});if(error)throw error;setRows(data||[])}
 useEffect(()=>{load().catch(e=>setError(e.message))},[team.id])
 useEffect(()=>{
  let live=true;setOfficial(null);setSourceStatus('')
  if(profile?.role!=='admin'||!session?.access_token)return
  async function fetchStats(){
   setSourceStatus('Boxscore laden…')
   try{
    const games=[];let offset=0
    while(offset!==null){
     const res=await fetch('/api/boxscore/import?competition=sb'+year+'&analysis=competition&offset='+offset,{headers:{Authorization:'Bearer '+session.access_token},cache:'no-store'})
     const json=await res.json();if(!res.ok)throw Error(json.error||'Boxscore niet beschikbaar')
     if(!live)return
     if(!Array.isArray(json.games)||(json.nextOffset!==null&&json.nextOffset!==offset+20))throw Error('Ongeldige Boxscore-pagina')
     games.push(...json.games);offset=json.nextOffset
    }
    const ids=matchBoxscoreProfiles(games,roster,'sb'+year)
    if(live){setOfficial({year,rows:boxscoreLineupRows(games,ids)});setSourceStatus('Boxscore · '+ids.size+'/'+roster.length+' spelers gekoppeld op unieke naam')}
   }catch(e){if(live)setSourceStatus('Boxscore niet beschikbaar: '+e.message+' · clubstatistieken')}
  }
  fetchStats();return()=>{live=false}
 },[year,team.id,profile?.role,session?.access_token,roster.map(p=>p.id).join(',')])
 async function action(fn){setError('');setBusy(true);try{await fn();await load()}catch(e){setError(e.message||'Actie mislukt')}finally{setBusy(false)}}
 async function save(payload){const base={...payload,team_id:team.id,updated_at:new Date().toISOString()};const q=editing?.id?supabase.from('lineup_drafts').update(base).eq('id',editing.id).eq('team_id',team.id):supabase.from('lineup_drafts').insert(base);const {error}=await q.select('id').single();if(error)throw error;await load();setEditing(null)}
 function duplicate(row){return action(async()=>{const {error}=await supabase.from('lineup_drafts').insert({team_id:team.id,name:(row.name+' – kopie').slice(0,120),field_positions:row.field_positions,special_roles:row.special_roles,batting_order:row.batting_order,substitutes:row.substitutes});if(error)throw error})}
 async function link(row){
 const event=games.find(g=>eventTransportKey(g)===targets[row.id]);if(!event)return
 const ids=Object.values(row.field_positions||{}).filter(Boolean),{DP,FLEX}=row.special_roles||{}
 if(ids.length!==9||new Set(ids).size!==9||ids.some(id=>!roster.some(p=>p.id===id))||(DP&&(!FLEX||!ids.includes(FLEX)||ids.includes(DP)||!roster.some(p=>p.id===DP)))||(!DP&&FLEX)){setError('Maak eerst negen geldige veldposities en eventueel DP/FLEX compleet.');return}
 if(!window.confirm('Concept kopiëren naar '+event.title+'? De bestaande wedstrijd-line-up wordt zo nodig vervangen.'))return
 await action(async()=>{
 const keys=eventKeyCandidates(event),{data:existing,error:readError}=await supabase.from('game_lineups').select('id,event_key').eq('team_id',team.id).in('event_key',keys).limit(2)
 if(readError)throw readError
 if(existing?.length>1)throw Error('Meerdere bestaande wedstrijdopstellingen gevonden; open de wedstrijd zelf.')
 const {error}=await supabase.from('game_lineups').upsert({event_key:existing?.[0]?.event_key||eventTransportKey(event),team_id:Number(team.id),event_title:event.title,event_start:event.start,field_positions:row.field_positions,special_roles:row.special_roles,batting_order:row.batting_order,substitutes:(row.substitutes||[]).filter(id=>gameAttendance.some(a=>keys.includes(a.event_key)&&a.profile_id===id&&['present','late'].includes(a.status))),updated_at:new Date().toISOString()},{onConflict:'event_key,team_id'}).select('id').single()
 if(error)throw error
 setTargets(t=>({...t,[row.id]:''}));window.alert('Line-up gekopieerd. Open de wedstrijd voor de PDF-export.')
 })
 }
 if(editing)return <LineupMakerModal key={editing.id||'new'} draft={editing} team={team} profiles={profiles} memberships={memberships} statsRows={stats} onSaveDraft={save} onClose={()=>setEditing(null)}/>
 return <div className="modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)onClose()}}><section className="detail-modal og-lineup-workspace" role="dialog" aria-modal="true" aria-label="Line-ups"><DialogFocus onClose={onClose}/><header className="detail-modal-header"><div><p className="eyebrow orange">COACH · LINE-UPS</p><h2>{team.name}</h2></div><button className="sheet-icon-button" onClick={onClose} aria-label="Sluiten"><Icon name="close"/></button></header><div className="detail-modal-body">
 <div className="og-lineup-toolbar"><label>Statistiekseizoen <select value={year} onChange={e=>setYear(e.target.value)}>{['2027','2026','2025','2024'].map(y=><option key={y}>{y}</option>)}</select></label><button className="primary" disabled={busy} onClick={()=>setEditing({name:''})}>+ Nieuwe line-up</button></div>
 <p className="muted no-margin">{sourceStatus||'Clubstatistieken'} · gezamenlijke cijfers gewogen op slagbeurten</p>
 {error&&<p className="notice error" role="alert">{error}</p>}
 {!rows.length&&<p className="muted">Nog geen concepten. Maak je eerste line-up.</p>}
 <div className="og-lineup-drafts">{rows.map(row=>{const r=lineupSummary(row,stats);return <article key={row.id} className="og-card og-lineup-draft"><h3>{row.name}</h3><div className="og-lineup-metrics">{[['AVG',r.avg],['OBP',r.obp],['SLG',r.slg]].map(([label,value])=><div key={label}><small>{label}</small><strong>{lineupRate(value)}</strong></div>)}</div><p>{r.coverage}/{r.count} met data</p><small>K% {lineupPct(r.kRate)} · BB% {lineupPct(r.bbRate)} · SB {r.sb??'—'}</small><div className="og-actions"><button className="secondary orange-outline" disabled={busy} onClick={()=>setEditing(row)}>Bewerken</button><button className="secondary" disabled={busy} onClick={()=>duplicate(row)}>Dupliceren</button><button className="danger-link" disabled={busy} onClick={()=>{if(window.confirm('Concept verwijderen?'))action(async()=>{const {error}=await supabase.from('lineup_drafts').delete().eq('id',row.id).eq('team_id',team.id);if(error)throw error})}}>Verwijderen</button></div><div className="og-lineup-link"><select aria-label="Kies wedstrijd" value={targets[row.id]||''} onChange={e=>setTargets(t=>({...t,[row.id]:e.target.value}))}><option value="">Koppel aan wedstrijd…</option>{games.filter(g=>new Date(g.start)>=new Date()).map(g=><option key={eventTransportKey(g)} value={eventTransportKey(g)}>{formatShortDate(g.start)} · {g.title}</option>)}</select><button className="secondary" disabled={busy||!targets[row.id]} onClick={()=>link(row)}>Kopieer</button></div></article>})}</div>
 {rows.length>1&&<section className="og-section"><h3>Vergelijken</h3><div className="og-table-wrap"><table className="og-table"><thead><tr>{['Line-up','PA','AVG','OBP','SLG','K%','BB%','SB','SB%','Data'].map(x=><th key={x}>{x}</th>)}</tr></thead><tbody>{rows.map(row=>{const r=lineupSummary(row,stats);return <tr key={row.id}>{[row.name,r.pa??'—',lineupRate(r.avg),lineupRate(r.obp),lineupRate(r.slg),lineupPct(r.kRate),lineupPct(r.bbRate),r.sb??'—',lineupPct(r.sbRate),r.coverage+'/'+r.count].map((v,i)=><td key={i}>{v}</td>)}</tr>})}</tbody></table></div></section>}
 </div></section></div>
}
