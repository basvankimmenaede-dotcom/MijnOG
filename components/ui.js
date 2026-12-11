'use client'

import { useEffect, useState } from 'react'
import { DialogFocus } from './dialog-focus'
import { formatShortDate } from '../lib/format'
import { initials, personName } from '../lib/people'
import { battingObpForRows, battingRates, statPercent, statRate } from '../lib/stats'
import { supabase } from '../lib/supabase'

export function PersonSearch({value,onChange,placeholder='Zoek persoon'}) {
  const count=(value||'').trim().length
  return <div className="person-search"><span className="person-search-icon" aria-hidden="true">⌕</span><input type="search" value={value} onChange={e=>onChange(e.target.value)} placeholder={placeholder} aria-label={placeholder}/>{count>0&&count<3?<small>Nog {3-count} teken${3-count===1?'':'s'}</small>:count>=3?<small>Zoeken actief</small>:<small>Zoek vanaf 3 tekens</small>}</div>
}

export function SettingsModal({ title, onClose, children, wide=false, footer, busy=false, dirty=false }) {
  function requestClose(){if(busy)return;if(dirty&&!window.confirm('Onopgeslagen wijzigingen verlaten?'))return;onClose()}
  return <div className="settings-modal-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) requestClose() }}>
    <section className={"settings-modal"+(wide?" og-dialog-wide":"")+(footer?" og-dialog-footer-enabled":"")} role="dialog" aria-modal="true" aria-label={title}><DialogFocus onClose={requestClose}/>
      <header className="settings-modal-header"><h2>{title}</h2><button type="button" className="sheet-icon-button" onClick={requestClose} disabled={busy} aria-label="Sluiten"><Icon name="close" /></button></header>
      <div className="settings-modal-body">{children}</div>{footer&&<footer className="og-dialog-footer">{footer}</footer>}
    </section>
  </div>
}

export function SettingsRow({ icon, title, subtitle, status, onClick, disabled }) {
  const Component = onClick ? 'button' : 'div'
  return (
    <Component className={`settings-row${disabled ? ' disabled' : ''}`} onClick={disabled?undefined:onClick} {...(onClick?{type:"button",disabled:!!disabled}:{})}>
      <span className="settings-icon"><Icon name={icon} /></span>
      <span className="settings-copy"><strong>{title}</strong><small>{subtitle}</small></span>
      <span className="settings-row-status">{status && <span className="status-label">{status}</span>}</span>
      {onClick && <span className="settings-chevron"><Icon name="chevron" /></span>}
    </Component>
  )
}

export function SectionTitle({ title, action, onAction }) {
  return <div className="section-title"><h2>{title}</h2>{action && <button onClick={onAction}>{action}</button>}</div>
}

export function ScreenHeader({ title, action, onAction }) {
  return <div className="screen-header"><h1>{title}</h1>{action && <button onClick={onAction}>{action}</button>}</div>
}

export function EmptyState({ icon, title, text, action, onAction }) {
  return (
    <div className="empty-state">
      <span className="empty-icon"><Icon name={icon} /></span>
      <div><h3>{title}</h3><p>{text}</p>{action && <button className="text-button" onClick={onAction}>{action}</button>}</div>
    </div>
  )
}

