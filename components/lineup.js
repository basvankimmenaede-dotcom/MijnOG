'use client'

import { DialogFocus } from './dialog-focus'

import { useEffect, useRef, useState } from 'react'
import { attendanceStatusLabel, eventKeyCandidates, eventTransportKey } from '../lib/events'
import { formatShortDate } from '../lib/format'
import { LINEUP_FIELD_POSITIONS, normalizePlayerPositions, personMatchesSearch, personName, teamDisplayName } from '../lib/people'
import { supabase } from '../lib/supabase'
import { Icon, PersonSearch } from './ui'
import { lineupRates, lineupRate, lineupPct, lineupSummary } from '../lib/lineup-stats.mjs'
import {stableSnapshot} from '../lib/ui-layout.mjs'

export function LineupMakerModal({ event, team, profiles = [], memberships = [], gameAttendance = [], playerRequests = [], playerCandidates = [], onClose, draft = null, onSaveDraft, statsRows = [] }) {
  const [tab,setTab]=useState('field')
  const [draftName,setDraftName]=useState(draft?.name||'')
  const isDraft=Boolean(draft)
  const [field,setField]=useState({})
  const [special,setSpecial]=useState({DP:null,FLEX:null,OPO:null})
  const [jerseyOverrides,setJerseyOverrides]=useState({})
  const [order,setOrder]=useState([])
  const [substitutes,setSubstitutes]=useState([])
  const [excludedSubs,setExcludedSubs]=useState([])
  const [picker,setPicker]=useState(null)
  const [pickerSearch,setPickerSearch]=useState('')
  const [busy,setBusy]=useState(true)
  const [saving,setSaving]=useState(false)
  const [feedback,setFeedback]=useState('')
  const [dragIndex,setDragIndex]=useState(null)
  const touchDragIndex=useRef(null)
  const savedSnapshot=useRef(null)
  const snapshot=(f,sp,j,o,excluded,name)=>stableSnapshot({field:f,DP:sp.DP||null,FLEX:sp.FLEX||null,jersey:j,order:o,excluded:[...excluded].sort(),name})
  const currentSnapshot=snapshot(field,special,jerseyOverrides,order,excludedSubs,draftName)
  function requestClose(){if(saving)return;if(picker){setPicker(null);return}if(savedSnapshot.current!==null&&currentSnapshot!==savedSnapshot.current&&!window.confirm('Onopgeslagen line-up verlaten?'))return;onClose()}
  const key=isDraft?draft.id||'new':eventTransportKey(event)
  const keyCandidates=isDraft?[]:eventKeyCandidates(event)

  const ownIds = memberships.filter(m=>Number(m.team_id)===Number(team.id)&&m.member_role==='player').map(m=>m.profile_id)
  const relevantRequestIds = playerRequests.filter(r=>Number(r.requesting_team_id)===Number(team.id)&&keyCandidates.includes(r.event_key)).map(r=>Number(r.id))
  const requestGuestIds = playerCandidates.filter(c=>relevantRequestIds.includes(Number(c.request_id))&&c.response==='confirmed').map(c=>c.profile_id)
  const eventGuestIds = event?.guestProfileIds || []
  const guestIds = [...new Set([...requestGuestIds, ...eventGuestIds])]
  const rosterIds=[...new Set([...ownIds,...guestIds])]
  const players=rosterIds.map(id=>profiles.find(p=>p.id===id)).filter(Boolean).map(person=>({...person,isLineupGuest:guestIds.includes(person.id)}))
  const attendanceMap=Object.fromEntries(gameAttendance.filter(r=>keyCandidates.includes(r.event_key)).map(r=>[r.profile_id,r.status]))
  guestIds.forEach(id=>{ if(!attendanceMap[id]) attendanceMap[id]='present' })

  function presentForBench(id){return isDraft||attendanceMap[id]==='present'||attendanceMap[id]==='late'}
  function player(id){return players.find(p=>p.id===id)}
  function fieldIds(source=field){return LINEUP_FIELD_POSITIONS.map(pos=>source[pos]).filter(Boolean)}
  function starterIds(sourceField=field,sourceSpecial=special){return [...new Set([...fieldIds(sourceField),sourceSpecial.DP].filter(Boolean))]}
  function desiredOrder(sourceField=field,sourceSpecial=special){
    const ids=[...fieldIds(sourceField)]
    if(sourceSpecial.DP&&!ids.includes(sourceSpecial.DP))ids.push(sourceSpecial.DP)
    return sourceSpecial.FLEX?ids.filter(id=>id!==sourceSpecial.FLEX):ids
  }
  function reconcileOrder(current,sourceField=field,sourceSpecial=special){
    const desired=desiredOrder(sourceField,sourceSpecial)
    const kept=(Array.isArray(current)?current:[]).filter((id,i,arr)=>id&&desired.includes(id)&&arr.indexOf(id)===i)
    desired.forEach(id=>{if(!kept.includes(id))kept.push(id)})
    return kept
  }
  function eligibleBench(sourceField=field,sourceSpecial=special){
    const starters=new Set(starterIds(sourceField,sourceSpecial))
    return players.filter(p=>presentForBench(p.id)&&!starters.has(p.id)).map(p=>p.id)
  }

  useEffect(()=>{ let live=true; (async()=>{
    setBusy(true); setFeedback('')
    const {data:rows,error}=isDraft?{data:[draft],error:null}:await supabase.from('game_lineups').select('*').in('event_key',keyCandidates).eq('team_id',Number(team.id)).order('updated_at',{ascending:false}).limit(1)
    if(!live)return
    const data=rows?.[0]||null
    if(error){ setFeedback(error.message.includes('game_lineups')?'Voer eerst de SQL-update voor de Line-up Maker uit.':error.message); setBusy(false); return }
    if(data){
      const nextField=isDraft?Object.fromEntries(Object.entries(data.field_positions||{}).filter(([,id])=>rosterIds.includes(id))):data.field_positions||{}
      const savedSpecial=data.special_roles||{}
      const nextSpecial={DP:null,FLEX:null,OPO:null,...savedSpecial}
      if(isDraft&&!rosterIds.includes(nextSpecial.DP)){nextSpecial.DP=null;nextSpecial.FLEX=null}
      if(isDraft&&!Object.values(nextField).includes(nextSpecial.FLEX))nextSpecial.FLEX=null
      setJerseyOverrides(savedSpecial.jersey_overrides&&typeof savedSpecial.jersey_overrides==='object'?savedSpecial.jersey_overrides:{})
      const nextOrder=reconcileOrder(Array.isArray(data.batting_order)?data.batting_order:[],nextField,nextSpecial)
      const defaults=eligibleBench(nextField,nextSpecial)
      const savedSubs=Array.isArray(data.substitutes)?data.substitutes.filter(id=>defaults.includes(id)):defaults
      setField(nextField)
      setSpecial(nextSpecial)
      setOrder(nextOrder)
      setSubstitutes(savedSubs)
      const excluded=defaults.filter(id=>!savedSubs.includes(id))
      setExcludedSubs(excluded)
      savedSnapshot.current=snapshot(nextField,nextSpecial,savedSpecial.jersey_overrides&&typeof savedSpecial.jersey_overrides==='object'?savedSpecial.jersey_overrides:{},nextOrder,excluded,draft?.name||'')
    } else {
      setField({});setSpecial({DP:null,FLEX:null,OPO:null});setJerseyOverrides({})
      setOrder([])
      savedSnapshot.current=snapshot({}, {DP:null,FLEX:null},{},[],[],draft?.name||'')
      setSubstitutes(eligibleBench({}, {DP:null,FLEX:null,OPO:null}))
      setExcludedSubs([])
    }
    setBusy(false)
  })(); return()=>{live=false} },[key,team.id])

  useEffect(()=>{
    if(busy)return
    const defaults=eligibleBench(field,special)
    setSubstitutes(cur=>{
      const keep=cur.filter(id=>defaults.includes(id)&&!excludedSubs.includes(id))
      defaults.forEach(id=>{if(!keep.includes(id)&&!excludedSubs.includes(id))keep.push(id)})
      return keep
    })
  },[field,special.DP,busy,excludedSubs,players.map(p=>p.id+':'+(attendanceMap[p.id]||'')).join('|')])

  const assignedIds=new Set([...fieldIds(),special.DP,special.FLEX].filter(Boolean))
  const currentSelection = picker?.kind==='field' ? field[picker.value] : picker?.kind==='dp' ? special.DP : null

  function sortedPlayers(targetPosition){
    return [...players].sort((a,b)=>{
      const aUnavailable=attendanceMap[a.id]==='absent'||attendanceMap[a.id]==='injured'
      const bUnavailable=attendanceMap[b.id]==='absent'||attendanceMap[b.id]==='injured'
      if(aUnavailable!==bUnavailable)return aUnavailable?1:-1
      const aAssigned=assignedIds.has(a.id)&&currentSelection!==a.id
      const bAssigned=assignedIds.has(b.id)&&currentSelection!==b.id
      if(aAssigned!==bAssigned)return aAssigned?1:-1
      const ap=normalizePlayerPositions(a), bp=normalizePlayerPositions(b)
      const rank=p=>targetPosition?(p[0]===targetPosition?0:p.slice(1).includes(targetPosition)?1:2):0
      const attendanceRank=x=>attendanceMap[x.id]==='present'||attendanceMap[x.id]==='late'?0:attendanceMap[x.id]==='maybe'?1:2
      return rank(ap)-rank(bp)||attendanceRank(a)-attendanceRank(b)||(Number(a.jersey_number)||999)-(Number(b.jersey_number)||999)||personName(a).localeCompare(personName(b),'nl')
    })
  }

  function applyStarterChange(nextField,nextSpecial,orderCandidate=order){
    if(!nextSpecial.DP)nextSpecial={...nextSpecial,FLEX:null}
    if(nextSpecial.FLEX&&!fieldIds(nextField).includes(nextSpecial.FLEX))nextSpecial={...nextSpecial,FLEX:null}
    const nextOrder=reconcileOrder(orderCandidate,nextField,nextSpecial)
    setField(nextField);setSpecial(nextSpecial);setOrder(nextOrder)
  }

  function setSelection(person){
    const status=attendanceMap[person.id]
    if((status==='absent'||status==='injured')&&!window.confirm(`Let op, ${personName(person)} is afwezig. Weet je zeker dat je die wilt opstellen?`)) return
    if(picker.kind==='field'){
      const nextField={...field}
      const displaced=nextField[picker.value]
      Object.keys(nextField).forEach(pos=>{if(nextField[pos]===person.id)delete nextField[pos]})
      nextField[picker.value]=person.id
      let nextSpecial={...special}
      if(nextSpecial.DP===person.id)nextSpecial={...nextSpecial,DP:null,FLEX:null}
      if(displaced&&displaced!==person.id&&nextSpecial.FLEX===displaced)nextSpecial={...nextSpecial,FLEX:null}
      let candidate=[...order]
      if(displaced&&displaced!==person.id&&!candidate.includes(person.id))candidate=candidate.map(id=>id===displaced?person.id:id)
      applyStarterChange(nextField,nextSpecial,candidate)
      setExcludedSubs(cur=>cur.filter(id=>id!==displaced))
    }
    if(picker.kind==='dp'){
      const nextField={...field}
      Object.keys(nextField).forEach(pos=>{if(nextField[pos]===person.id)delete nextField[pos]})
      let nextSpecial={...special,DP:person.id,FLEX:special.FLEX===person.id?null:special.FLEX}
      applyStarterChange(nextField,nextSpecial,order)
    }
    if(picker.kind==='sub'){
      setExcludedSubs(cur=>cur.filter(id=>id!==person.id))
      setSubstitutes(cur=>cur.includes(person.id)?cur:[...cur,person.id])
    }
    setPicker(null)
  }
  function clearSelection(){
    if(picker.kind==='field'){
      const removed=field[picker.value]
      const nextField={...field};delete nextField[picker.value]
      let nextSpecial={...special}
      if(nextSpecial.FLEX===removed)nextSpecial={...nextSpecial,FLEX:null}
      applyStarterChange(nextField,nextSpecial,order)
      if(removed&&presentForBench(removed))setExcludedSubs(cur=>cur.filter(id=>id!==removed))
    }
    if(picker.kind==='dp'){
      applyStarterChange(field,{...special,DP:null,FLEX:null},order)
      if(special.DP&&presentForBench(special.DP))setExcludedSubs(cur=>cur.filter(id=>id!==special.DP))
    }
    setPicker(null)
  }
  function setFlex(id){
    if(!special.DP)return
    const nextSpecial={...special,FLEX:id}
    setSpecial(nextSpecial)
    setOrder(cur=>reconcileOrder(cur,field,nextSpecial))
  }
  function clearFlex(){
    const nextSpecial={...special,FLEX:null}
    setSpecial(nextSpecial)
    setOrder(cur=>reconcileOrder(cur,field,nextSpecial))
  }
  function removeSub(id){
    setSubstitutes(cur=>cur.filter(x=>x!==id))
    setExcludedSubs(cur=>cur.includes(id)?cur:[...cur,id])
  }
  function playerPosition(id){
    if(special.DP===id)return 'DP'
    return Object.entries(field).find(([,pid])=>pid===id)?.[0]||''
  }
  function moveOrder(from,to){
    if(from===null||to===null||from===to)return
    setOrder(cur=>{const next=[...cur];const [item]=next.splice(from,1);next.splice(to,0,item);return next})
  }
  function lineupParticipantIds(){
    return [...new Set([...fieldIds(),special.DP,special.FLEX,...substitutes].filter(Boolean))]
  }
  function lineupJerseyNumber(id){
    const override=String(jerseyOverrides?.[id]??'').trim()
    if(override)return override
    return String(player(id)?.jersey_number??'').trim()
  }
  function setLineupJerseyNumber(id,value){
    const clean=String(value??'').trim()
    const profileNumber=String(player(id)?.jersey_number??'').trim()
    setJerseyOverrides(cur=>{
      const next={...cur}
      if(!clean||clean===profileNumber)delete next[id]
      else next[id]=clean
      return next
    })
    setFeedback('')
  }
  function duplicateJerseyNumbers(){
    const byNumber=new Map()
    lineupParticipantIds().forEach(id=>{
      const p=player(id)
      const number=lineupJerseyNumber(id)
      if(!number)return
      const key=number.toLowerCase()
      const list=byNumber.get(key)||[]
      list.push({id,player:p,number})
      byNumber.set(key,list)
    })
    return [...byNumber.entries()].filter(([,list])=>list.length>1).map(([number,list])=>({number,players:list}))
  }
  function lineupValidationError(){
    const duplicates=duplicateJerseyNumbers()
    if(!duplicates.length)return ''
    return `Dubbel rugnummer in de line-up: ${duplicates.map(item=>`#${item.number} (${item.players.map(entry=>personName(entry.player)).join(' en ')})`).join(', ')}. Pas hieronder voor deze wedstrijd tijdelijk een rugnummer aan.`
  }
  async function save(){
    if(saving||busy)return
    if(isDraft){
      if(!draftName.trim()){setFeedback('Geef de concept-line-up een naam.');return}
      setSaving(true);setFeedback('')
      try{await onSaveDraft({name:draftName.trim(),field_positions:field,special_roles:{DP:special.DP,FLEX:special.FLEX,OPO:null,jersey_overrides:jerseyOverrides},batting_order:reconcileOrder(order,field,special),substitutes})}
      catch(e){setFeedback(e.message||'Opslaan mislukt.')}
      finally{setSaving(false)}
      return
    }
    const validationError=lineupValidationError()
    if(validationError){setFeedback(validationError);setTab('wbsc');return}
    setSaving(true);setFeedback('')
    const cleanOrder=reconcileOrder(order,field,special)
    const payload={event_key:key,team_id:Number(team.id),event_title:event.title,event_start:event.start,field_positions:field,special_roles:{DP:special.DP,FLEX:special.FLEX,OPO:null,jersey_overrides:jerseyOverrides},batting_order:cleanOrder,substitutes,updated_at:new Date().toISOString()}
    const {error}=await supabase.from('game_lineups').upsert(payload,{onConflict:'event_key,team_id'})
    if(!error)savedSnapshot.current=snapshot(field,special,jerseyOverrides,cleanOrder,excludedSubs,draftName)
    setSaving(false); setFeedback(error?error.message:'Line-up opgeslagen ✓')
  }
  function autoFillOrder(){setOrder(reconcileOrder([],field,special))}
  function pdfEscape(text=''){return String(text).replace(/\\/g,'\\\\').replace(/\(/g,'\\(').replace(/\)/g,'\\)').replace(/[^\x20-\xFF]/g,'?')}
  function buildLineupPdf(){
    const validationError=lineupValidationError()
    if(validationError){setFeedback(validationError);setTab('wbsc');return null}
    const officialOrder=reconcileOrder(order,field,special).slice(0,9)
    const rows=officialOrder.map((id,i)=>{const p=id?player(id):null;return {nr:String(i+1),name:p?(lineupJerseyNumber(id)?`#${lineupJerseyNumber(id)} `:'')+personName(p):'-',pos:p?playerPosition(id):''}})
    if(special.DP&&special.FLEX){const p=player(special.FLEX);if(p)rows.push({nr:'10',name:(lineupJerseyNumber(p.id)?`#${lineupJerseyNumber(p.id)} `:'')+personName(p),pos:`FLEX · ${playerPosition(p.id)}`})}
    const extras=substitutes.map((id,i)=>{const p=player(id);return p?{nr:`W${i+1}`,name:(lineupJerseyNumber(p.id)?`#${lineupJerseyNumber(p.id)} `:'')+personName(p),pos:normalizePlayerPositions(p).join('/')}:null}).filter(Boolean)
    const lines=[]
    const t=(x,y,size,text,bold=false)=>lines.push(`BT /F${bold?2:1} ${size} Tf ${x} ${y} Td (${pdfEscape(text)}) Tj ET`)
    t(48,800,18,'MIJN OG - LINE UP',true);t(48,780,11,team.name,true);t(48,765,9,event.title);t(48,750,9,formatShortDate(event.start))
    lines.push('0.85 G 48 735 m 547 735 l S')
    t(48,718,9,'#',true);t(82,718,9,'Naam',true);t(455,718,9,'Pos.',true)
    let y=700
    rows.forEach(r=>{t(48,y,9,r.nr);t(82,y,9,r.name||'-');t(455,y,9,r.pos||'');lines.push(`0.92 G 48 ${y-6} m 547 ${y-6} l S`);y-=24})
    if(extras.length){y-=6;t(48,y,9,'WISSELS',true);y-=20;extras.forEach(r=>{t(48,y,9,r.nr);t(82,y,9,r.name||'-');t(455,y,9,r.pos||'');lines.push(`0.92 G 48 ${y-6} m 547 ${y-6} l S`);y-=24})}
    const stream=lines.join('\n')
    const objects=[]
    objects.push('<< /Type /Catalog /Pages 2 0 R >>')
    objects.push('<< /Type /Pages /Kids [3 0 R] /Count 1 >>')
    objects.push('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 5 0 R /F2 6 0 R >> >> /Contents 4 0 R >>')
    objects.push(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`)
    objects.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>')
    objects.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>')
    let pdf='%PDF-1.4\n', offsets=[0]
    objects.forEach((obj,i)=>{offsets.push(pdf.length);pdf+=`${i+1} 0 obj\n${obj}\nendobj\n`})
    const xref=pdf.length;pdf+=`xref\n0 ${objects.length+1}\n0000000000 65535 f \n`;for(let i=1;i<offsets.length;i++)pdf+=String(offsets[i]).padStart(10,'0')+' 00000 n \n';pdf+=`trailer\n<< /Size ${objects.length+1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`
    return new Blob([new Uint8Array([...pdf].map(c=>c.charCodeAt(0)&255))],{type:'application/pdf'})
  }
  function canExport(){return !special.DP||!!special.FLEX}
  function exportPdf(){
    if(!canExport()){setFeedback('Kies in de slagvolgorde eerst welke veldspeelster FLEX is.');setTab('order');return}
    const blob=buildLineupPdf();if(!blob)return;const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=`line-up-${team.name}-${formatShortDate(event.start)}`.replace(/[^a-z0-9._-]+/gi,'-')+'.pdf';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1500)
  }
  async function sharePdf(){
    if(!canExport()){setFeedback('Kies in de slagvolgorde eerst welke veldspeelster FLEX is.');setTab('order');return}
    const blob=buildLineupPdf();if(!blob)return;const file=new File([blob],`line-up-${team.name}.pdf`,{type:'application/pdf'})
    if(navigator.share&&(!navigator.canShare||navigator.canShare({files:[file]}))){try{await navigator.share({title:`Line-up ${team.name}`,text:`Starting line-up · ${event.title}`,files:[file]});return}catch(e){if(e?.name==='AbortError')return}}
    exportPdf();setFeedback('PDF gedownload. Deel het bestand daarna via WhatsApp.')
  }

  const flexPlayer=special.FLEX?player(special.FLEX):null
  const selectableFlex=fieldIds().map(id=>player(id)).filter(Boolean)
  const removedBench=eligibleBench().filter(id=>excludedSubs.includes(id))

  return <div className="modal-backdrop lineup-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)requestClose()}}><section className="detail-modal lineup-modal og-lineup-editor" role="dialog" aria-modal="true" aria-label="Line-up maken"><DialogFocus onClose={requestClose}/><header className="detail-modal-header lineup-header"><div><p className="eyebrow orange">{isDraft?'CONCEPT LINE-UP':'STARTING LINE-UP'}</p><h2>{team.name}</h2><small>{isDraft?'Losse opstelling · niet gekoppeld aan een wedstrijd':event.title+' · '+formatShortDate(event.start)}</small></div><button className="sheet-icon-button" onClick={requestClose} disabled={saving} aria-label="Sluiten"><Icon name="close"/></button></header><div className="lineup-nav-wrap"><div className="lineup-tabs"><button type="button" aria-pressed={tab==='field'} className={tab==='field'?'active':''} onClick={()=>setTab('field')}>Opstelling</button><button type="button" aria-pressed={tab==='order'} className={'og-order-tab '+(tab==='order'?'active':'')} onClick={()=>setTab('order')}>Slagvolgorde</button><button type="button" aria-pressed={tab==='wbsc'} className={tab==='wbsc'?'active':''} onClick={()=>setTab('wbsc')}>Line-up</button></div></div><div className="detail-modal-body lineup-body">{isDraft&&<label className="og-lineup-title-field">Naam concept<input value={draftName} maxLength={120} onChange={e=>setDraftName(e.target.value)} placeholder="Bijv. Snelle line-up"/></label>}{busy?<p className="muted">Line-up laden…</p>:<>
    {tab!=='wbsc'&&<div className={'og-lineup-editor-grid '+(tab==='order'?'show-order':'')}><section className="og-lineup-field"><div className="softball-field">{LINEUP_FIELD_POSITIONS.map(pos=>{const p=player(field[pos]);return <button key={pos} className={`field-position field-${pos.toLowerCase()} ${p?'filled':''}`} onClick={()=>{setPickerSearch('');setPicker({kind:'field',value:pos,target:pos})}}><span>{pos}</span><strong>{p?teamDisplayName(p):'+'}</strong>{p&&lineupJerseyNumber(p.id)&&<small>#{lineupJerseyNumber(p.id)}{jerseyOverrides[p.id]?'*':''}</small>}</button>})}{(()=>{const p=player(special.DP);return <button className={`field-position field-dp ${p?'filled':''}`} onClick={()=>{setPickerSearch('');setPicker({kind:'dp',value:'DP',target:null})}}><span>DP</span><strong>{p?teamDisplayName(p):'+'}</strong>{p&&lineupJerseyNumber(p.id)&&<small>#{lineupJerseyNumber(p.id)}{jerseyOverrides[p.id]?'*':''}</small>}</button>})()}</div><div className="dp-help"><strong>DP</strong><span>De DP staat alleen in de slagvolgorde. Kies daarna bij Slagvolgorde welke veldspeelster FLEX is en dus niet slaat.</span></div></section>
    <section className="og-lineup-order"><div className="lineup-order-head"><div><h3>Slagvolgorde</h3><p>Alle starters uit het veld en de DP worden automatisch meegenomen. Sleep aan ≡ om de volgorde te wijzigen.</p></div><button className="secondary orange-outline" onClick={autoFillOrder}>Opnieuw uit veld</button></div>{special.DP&&<div className={`flex-selector flex-selector-compact ${special.FLEX?'complete':''}`}><div className="flex-inline-label"><span className="flex-kicker">FLEX</span><strong>Slaat niet</strong></div><div className="flex-select-wrap"><select value={special.FLEX||''} onChange={e=>e.target.value?setFlex(e.target.value):clearFlex()} aria-label="Kies FLEX speelster"><option value="">Kies veldspeelster…</option>{selectableFlex.map(p=><option key={p.id} value={p.id}>{lineupJerseyNumber(p.id)?`#${lineupJerseyNumber(p.id)} · `:''}{personName(p)} · {playerPosition(p.id)}</option>)}</select>{special.FLEX&&<button type="button" className="flex-clear" onClick={clearFlex} aria-label="Wis FLEX">×</button>}</div><small className="flex-inline-help">Blijft in het veld en staat als nummer 10 op de line-up.</small></div>}<div className="batting-order-list">{order.map((id,index)=>{const p=player(id);return <div key={id||index} className={`batting-order-row ${dragIndex===index?'dragging':''}`} onDragOver={e=>e.preventDefault()} onDrop={()=>{moveOrder(dragIndex,index);setDragIndex(null)}} data-order-index={index}><button type="button" className="drag-handle" aria-label="Sleep slagpositie" draggable onDragStart={e=>{setDragIndex(index);e.dataTransfer.effectAllowed='move'}} onDragEnd={()=>setDragIndex(null)} onContextMenu={e=>e.preventDefault()} onTouchStart={e=>{touchDragIndex.current=index;e.currentTarget.focus({preventScroll:true})}} onTouchMove={e=>{e.preventDefault();const touch=e.touches[0];const el=document.elementFromPoint(touch.clientX,touch.clientY)?.closest('[data-order-index]');if(el){const to=Number(el.dataset.orderIndex);if(Number.isFinite(to)&&to!==touchDragIndex.current){moveOrder(touchDragIndex.current,to);touchDragIndex.current=to}}}} onTouchEnd={()=>{touchDragIndex.current=null}}>≡</button><div className="batting-player-button"><span className="batting-number">{index+1}</span><span><strong>{p?personName(p):'—'}</strong><small>{p?`${lineupJerseyNumber(p.id)?`#${lineupJerseyNumber(p.id)} · `:''}${playerPosition(id)}`:''}</small>{isDraft&&(()=>{const r=lineupRates(statsRows.filter(row=>row.profile_id===id));return <small>PA {r.pa??'—'} · AVG {lineupRate(r.avg)} · OBP {lineupRate(r.obp)} · SLG {lineupRate(r.slg)}</small>})()}</span></div></div>})}</div>{special.DP&&special.FLEX&&flexPlayer&&<div className="flex-lineup-row"><span className="batting-number">10</span><span><strong>{personName(flexPlayer)}</strong><small>{lineupJerseyNumber(flexPlayer.id)?`#${lineupJerseyNumber(flexPlayer.id)} · `:''}{playerPosition(flexPlayer.id)} · FLEX · slaat niet</small></span></div>}<div className="lineup-subs"><div className="lineup-subs-head"><div><h3>Wissels</h3><p>{isDraft?'Alle overige speelsters uit de selectie staan hier automatisch.':'Iedere aanwezige speelster die geen starter is, staat hier automatisch.'}</p></div>{removedBench.length>0&&<button className="secondary orange-outline" onClick={()=>{setPickerSearch('');setPicker({kind:'sub',value:null,target:null})}}>+ Terugzetten</button>}</div>{substitutes.length===0?<p className="muted">Geen wissels in deze line-up.</p>:<div className="lineup-sub-list">{substitutes.map(id=>{const p=player(id);return p?<div key={id}><span className="lineup-player-number">{lineupJerseyNumber(p.id)||'—'}</span><span><strong>{personName(p)}</strong><small>{p.isLineupGuest?'Invaller · ':''}{normalizePlayerPositions(p).join(' / ')||'Geen positie'}</small></span><button onClick={()=>removeSub(id)} aria-label="Verwijder wissel">×</button></div>:null})}</div>}</div></section></div>}
    {tab==='wbsc'&&<div className="lineup-final">{lineupValidationError()&&<><div className="lineup-warning"><strong>Line-up niet geldig.</strong><br/>{lineupValidationError()}</div><div className="jersey-override-panel"><div className="jersey-override-head"><strong>Rugnummers voor deze wedstrijd</strong><small>Deze wijziging geldt alleen voor deze line-up en verandert het spelersprofiel niet.</small></div>{duplicateJerseyNumbers().flatMap(item=>item.players).filter((entry,index,list)=>list.findIndex(x=>x.id===entry.id)===index).map(entry=><label className="jersey-override-row" key={entry.id}><span><strong>{personName(entry.player)}</strong><small>Profiel: {entry.player?.jersey_number?`#${entry.player.jersey_number}`:'geen rugnummer'}</small></span><div><span>#</span><input inputMode="numeric" value={lineupJerseyNumber(entry.id)} onChange={e=>setLineupJerseyNumber(entry.id,e.target.value)} aria-label={`Tijdelijk rugnummer voor ${personName(entry.player)}`}/></div></label>)}</div></>}{special.DP&&!special.FLEX&&<div className="lineup-warning">Kies bij <strong>Slagvolgorde</strong> eerst welke veldspeelster FLEX is. Daarna is de officiële line-up compleet.</div>}<div className="wbsc-preview"><div className="wbsc-preview-title"><span>OG</span><div><strong>LINE UP</strong><small>{isDraft?draftName||'Concept':event.title}</small></div></div><div className="wbsc-grid"><div className="wbsc-row wbsc-head"><span>#</span><span>Naam</span><span>Pos.</span></div>{reconcileOrder(order,field,special).slice(0,9).map((id,index)=>{const p=player(id);return <div className="wbsc-row" key={id||index}><span>{index+1}</span><span>{p?`${lineupJerseyNumber(p.id)?`#${lineupJerseyNumber(p.id)} `:''}${personName(p)}`:'—'}</span><span>{id?playerPosition(id):''}</span></div>})}{special.DP&&special.FLEX&&flexPlayer&&<div className="wbsc-row flex-row"><span>10</span><span>{`${lineupJerseyNumber(flexPlayer.id)?`#${lineupJerseyNumber(flexPlayer.id)} `:''}${personName(flexPlayer)}`}</span><span>FLEX · {playerPosition(flexPlayer.id)}</span></div>}{substitutes.length>0&&<><div className="wbsc-section-label">Wissels</div>{substitutes.map((id,index)=>{const p=player(id);return p?<div className="wbsc-row substitute-row" key={id}><span>W{index+1}</span><span>{`${lineupJerseyNumber(p.id)?`#${lineupJerseyNumber(p.id)} `:''}${personName(p)}`}</span><span>{normalizePlayerPositions(p).join('/')}</span></div>:null})}</>}</div></div>{isDraft?<p className="muted">Koppel dit concept aan een wedstrijd voor de officiële PDF en WhatsApp-export.</p>:<div className="lineup-export-actions"><button className="secondary orange-outline" onClick={exportPdf}>Exporteer PDF</button><button className="whatsapp-share-button compact" onClick={sharePdf}><span className="whatsapp-mark">W</span><span><strong>PDF delen</strong><small>Kies WhatsApp in het deelmenu</small></span></button></div>}</div>}
    {isDraft&&(()=>{const r=lineupSummary({field_positions:field,special_roles:special,batting_order:order},statsRows);return <div className="og-card og-lineup-summary"><strong>Slagstatistieken · {r.coverage}/{r.count} met data</strong><p>AVG {lineupRate(r.avg)} · OBP {lineupRate(r.obp)} · SLG {lineupRate(r.slg)}</p><small>K% {lineupPct(r.kRate)} · BB% {lineupPct(r.bbRate)} · SB {r.sb??'—'}</small></div>})()}</>}</div><footer className="og-dialog-footer og-lineup-footer">{feedback?<div className="push-feedback" role="status">{feedback}</div>:<span className="og-muted">{fieldIds().length}/9 posities ingevuld</span>}<button className="primary lineup-save" disabled={saving||busy} onClick={save}>{saving?'Opslaan…':isDraft?'Concept opslaan':'Starting line-up opslaan'}</button></footer></section>
    {picker&&<div className="lineup-picker-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)setPicker(null)}}><section className="lineup-picker" role="dialog" aria-modal="true" aria-label="Kies een speelster"><DialogFocus onClose={()=>setPicker(null)}/><header><div><p className="eyebrow orange">{picker.kind==='sub'?'WISSELS':picker.kind==='dp'?'DP':`POSITIE ${picker.value}`}</p><h3>Kies een speelster</h3></div><button className="sheet-icon-button" onClick={()=>setPicker(null)} aria-label="Sluiten"><Icon name="close"/></button></header><PersonSearch value={pickerSearch} onChange={setPickerSearch} placeholder="Zoek speelster" /><div className="lineup-player-list">{sortedPlayers(picker.target).filter(person=>(picker.kind!=='sub'||removedBench.includes(person.id))&&personMatchesSearch(person,pickerSearch)).map(person=>{const status=attendanceMap[person.id];const pos=normalizePlayerPositions(person);const isAssigned=assignedIds.has(person.id)&&currentSelection!==person.id;const unavailable=status==='absent'||status==='injured';return <button key={person.id} className={`${isAssigned?'already-assigned':''} ${unavailable?'unavailable':''}`} onClick={()=>setSelection(person)}><span className="lineup-player-number">{lineupJerseyNumber(person.id)||'—'}</span><span><strong>{personName(person)}</strong><small>{person.isLineupGuest?`Invaller · `:''}{pos.join(' / ')||'Geen positie'} · {isDraft?'Selectie':attendanceStatusLabel(status)}</small></span>{isAssigned&&<em>Opgesteld</em>}</button>})}</div>{currentSelection&&<button className="lineup-remove" onClick={clearSelection}>Verwijder uit deze plek</button>}</section></div>}
  </div>
}
