'use client'

import { teamSeason } from '../lib/seasons.mjs'
import {useEffect,useState} from 'react'
import {supabase} from '../lib/supabase'

const types=[['friendly','Oefenwedstrijden'],['tournament','Toernooi'],['cup','Beker'],['competition','Competitie'],['other','Overig']]
const normalize=v=>String(v||'').trim().toLocaleLowerCase('nl')
export function CompetitionManager({teams=[],session,onChanged}){
 const [rows,setRows]=useState([]),[form,setForm]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[loading,setLoading]=useState(true),[year,setYear]=useState('all')
 const load=async()=>{const {data,error}=await supabase.from('competitions').select('*').order('season_year',{ascending:false}).order('name');if(error)throw error;setRows(data||[])}
 useEffect(()=>{load().catch(e=>setError(e.message)).finally(()=>setLoading(false))},[])
 const selectedTeam=teams.find(t=>t.is_active&&t.seasons?.is_active!==false)
 function openNew(){setError('');setForm({name:'',season_year:String(teamSeason(selectedTeam)||''),team_id:String(selectedTeam?.id||''),competition_type:'tournament',is_active:true})}
 async function save(){
  if(!form?.name.trim()||!/^20\d{2}$/.test(String(form.season_year))||!form.team_id){setError('Vul naam, seizoen en team in.');return}
  setBusy(true);setError('')
  try{
   const next={name:form.name.trim(),season_year:Number(form.season_year),team_id:Number(form.team_id),competition_type:form.competition_type,is_active:form.is_active!==false}
   const teamYear=teamSeason(teams.find(t=>Number(t.id)===next.team_id))
   if(teamYear&&teamYear!==next.season_year)throw Error('Het competitiejaar moet overeenkomen met het seizoen van het gekozen team.')
   const {data:matches,error:readError}=await supabase.from('competitions').select('id,name').eq('team_id',next.team_id).eq('season_year',next.season_year)
   if(readError)throw readError
   if((matches||[]).some(c=>String(c.id)!==String(form.id)&&normalize(c.name)===normalize(next.name)))throw Error('Deze competitie bestaat al voor dit team en seizoen.')
   if(form.id){
    const old=rows.find(c=>c.id===form.id)
    if(!old||old.source!=='manual')throw Error('Alleen handmatige competities kunnen worden aangepast.')
    if(Number(old.season_year)!==next.season_year||Number(old.team_id)!==next.team_id){
     const checks=await Promise.all(['events','player_game_stats','player_pitching_stats'].map(table=>supabase.from(table).select('id',{count:'exact',head:true}).eq('competition_id',form.id)))
     if(checks.some(r=>r.error))throw Error('Kan niet controleren of er wedstrijden of statistieken zijn gekoppeld.')
     if(checks.some(r=>r.count>0))throw Error('Er zijn wedstrijden of statistieken gekoppeld. Seizoen en team kunnen daarom niet worden gewijzigd.')
    }
    const {error}=await supabase.from('competitions').update(next).eq('id',form.id).eq('source','manual').select('id').single();if(error)throw error
   }else{
    const {error}=await supabase.from('competitions').insert({...next,source:'manual',created_by:session.user.id}).select('id').single();if(error)throw error
   }
   await load();setForm(null);await onChanged?.()
  }catch(e){setError(e.message||'Opslaan mislukt')}finally{setBusy(false)}
 }
 return <div className="admin-block competition-manager"><div className="activity-block-head"><label>Seizoen<select value={year} onChange={e=>setYear(e.target.value)}><option value="all">Alle seizoenen</option>{[...new Set(rows.map(c=>c.season_year))].sort((a,b)=>b-a).map(y=><option key={y}>{y}</option>)}</select></label><button type="button" className="mini-action" disabled={busy} onClick={openNew}>+ Nieuwe competitie</button></div>
 {error&&<div className="notice error" role="alert">{error}</div>}
 {form&&<div className="sheet-form form-stack"><h3>{form.id?'Competitie aanpassen':'Nieuwe competitie'}</h3><label>Naam<input value={form.name} onChange={e=>setForm({...form,name:e.target.value})}/></label><div className="admin-form-grid"><label>Seizoen<input type="number" min="2000" max="2099" value={form.season_year} onChange={e=>setForm({...form,season_year:e.target.value})}/></label><label>Type<select value={form.competition_type} onChange={e=>setForm({...form,competition_type:e.target.value})}>{types.map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label></div><label>Team<select value={form.team_id||''} onChange={e=>setForm({...form,team_id:e.target.value,season_year:String(teamSeason(teams.find(t=>String(t.id)===e.target.value))||'')})}><option value="">Kies team</option>{teams.map(t=><option key={t.id} value={t.id}>{t.name}{t.seasons?.name?' · '+t.seasons.name:''}</option>)}</select></label><label className="activity-choice"><input type="checkbox" checked={form.is_active!==false} onChange={e=>setForm({...form,is_active:e.target.checked})}/><span>Actief in de keuzelijst</span></label><div className="form-two"><button type="button" className="secondary" disabled={busy} onClick={()=>setForm(null)}>Annuleren</button><button type="button" className="primary" disabled={busy} onClick={save}>{busy?'Opslaan…':'Opslaan'}</button></div></div>}
 {loading?<p className="muted">Competities laden…</p>:<div className="admin-list">{rows.filter(c=>year==='all'||String(c.season_year)===year).map(c=><article key={c.id} className={'admin-row'+(c.is_active?'':' inactive')}><div><strong>{c.name}</strong><small>{c.season_year} · {teams.find(t=>Number(t.id)===Number(c.team_id))?.name||'Clubbreed'} · {types.find(([v])=>v===c.competition_type)?.[1]||c.competition_type}</small><small>{c.source==='foys'?'KNBSB / automatisch':c.is_active?'Actief':'Inactief'}</small></div>{c.source==='manual'&&<button type="button" className="mini-action" disabled={busy} onClick={()=>{setError('');setForm({...c,team_id:String(c.team_id||''),season_year:String(c.season_year)})}}>Aanpassen</button>}</article>)}</div>}
 </div>
}