export function Icon({ name }) {
  const paths = {
    home: <><path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/><path d="M9 21v-7h6v7"/></>,
    calendar: <><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/></>,
    stats: <><path d="M5 20v-7M12 20V4M19 20v-11"/></>,
    team: <><circle cx="9" cy="8" r="3"/><circle cx="17" cy="9" r="2.5"/><path d="M3 20c0-4 2.5-6 6-6s6 2 6 6M15 15c3.5 0 6 1.6 6 5"/></>,
    more: <><circle cx="5" cy="12" r="1.3" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.3" fill="currentColor" stroke="none"/><circle cx="19" cy="12" r="1.3" fill="currentColor" stroke="none"/></>,
    bell: <><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9"/><path d="M10 21h4"/></>,
    clock: <><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></>,
    timer: <><circle cx="12" cy="13" r="8"/><path d="M12 9v4l3 2M9 3h6M12 3v2"/></>,
    target: <><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/></>,
    pin: <><path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/></>,
    arrow: <><path d="M5 12h14M14 7l5 5-5 5"/></>,
    chevron: <path d="m9 18 6-6-6-6"/>,
    trophy: <><path d="M8 4h8v5a4 4 0 0 1-8 0V4Z"/><path d="M12 13v4M8 21h8M9 17h6M8 6H4c0 4 2 6 5 6M16 6h4c0 4-2 6-5 6"/></>,
    person: <><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.5 3.5-7 8-7s8 2.5 8 7"/></>,
    edit: <><path d="m4 20 4-.8L19 8.2 15.8 5 4.8 16Z"/><path d="m14.8 6 3.2 3.2"/></>,
    lock: <><rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/></>,
    link: <><path d="M10 13a5 5 0 0 0 7.1.1l2-2a5 5 0 0 0-7.1-7.1l-1.1 1.1"/><path d="M14 11a5 5 0 0 0-7.1-.1l-2 2A5 5 0 0 0 12 20l1.1-1.1"/></>,
    info: <><circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7h.01"/></>,
    logout: <><path d="M10 4H5v16h5M14 8l4 4-4 4M8 12h10"/></>,
    settings: <><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1-2.8 2.8-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.5V21h-4v-.1a1.7 1.7 0 0 0-1-1.5 1.7 1.7 0 0 0-1.9.3l-.1.1L4.2 17l.1-.1a1.7 1.7 0 0 0 .3-1.9A1.7 1.7 0 0 0 3.1 14H3v-4h.1a1.7 1.7 0 0 0 1.5-1 1.7 1.7 0 0 0-.3-1.9L4.2 7 7 4.2l.1.1A1.7 1.7 0 0 0 9 4.6a1.7 1.7 0 0 0 1-1.5V3h4v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.9-.3l.1-.1L19.8 7l-.1.1a1.7 1.7 0 0 0-.3 1.9 1.7 1.7 0 0 0 1.5 1h.1v4h-.1a1.7 1.7 0 0 0-1.5 1Z"/></>,
    people: <><circle cx="8" cy="8" r="3"/><circle cx="17" cy="9" r="2.5"/><path d="M2.5 20c0-4 2.3-6 5.5-6s5.5 2 5.5 6M14 15c3.5 0 6 1.6 6 5"/></>,
    back: <><path d="m15 18-6-6 6-6"/></>,
    close: <><path d="M6 6l12 12M18 6 6 18"/></>,
    trash: <><path d="M4 7h16M9 7V4h6v3M7 7l1 14h8l1-14M10 11v6M14 11v6"/></>,
    camera: <><path d="M4 8h3l1.5-2h7L17 8h3v11H4Z"/><circle cx="12" cy="13" r="3.5"/></>,
    car: <><path d="M5 17h14l-1-6-2-4H8l-2 4-1 6Z"/><path d="M7 11h10M5 14h14"/><circle cx="8" cy="18" r="1.5"/><circle cx="16" cy="18" r="1.5"/></>,
    clipboard: <><rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4.5V3h6v1.5M8 9h8M8 13h8M8 17h5"/></>,
    cloud: <><path d="M7 18a4.5 4.5 0 0 1-.5-8.97A6 6 0 0 1 18 9.5a4.25 4.25 0 0 1-.25 8.5H7Z"/><path d="M8 21l1-2M12 21l1-2M16 21l1-2"/></>,
    star: <><path d="m12 3 2.7 5.6 6.1.8-4.5 4.2 1.1 6.1L12 16.8l-5.4 2.9 1.1-6.1-4.5-4.2 6.1-.8L12 3Z"/></>,
    heart: <><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10Z"/></>,
    swing: <><path d="M4 19 18 5"/><path d="m15 4 5 5"/><path d="M5.5 16.5 8 19"/><circle cx="6" cy="6" r="2.2"/><path d="M9 14c-2-1.4-3.3-3.2-3-5"/></>
  }
  return <svg className="icon" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{paths[name] || paths.more}</svg>
}

export function PushOnboarding({ session, onOpen, prominent=false }) {
  const [enabled,setEnabled]=useState(true)
  const [introOpen,setIntroOpen]=useState(false)
  useEffect(()=>{if(!session?.user?.id)return;supabase.from('push_subscriptions').select('id').eq('profile_id',session.user.id).eq('enabled',true).limit(1).then(({data})=>{const active=Boolean(data?.length);setEnabled(active);if(!active&&prominent&&typeof window!=='undefined'&&!window.localStorage.getItem('mijn-og-push-intro-seen'))setIntroOpen(true)})},[session?.user?.id,prominent])
  function closeIntro(){if(typeof window!=='undefined')window.localStorage.setItem('mijn-og-push-intro-seen','1');setIntroOpen(false)}
  if(enabled)return null
  return <>{introOpen&&<div className="modal-backdrop"><section className="confirm-modal push-intro-modal"><span className="confirm-icon"><Icon name="bell"/></span><h2>Mis geen teamupdates</h2><p>Zet meldingen aan voor trainingswijzigingen, invallersverzoeken, teamberichten en aanwezigheidsherinneringen.</p><div className="modal-actions"><button className="secondary" onClick={closeIntro}>Later</button><button className="primary" onClick={()=>{closeIntro();onOpen()}}>Meldingen aanzetten</button></div></section></div>}<button type="button" className={`push-onboarding-card ${prominent?'prominent':''}`} onClick={onOpen}><span className="settings-icon"><Icon name="bell"/></span><span><strong>Mis geen teamupdates</strong><small>Zet meldingen aan voor wijzigingen, verzoeken en herinneringen.</small></span><Icon name="chevron"/></button></>
}

export function ProfileAvatar({ person, size = 'normal' }) {
  const cls = `profile-avatar profile-avatar-${size}`
  return person?.avatar_url ? <img className={cls} src={person.avatar_url} alt={`Profielfoto ${personName(person)}`} /> : <span className={`${cls} profile-avatar-fallback`}>{initials(person)}</span>
}

export function PlayerStatDetailModal({metric,person,rows=[],onClose}){
  const rates=battingRates(rows)
  const explanations={AVG:'Slaggemiddelde: hits gedeeld door officiële slagbeurten (AB).', 'OB%':'On-base percentage: hoe vaak je veilig op de honken komt via hit of walk; bij volledige data tellen ook HBP en SF mee.',AB:'Officiële slagbeurten.',Hits:'Aantal honkslagen.',BB:'Aantal vrije lopen (walks).',RBI:'Runs Batted In: binnengeslagen punten.',SB:'Gestolen honken.'}
  const values={AVG:statRate(rates.avg),'OB%':statPercent(rates.obp),AB:rates.ab||0,Hits:rates.h||0,BB:rates.bb||0,RBI:rates.rbi==null?'—':rates.rbi,SB:rates.sb==null?'—':rates.sb}
  return <SettingsModal title={`${metric} · ${person?.first_name||'Speelster'}`} onClose={onClose}><div className="player-stat-detail"><div className="player-stat-detail-value"><span>{metric}</span><strong>{values[metric]}</strong><small>{explanations[metric]}</small></div><div className="player-stat-detail-games"><strong>Per wedstrijd</strong>{rows.length?rows.slice().reverse().map((r,i)=><article key={r.id||i}><span><b>{r.opponent||r.game_title||'Wedstrijd'}</b><small>{formatShortDate(r.game_date)}</small></span><strong>{metric==='AVG'?(Number(r.at_bats||0)?statRate(Number(r.hits||0)/Number(r.at_bats)): '—'):metric==='OB%'?statPercent(battingObpForRows([r])):metric==='AB'?(r.at_bats||0):metric==='Hits'?(r.hits||0):metric==='BB'?(r.walks||0):metric==='RBI'?(r.rbi??'—'):(r.stolen_bases??'—')}</strong></article>):<p className="muted">Nog geen wedstrijddata.</p>}</div></div></SettingsModal>
}

export function PlayerCoachingModal({mode,person,team,viewerProfile,viewerMembership,onClose}){
  const [items,setItems]=useState([]),[focus,setFocus]=useState([]),[notes,setNotes]=useState([]),[text,setText]=useState(''),[detail,setDetail]=useState(''),[busy,setBusy]=useState(false),[feedback,setFeedback]=useState('')
  const isCoach=viewerProfile?.role==='admin'||viewerMembership?.member_role==='coach'
  const isMental=viewerProfile?.role==='admin'||viewerMembership?.team_function==='mental_coach'
  const canManage=mode==='mental'?isMental:isCoach
  const title={strengths:'Sterke punten',development:'Ontwikkelpunten',mental:'Mental coaching',progress:'Mijn ontwikkeling'}[mode]
  async function load(){
    const [a,b,c]=await Promise.all([supabase.from('player_coaching_items').select('*').eq('profile_id',person.id).order('created_at',{ascending:false}),supabase.from('player_mental_focus').select('*').eq('profile_id',person.id).order('created_at',{ascending:false}),supabase.from('player_coach_notes').select('*').eq('profile_id',person.id).order('created_at',{ascending:false})])
    if(!a.error)setItems(a.data||[]);if(!b.error)setFocus(b.data||[]);if(!c.error)setNotes(c.data||[])
  }
  useEffect(()=>{load()},[person?.id])
  async function add(){if(!text.trim())return;setBusy(true);setFeedback('');let result
    if(mode==='mental') result=await supabase.from('player_mental_focus').insert({profile_id:person.id,team_id:team?.id||null,focus_text:text.trim(),detail:detail.trim()||null,created_by:viewerProfile.id})
    else result=await supabase.from('player_coaching_items').insert({profile_id:person.id,team_id:team?.id||null,item_type:mode==='strengths'?'strength':'development',title:text.trim(),detail:detail.trim()||null,status:'active',created_by:viewerProfile.id})
    if(result.error)setFeedback(result.error.message);else{setText('');setDetail('');await load()}setBusy(false)
  }
  async function complete(row){setBusy(true);const {error}=await supabase.from('player_coaching_items').update({status:'completed',completed_at:new Date().toISOString(),completed_by:viewerProfile.id}).eq('id',row.id);if(error)setFeedback(error.message);else await load();setBusy(false)}
  const visible=mode==='strengths'?items.filter(x=>x.item_type==='strength'&&x.status==='active'):mode==='development'?items.filter(x=>x.item_type==='development'&&x.status==='active'):mode==='progress'?items.filter(x=>x.status==='completed'):focus
  return <SettingsModal title={title} onClose={onClose}><div className="player-coaching-modal"><div className="measurement-person"><ProfileAvatar person={person} size="small"/><span><strong>{personName(person)}</strong><small>{team?.name||'Mijn OG'}</small></span></div>{mode==='mental'&&focus[0]&&<div className="mental-focus-highlight"><span>FOCUS VAN DEZE WEEK</span><strong>{focus[0].focus_text}</strong>{focus[0].detail&&<p>{focus[0].detail}</p>}</div>}{canManage&&mode!=='progress'&&<div className="coaching-entry"><label>{mode==='mental'?'Nieuwe focus':'Titel'}<input value={text} onChange={e=>setText(e.target.value)} placeholder={mode==='mental'?'Bijv. Reset na iedere pitch':'Kort en positief'}/></label><label>Toelichting (optioneel)<textarea rows="3" value={detail} onChange={e=>setDetail(e.target.value)} /></label><button className="primary" disabled={busy} onClick={add}>Opslaan</button></div>}{feedback&&<div className="notice error">{feedback}</div>}<div className="coaching-item-list">{visible.length?visible.map(row=><article key={row.id}><span><strong>{row.title||row.focus_text}</strong><small>{row.detail||formatShortDate(row.created_at)}</small></span>{canManage&&mode==='development'&&row.status==='active'&&<button type="button" className="secondary orange-outline" onClick={()=>complete(row)}>Behaald ✓</button>}</article>):<p className="muted">Nog niets toegevoegd.</p>}</div>{isCoach&&mode==='progress'&&<div className="coach-private-note"><strong>Privé coachnotities</strong><small>Alleen zichtbaar voor bevoegde coaches.</small>{notes.length?notes.map(n=><p key={n.id}>{n.note}</p>):<p className="muted">Nog geen privénotities.</p>}</div>}</div></SettingsModal>
}
