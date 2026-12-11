'use client'

import { DialogFocus } from './dialog-focus'

import { useEffect, useRef, useState } from 'react'
import { personName, playerSportLine } from '../lib/people'
import { supabase } from '../lib/supabase'
import { analyzeSwingVideo, checkLivePose, checkSwingVideoQuality } from '../lib/swing-ai'
import { Icon, ProfileAvatar } from './ui'

export function SwingAnalyzerModal({ session, profile, accessLevel, team, players = [], profiles = [], memberships = [], onClose }) {
  const isAnalyzerAdmin = profile?.role === 'admin' || accessLevel === 'admin'
  const [view, setView] = useState('home')
  const [selectedPlayer, setSelectedPlayer] = useState(null)
  const [analyses, setAnalyses] = useState([])
  const [assignments, setAssignments] = useState([])
  const [permissions, setPermissions] = useState([])
  const [busy, setBusy] = useState(true)
  const [error, setError] = useState('')
  const [videoFile, setVideoFile] = useState(null)
  const [videoUrl, setVideoUrl] = useState('')
  const [exitVelocity, setExitVelocity] = useState('')
  const [coachNote, setCoachNote] = useState('')
  const [aiResult, setAiResult] = useState(null)
  const [aiProgress, setAiProgress] = useState({progress:0,label:''})
  const [analysisBusy, setAnalysisBusy] = useState(false)
  const [savedResult, setSavedResult] = useState(null)
  const [permissionBusy, setPermissionBusy] = useState(false)
  const [videoQuality, setVideoQuality] = useState(null)
  const [qualityBusy, setQualityBusy] = useState(false)
  const [bulkQueue, setBulkQueue] = useState([])
  const [bulkBusy, setBulkBusy] = useState(false)
  const [bulkProgress, setBulkProgress] = useState({current:0,total:0,label:''})
  const [bulkSessionId, setBulkSessionId] = useState(null)
  const bulkCancelRef = useRef(false)

  useEffect(() => { loadSwingData() }, [team?.id, accessLevel])
  useEffect(() => () => { if (videoUrl) URL.revokeObjectURL(videoUrl) }, [videoUrl])

  async function loadSwingData() {
    setBusy(true); setError('')
    const analysisQuery = supabase.from('swing_analyses').select('*').order('recorded_at', { ascending: false })
    const assignmentQuery = supabase.from('swing_analyzer_assignments').select('*')
    const permissionQuery = isAnalyzerAdmin ? supabase.from('swing_analyzer_permissions').select('*') : Promise.resolve({data:[],error:null})
    const [a, as, p] = await Promise.all([analysisQuery, assignmentQuery, permissionQuery])
    if (a.error) setError(`Swing Analyzer is nog niet ingericht in Supabase: ${a.error.message}`)
    setAnalyses(a.data || []); setAssignments(as.data || []); setPermissions(p.data || []); setBusy(false)
  }

  const allowedPlayerIds = new Set(isAnalyzerAdmin ? players.map(p=>p.id) : assignments.filter(a=>a.coach_id===session?.user?.id).map(a=>a.player_id))
  const allowedPlayers = players.filter(p => allowedPlayerIds.has(p.id))
  const playerAnalyses = (playerId) => analyses.filter(a => a.player_id === playerId)
  const latestFor = (playerId) => playerAnalyses(playerId)[0]
  const swingReportMetrics = ['head_stability','stride','posture','front_side','balance','load_timing','hip_lead','separation','hand_path']
  function swingAnalysisMetricValue(a,key){
    const value=Number(a?.metrics?.[key])
    return Number.isFinite(value)?value:null
  }
  function buildPlayerSwingReport(playerId){
    const list=playerAnalyses(playerId).filter(a=>a?.metrics&&Object.keys(a.metrics||{}).length)
    if(!list.length)return null
    const sessions=[]
    const sessionMap=new Map()
    list.forEach(a=>{
      const day=(a.recorded_at||'').slice(0,10)
      const key=a.session_id||a.analysis_meta?.bulk_session_id||day||String(a.id)
      if(!sessionMap.has(key)){const group={key,date:a.recorded_at,items:[]};sessionMap.set(key,group);sessions.push(group)}
      sessionMap.get(key).items.push(a)
    })
    const sessionMetric=(group,key)=>{
      const values=group.items.map(a=>swingAnalysisMetricValue(a,key)).filter(v=>v!==null)
      return values.length?values.reduce((sum,v)=>sum+v,0)/values.length:null
    }
    const weightedMetric=(key)=>{
      const weights=[.5,.3,.2], recent=sessions.slice(0,3)
      let total=0, weightTotal=0
      recent.forEach((group,index)=>{const value=sessionMetric(group,key);if(value!==null){total+=value*weights[index];weightTotal+=weights[index]}})
      return weightTotal?Math.round(total/weightTotal):null
    }
    const metricRows=swingReportMetrics.map(key=>{
      const current=weightedMetric(key)
      const latest=sessionMetric(sessions[0],key)
      const previous=sessions[1]?sessionMetric(sessions[1],key):null
      const change=latest!==null&&previous!==null?Math.round(latest-previous):null
      return {key,label:swingMetricCatalog[key]?.label||key,score:current,change}
    }).filter(row=>row.score!==null).sort((a,b)=>b.score-a.score)
    const scores=list.map(a=>Number(a.overall_score)).filter(Number.isFinite)
    const latestScores=sessions[0]?.items.map(a=>Number(a.overall_score)).filter(Number.isFinite)||[]
    const previousScores=sessions[1]?.items.map(a=>Number(a.overall_score)).filter(Number.isFinite)||[]
    const avg=arr=>arr.length?arr.reduce((sum,v)=>sum+v,0)/arr.length:null
    const latestOverall=avg(latestScores), previousOverall=avg(previousScores)
    const overall=Math.round(metricRows.length?metricRows.reduce((sum,r)=>sum+r.score,0)/metricRows.length:avg(scores)||0)
    const strongest=metricRows.slice(0,3)
    const focus=[...metricRows].sort((a,b)=>a.score-b.score).slice(0,3)
    const improved=metricRows.filter(r=>r.change!==null&&r.change>=3).sort((a,b)=>b.change-a.change)
    const declined=metricRows.filter(r=>r.change!==null&&r.change<=-3).sort((a,b)=>a.change-b.change)
    let update='Er is nog geen vorige sessie om de ontwikkeling mee te vergelijken.'
    if(sessions.length>1){
      const parts=[]
      if(improved[0])parts.push(`${improved[0].label} is het duidelijkst verbeterd (+${improved[0].change}).`)
      if(declined[0])parts.push(`${declined[0].label} vraagt extra aandacht (${declined[0].change}).`)
      if(!parts.length&&latestOverall!==null&&previousOverall!==null){
        const diff=Math.round(latestOverall-previousOverall)
        parts.push(Math.abs(diff)<3?'De laatste sessie is technisch ongeveer stabiel ten opzichte van de vorige.':`De gemiddelde sessiescore is ${diff>0?'gestegen':'gedaald'} met ${Math.abs(diff)} punten.`)
      }
      update=parts.join(' ')
    }
    const conclusion=focus.length?`De belangrijkste trainingsprioriteit is ${focus[0].label.toLowerCase()}. ${strongest[0]?`${strongest[0].label} is momenteel het meest stabiele onderdeel.`:''}`:'Er zijn nog onvoldoende vergelijkbare technische metingen.'
    return {count:list.length,sessionCount:sessions.length,overall,metricRows,strongest,focus,update,conclusion,lastUpdated:list[0]?.recorded_at}
  }

  function openNew(person) {
    setSelectedPlayer(person); setVideoFile(null); setVideoUrl(''); setExitVelocity(''); setCoachNote(''); setAiResult(null); setAiProgress({progress:0,label:''}); setSavedResult(null); setVideoQuality(null); setQualityBusy(false); setBulkQueue([]); setBulkBusy(false); setBulkProgress({current:0,total:0,label:''}); setBulkSessionId(null); bulkCancelRef.current=false; setView('new')
  }
  async function pickVideo(file) {
    if (!file) return
    setBulkQueue([]); setBulkSessionId(null); setBulkProgress({current:0,total:0,label:''})
    if (videoUrl) URL.revokeObjectURL(videoUrl)
    setVideoFile(file); setVideoUrl(URL.createObjectURL(file)); setAiResult(null); setAiProgress({progress:0,label:''}); setVideoQuality(null); setQualityBusy(true); setError('')
    try{
      const quality=await checkSwingVideoQuality(file)
      setVideoQuality(quality)
      if(quality?.status==='red') setError('Deze video is onvoldoende betrouwbaar voor AI-analyse. Neem opnieuw op met het volledige lichaam zichtbaar.')
    }catch(err){setVideoQuality({status:'orange',confidence:0,message:'Kwaliteitscontrole niet volledig uitgevoerd',detail:err?.message||'Controleer de opname handmatig.'})}
    finally{setQualityBusy(false)}
  }
  function parseBlastSwingFile(file){
    const name=file?.name||''
    const match=name.match(/^(\d{4})-(\d{2})-(\d{2})-(\d{2})-(\d{2})-(\d{2})_(.+?)_(?:turbo_)?softball-swing_([0-9a-f-]{36})\.(mov|mp4)$/i)
    if(!match)return {source:'video_upload',sourceSwingId:null,sourceAccount:null,recordedAt:null,isBlast:false}
    const [,year,month,day,hour,minute,second,account,id]=match
    const local=new Date(Number(year),Number(month)-1,Number(day),Number(hour),Number(minute),Number(second))
    return {source:'blast_softball',sourceSwingId:id.toLowerCase(),sourceAccount:account,recordedAt:local.toISOString(),isBlast:true}
  }
  function makeSessionId(){
    try{return crypto.randomUUID()}catch{return `swing-${Date.now()}-${Math.random().toString(16).slice(2)}`}
  }
  function pickVideos(fileList){
    const files=Array.from(fileList||[]).filter(file=>file?.type?.startsWith('video/')||/\.(mov|mp4)$/i.test(file?.name||''))
    if(!files.length)return
    if(files.length===1){pickVideo(files[0]);return}
    if(videoUrl)URL.revokeObjectURL(videoUrl)
    setVideoFile(null);setVideoUrl('');setAiResult(null);setVideoQuality(null);setQualityBusy(false);setError('')
    const existingIds=new Set(analyses.map(a=>a.source_swing_id||a.analysis_meta?.source_swing_id).filter(Boolean))
    const sessionId=makeSessionId();setBulkSessionId(sessionId)
    setBulkQueue(files.map((file,index)=>{const meta=parseBlastSwingFile(file);return {key:`${file.name}-${file.size}-${file.lastModified}-${index}`,file,meta,status:meta.sourceSwingId&&existingIds.has(meta.sourceSwingId)?'duplicate':'ready',error:null,score:null}}))
    setBulkProgress({current:0,total:files.length,label:''})
  }
  function resultScoreInfo(result){
    if(!result)return {overall:0,focus:[]}
    const metrics=result.metrics||{}
    const confidences=result.confidences||{}
    const sorted=Object.entries(metrics).filter(([key])=>(confidences[key]??0)>=45).sort((a,b)=>Number(a[1])-Number(b[1]))
    const focus=sorted.slice(0,3).map(([key,score])=>({ key, score:Number(score), confidence:confidences[key], ...swingMetricCatalog[key], feedback:result.observations?.[key]||swingMetricCatalog[key]?.feedback }))
    return {overall:result.overall||0,focus}
  }
  function withTimeout(promise,ms,message){
    let timer
    return Promise.race([promise,new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error(message)),ms)})]).finally(()=>clearTimeout(timer))
  }
  function stopBulkAnalysis(){
    bulkCancelRef.current=true
    setBulkProgress(prev=>({...prev,label:'Stoppen na huidige stap…'}))
  }
  function retryBulkItem(key){
    if(bulkBusy)return
    setBulkQueue(prev=>prev.map(q=>q.key===key?{...q,status:'ready',error:null,score:null}:q))
  }
  async function analyzeBulkQueue(){
    if(!selectedPlayer||bulkBusy||!bulkQueue.length)return
    bulkCancelRef.current=false
    setBulkBusy(true);setError('')
    const total=bulkQueue.filter(item=>item.status!=='duplicate'&&item.status!=='done').length
    let current=0
    const newAnalyses=[]
    for(const item of bulkQueue){
      if(item.status==='duplicate'||item.status==='done')continue
      if(bulkCancelRef.current)break
      current+=1
      setBulkProgress({current,total,label:`${item.file.name} controleren…`})
      setBulkQueue(prev=>prev.map(q=>q.key===item.key?{...q,status:'checking',error:null}:q))
      try{
        const quality=await withTimeout(checkSwingVideoQuality(item.file),30000,'Kwaliteitscontrole duurde langer dan 30 seconden. Het videobestand kon niet goed worden uitgelezen.')
        if(bulkCancelRef.current){setBulkQueue(prev=>prev.map(q=>q.key===item.key?{...q,status:'ready',error:'Analyse gestopt door gebruiker.'}:q));break}
        if(quality?.status==='red')throw new Error(quality?.detail?`Kwaliteitscontrole afgekeurd: ${quality.detail}`:'Kwaliteitscontrole afgekeurd: onvoldoende betrouwbaar voor AI-analyse.')
        setBulkQueue(prev=>prev.map(q=>q.key===item.key?{...q,status:'analyzing',quality}:q))
        const result=await withTimeout(analyzeSwingVideo(item.file,(progress)=>setBulkProgress({current,total,label:`${item.file.name} · ${progress?.label||'Analyseren…'}`})),90000,'AI-analyse duurde langer dan 90 seconden. Waarschijnlijk kon een videoframe of het AI-model niet verder worden verwerkt.')
        if(bulkCancelRef.current){setBulkQueue(prev=>prev.map(q=>q.key===item.key?{...q,status:'ready',error:'Analyse gestopt door gebruiker.'}:q));break}
        const {overall,focus}=resultScoreInfo(result)
        const meta=item.meta||{}
        const payload={player_id:selectedPlayer.id,coach_id:session.user.id,team_id:team?.id||null,recorded_at:meta.recordedAt||new Date(item.file.lastModified||Date.now()).toISOString(),overall_score:overall,metrics:result.metrics,focus,exit_velocity:null,coach_note:null,metric_confidence:result.confidences||{},analysis_meta:{...(result.meta||{}),observations:result.observations||{},video_quality:quality||null,source_filename:item.file.name,source_account:meta.sourceAccount||null,source_swing_id:meta.sourceSwingId||null,bulk_session_id:bulkSessionId},analysis_version:'pose-ai-v1.2',source:meta.source||'video_upload',source_swing_id:meta.sourceSwingId||null,source_filename:item.file.name,session_id:bulkSessionId}
        const {data,error:insertError}=await withTimeout(supabase.from('swing_analyses').insert(payload).select().single(),20000,'Opslaan in MijnOG duurde te lang. Controleer de internetverbinding en probeer deze swing opnieuw.')
        if(insertError){
          if(insertError.code==='23505'){setBulkQueue(prev=>prev.map(q=>q.key===item.key?{...q,status:'duplicate',error:null}:q));continue}
          throw new Error(`Opslaan mislukt: ${insertError.message||'onbekende databasefout'}`)
        }
        newAnalyses.push(data)
        setBulkQueue(prev=>prev.map(q=>q.key===item.key?{...q,status:'done',score:Math.round(data.overall_score),error:null}:q))
      }catch(err){
        const reason=err?.message||'Analyse mislukt zonder foutmelding.'
        setBulkQueue(prev=>prev.map(q=>q.key===item.key?{...q,status:'error',error:reason}:q))
      }
    }
    if(newAnalyses.length)setAnalyses(prev=>[...newAnalyses.reverse(),...prev])
    const stopped=bulkCancelRef.current
    setBulkProgress({current:Math.min(current,total),total,label:stopped?'Bulk-analyse gestopt':'Bulk-analyse afgerond'})
    setBulkBusy(false)
    bulkCancelRef.current=false
  }
  function scoreInfo() { return resultScoreInfo(aiResult) }
  async function runAiAnalysis(){
    if(!videoFile){setError('Film of kies eerst een swingvideo.');return}
    if(videoQuality?.status==='red'){setError('Deze opname is onvoldoende betrouwbaar. Neem eerst een nieuwe video op.');return}
    setAnalysisBusy(true); setError(''); setAiResult(null); setAiProgress({progress:1,label:'AI voorbereiden…'})
    try{
      const result=await analyzeSwingVideo(videoFile,setAiProgress)
      setAiResult(result)
    }catch(err){setError(err?.message||'De AI-analyse kon niet worden uitgevoerd.')}
    finally{setAnalysisBusy(false)}
  }
  async function saveAnalysis() {
    if (!selectedPlayer) return
    if(!aiResult){setError('Start eerst de AI-analyse van de video.');return}
    const {overall,focus}=scoreInfo(); setBusy(true); setError('')
    const sourceMeta=parseBlastSwingFile(videoFile)
    const payload={ player_id:selectedPlayer.id, coach_id:session.user.id, team_id:team?.id || null, recorded_at:sourceMeta.recordedAt||new Date().toISOString(), exit_velocity:exitVelocity?Number(exitVelocity):null, overall_score:overall, metrics:aiResult.metrics, focus, coach_note:coachNote.trim()||null, metric_confidence:aiResult.confidences||{}, analysis_meta:{...(aiResult.meta||{}),observations:aiResult.observations||{},video_quality:videoQuality||null,source_filename:videoFile?.name||null,source_account:sourceMeta.sourceAccount||null,source_swing_id:sourceMeta.sourceSwingId||null}, analysis_version:'pose-ai-v1.1', source:sourceMeta.source||'video_upload', source_swing_id:sourceMeta.sourceSwingId||null, source_filename:videoFile?.name||null }
    const {data,error}=await supabase.from('swing_analyses').insert(payload).select().single()
    if(error){setError(error.message);setBusy(false);return}
    setSavedResult(data); setAnalyses(prev=>[data,...prev]); setBusy(false); setView('result')
  }
  async function setCoachAccess(coachId, level) {
    setPermissionBusy(true); setError('')
    const {error}=await supabase.from('swing_analyzer_permissions').upsert({profile_id:coachId,access_level:level,granted_by:session.user.id,updated_at:new Date().toISOString()},{onConflict:'profile_id'})
    if(error) setError(error.message); else await loadSwingData(); setPermissionBusy(false)
  }
  async function toggleAssignment(coachId, playerId, checked) {
    setPermissionBusy(true); setError('')
    const q=checked ? supabase.from('swing_analyzer_assignments').upsert({coach_id:coachId,player_id:playerId,assigned_by:session.user.id},{onConflict:'coach_id,player_id'}) : supabase.from('swing_analyzer_assignments').delete().eq('coach_id',coachId).eq('player_id',playerId)
    const {error}=await q
    if(error) setError(error.message); else await loadSwingData(); setPermissionBusy(false)
  }
  const allCoachIds=[...new Set(memberships.filter(m=>m.member_role==='coach').map(m=>m.profile_id))]
  const coaches=allCoachIds.map(id=>profiles.find(p=>p.id===id)).filter(Boolean)

  return <div className="swing-layer"><section className="swing-shell" role="dialog" aria-modal="true" aria-label="Swing Analyzer"><DialogFocus onClose={()=>{if(!analysisBusy&&!bulkBusy&&!permissionBusy&&!qualityBusy){if(view==='home')onClose();else setView('home')}}} closeOnEscape={!analysisBusy&&!bulkBusy&&!permissionBusy&&!qualityBusy}/>
    <header className="swing-topbar"><button className="swing-icon-btn" disabled={analysisBusy||bulkBusy||permissionBusy||qualityBusy} aria-label={view==='home'?'Sluiten':'Terug'} onClick={()=>view==='home'?onClose():setView('home')}><Icon name={view==='home'?'close':'back'}/></button><div><p className="eyebrow orange">MIJN OG</p><h2>Swing Analyzer <span>V1.3</span></h2></div>{isAnalyzerAdmin?<button className={`swing-admin-btn ${view==='access'?'active':''}`} onClick={()=>setView('access')}><Icon name="lock"/></button>:<span className="swing-icon-spacer"/>}</header>
    <div className="swing-body">
      <div className="swing-advisory"><Icon name="info"/><span><strong>Coachhulpmiddel</strong> De analyse ondersteunt jouw observatie en is niet leidend. Beoordeel altijd zelf de volledige swing en context.</span></div>
      {error && <div className="notice error">{error}</div>}
      {busy && view==='home' ? <div className="swing-loading">Analyses laden…</div> : <>
        {view==='home' && <>
          <section className="swing-hero"><div><p className="eyebrow">TEAM</p><h3>{team?.name || 'Mijn OG'}</h3><p>{allowedPlayers.length} speelster{allowedPlayers.length===1?'':'s'} beschikbaar</p></div><span className="swing-hero-mark"><Icon name="swing"/></span></section>
          <div className="swing-section-head"><div><p className="eyebrow orange">SPEELSTERS</p><h3>Kies een speelster</h3></div></div>
          <div className="swing-player-list">{allowedPlayers.map(person=>{const last=latestFor(person.id);return <button key={person.id} onClick={()=>{setSelectedPlayer(person);setView('player')}}><ProfileAvatar person={person} size="small"/><span><strong>{personName(person)}</strong><small>{last?`Laatste analyse ${formatSwingDate(last.recorded_at)}`:'Nog geen analyse'}</small></span>{last?<b className="swing-mini-score">{Math.round(last.overall_score)}</b>:<span className="swing-new-pill">Nieuw</span>}<Icon name="chevron"/></button>})}{!allowedPlayers.length&&<div className="swing-empty"><Icon name="lock"/><strong>Geen speelsters toegewezen</strong><p>Een Analyzer Admin kan speelsters aan jouw account koppelen.</p></div>}</div>
        </>}
        {view==='player' && selectedPlayer && <>
          <section className="swing-player-head"><ProfileAvatar person={selectedPlayer} size="large"/><div><p className="eyebrow orange">SWINGPROFIEL</p><h3>{personName(selectedPlayer)}</h3><p>{playerSportLine(selectedPlayer)}</p></div></section>
          <button className="swing-primary" onClick={()=>openNew(selectedPlayer)}><Icon name="camera"/> Nieuwe swing analyseren</button>
          {(()=>{const report=buildPlayerSwingReport(selectedPlayer.id);return report?<section className="swing-total-report"><div className="swing-report-head"><div><p className="eyebrow orange">TOTAALRAPPORT</p><h3>Ontwikkeling</h3><small>Automatisch bijgewerkt · {report.count} swings · {report.sessionCount} sessies</small></div><b className="swing-report-score">{report.overall}</b></div><p className="swing-report-update"><strong>Sinds de vorige sessie</strong>{report.update}</p><div className="swing-report-columns"><div><strong>Sterke punten</strong>{report.strongest.map(row=><span key={row.key}>{row.label}<b>{row.score}{row.change!==null&&<em className={row.change>=3?'up':row.change<=-3?'down':''}>{row.change>0?'+':''}{row.change}</em>}</b></span>)}</div><div><strong>Aandachtspunten</strong>{report.focus.map(row=><span key={row.key}>{row.label}<b>{row.score}{row.change!==null&&<em className={row.change>=3?'up':row.change<=-3?'down':''}>{row.change>0?'+':''}{row.change}</em>}</b></span>)}</div></div><div className="swing-report-priority"><strong>Coachconclusie</strong><p>{report.conclusion}</p>{report.focus.length>0&&<ol>{report.focus.map(row=><li key={row.key}>{swingMetricCatalog[row.key]?.drillDetails?.name||row.label}</li>)}</ol>}</div><small className="swing-report-foot">Recente sessies wegen zwaarder: 50% laatste · 30% vorige · 20% oudere sessie. Eén losse swing overschrijft het totaalbeeld niet.</small></section>:<section className="swing-total-report empty"><p className="eyebrow orange">TOTAALRAPPORT</p><h3>Nog onvoldoende data</h3><p>Na de eerste opgeslagen swinganalyse verschijnt hier automatisch het doorlopende spelersrapport.</p></section>})()}
          <div className="swing-section-head"><div><p className="eyebrow orange">HISTORIE</p><h3>Analyses</h3></div></div>
          <div className="swing-history">{playerAnalyses(selectedPlayer.id).map(a=><article key={a.id}><div className="swing-score-orb">{Math.round(a.overall_score)}</div><div><strong>{formatSwingDate(a.recorded_at)}</strong><small>{a.focus?.[0]?.label || 'Coachinganalyse'}{a.exit_velocity?` · Exit velo ${a.exit_velocity}`:''}</small></div><button onClick={()=>{setSavedResult(a);setView('result')}}><Icon name="chevron"/></button></article>)}{!playerAnalyses(selectedPlayer.id).length&&<p className="muted">Nog geen swinganalyses opgeslagen.</p>}</div>
        </>}
        {view==='new' && selectedPlayer && <>
          <div className="swing-section-head"><div><p className="eyebrow orange">NIEUWE ANALYSE</p><h3>{personName(selectedPlayer)}</h3></div></div>
          <section className="swing-capture-card"><SwingCameraCapture videoUrl={videoUrl} onVideo={pickVideo} onVideos={pickVideos} videoQuality={videoQuality} qualityBusy={qualityBusy}/>{videoFile&&<small className="swing-file-name">{videoFile.name} · {(videoFile.size/1024/1024).toFixed(1)} MB · wordt niet opgeslagen</small>}{bulkQueue.length>1&&<div className="swing-bulk"><div className="swing-bulk-head"><span><strong>{bulkQueue.length} swings geselecteerd</strong><small>Alle video’s worden gekoppeld aan {personName(selectedPlayer)}.</small></span><b>{bulkQueue.filter(i=>i.status==='done').length}/{bulkQueue.filter(i=>i.status!=='duplicate').length}</b></div><div className="swing-bulk-list">{bulkQueue.map(item=><article key={item.key} className={`status-${item.status}`}><span><strong>{item.meta?.recordedAt?new Date(item.meta.recordedAt).toLocaleTimeString('nl-NL',{hour:'2-digit',minute:'2-digit',second:'2-digit'}):item.file.name}</strong><small>{item.meta?.isBlast?'Blast Softball':item.file.name}</small>{item.error&&<em className="swing-bulk-error">{item.error}</em>}</span><div className="swing-bulk-state"><b>{item.status==='duplicate'?'Bestaat al':item.status==='checking'?'Controleren':item.status==='analyzing'?'Analyseren':item.status==='done'?`${item.score}/100`:item.status==='error'?'Mislukt':'Klaar'}</b>{item.status==='error'&&!bulkBusy&&<button type="button" onClick={()=>retryBulkItem(item.key)}>Opnieuw</button>}</div></article>)}</div>{bulkBusy&&<div className="swing-ai-progress swing-bulk-progress"><div><i style={{width:`${bulkProgress.total?Math.round((bulkProgress.current/bulkProgress.total)*100):0}%`}}/></div><strong>{bulkProgress.label||'Analyseren…'}</strong><small>{bulkProgress.current}/{bulkProgress.total}</small></div>}<div className="swing-bulk-actions"><button className="swing-primary" disabled={bulkBusy||!bulkQueue.some(i=>i.status==='ready'||i.status==='error')} onClick={analyzeBulkQueue}><Icon name="swing"/>{bulkBusy?'Swings analyseren…':'Alle nieuwe swings analyseren & opslaan'}</button>{bulkBusy&&<button type="button" className="swing-secondary swing-stop-bulk" onClick={stopBulkAnalysis}>Stop analyse</button>}</div><p className="swing-help swing-bulk-note">Blast-bestandsnamen worden alleen gebruikt voor datum/tijd en duplicaatcontrole. De gekozen MijnOG-speelster blijft altijd leidend.</p></div>}</section>
          {!bulkQueue.length&&<section className="swing-ai-card"><div className="swing-section-head compact"><div><p className="eyebrow orange">AI-VIDEOANALYSE</p><h3>Automatische swinganalyse</h3></div>{aiResult&&<span>{aiResult.overall}/100</span>}</div><p className="swing-help">De AI volgt lichaamslandmarks door de video en berekent automatisch technische indicatoren. De uitkomst is een coachhulpmiddel en geen biomechanische waarheid.</p>{analysisBusy?<div className="swing-ai-progress"><div><i style={{width:`${aiProgress.progress||0}%`}}/></div><strong>{aiProgress.label||'Analyseren…'}</strong><small>{aiProgress.progress||0}%</small></div>:!aiResult?<button className="swing-primary swing-ai-start" disabled={!videoFile||qualityBusy||videoQuality?.status==='red'} onClick={runAiAnalysis}><Icon name="swing"/> AI-analyse starten</button>:<><div className="swing-ai-ok"><strong>AI-analyse gereed</strong><small>Pose confidence {aiResult.meta?.pose_confidence??'—'}% · contactmoment is een AI-proxy</small></div><div className="swing-ai-metric-list">{Object.entries(aiResult.metrics||{}).map(([key,value])=>{const conf=aiResult.confidences?.[key]??0;const info=swingMetricCatalog[key]||{};return <article key={key}><span><strong>{info.label||key}</strong><small>{conf>=80?'Hoge':conf>=60?'Redelijke':'Lage'} betrouwbaarheid · {conf}%</small></span><b>{value}</b><div><i style={{width:`${Math.max(0,Math.min(100,Number(value)))}%`}}/></div><p className="swing-metric-observation"><b>Waarneming:</b> {metricObservationFromAnalysis(key,value,aiResult)}</p><p className="swing-metric-explain"><b>Basisdoel:</b> {info.goal}</p><p className="swing-metric-explain"><b>Wat houdt dit in?</b> {info.explanation||info.hint}</p></article>})}</div><button className="swing-secondary swing-ai-again" onClick={runAiAnalysis}>Opnieuw analyseren</button></>}</section>}
          {!bulkQueue.length&&<div className="form-stack swing-extra"><label>Exit velo <span>(optioneel)</span><input type="number" inputMode="decimal" value={exitVelocity} onChange={e=>setExitVelocity(e.target.value)} placeholder="Bijv. 92"/></label><label>Coachnotitie <span>(optioneel)</span><textarea rows="3" value={coachNote} onChange={e=>setCoachNote(e.target.value)} placeholder="Wat zie jij in deze swing?"/></label></div>}
          {!bulkQueue.length&&<button className="swing-primary" disabled={busy||analysisBusy||!aiResult} onClick={saveAnalysis}>{busy?'Opslaan…':!aiResult?'Eerst AI-analyse uitvoeren':'AI-analyse opslaan'}</button>}
        </>}
        {view==='result' && savedResult && <SwingResult analysis={savedResult} player={profiles.find(p=>p.id===savedResult.player_id)||selectedPlayer} onNew={()=>openNew(profiles.find(p=>p.id===savedResult.player_id)||selectedPlayer)} />}
        {view==='access' && isAnalyzerAdmin && <>
          <div className="swing-section-head"><div><p className="eyebrow orange">TOEGANG</p><h3>Analyzer coaches</h3></div></div><p className="swing-help">Alleen toegewezen coaches zien de module. Analyzer Coaches zien uitsluitend de speelsters die hieronder aan hen zijn gekoppeld.</p>
          <div className="swing-access-list">{coaches.map(coach=>{const perm=permissions.find(p=>p.profile_id===coach.id);const level=perm?.access_level||'none';const assigned=new Set(assignments.filter(a=>a.coach_id===coach.id).map(a=>a.player_id));return <article key={coach.id}><div className="swing-access-head"><ProfileAvatar person={coach} size="small"/><span><strong>{personName(coach)}</strong><small>{level==='admin'?'Analyzer Admin':level==='coach'?'Analyzer Coach':'Geen toegang'}</small></span><select disabled={permissionBusy} value={level} onChange={e=>setCoachAccess(coach.id,e.target.value)}><option value="none">Geen toegang</option><option value="coach">Analyzer Coach</option><option value="admin">Analyzer Admin</option></select></div>{level==='coach'&&<div className="swing-assignment-grid">{players.map(player=><label key={player.id}><input type="checkbox" checked={assigned.has(player.id)} disabled={permissionBusy} onChange={e=>toggleAssignment(coach.id,player.id,e.target.checked)}/><span>{personName(player)}</span></label>)}</div>}</article>})}{!coaches.length&&<p className="muted">Geen coaches gevonden.</p>}</div>
        </>}
      </>}
    </div>
  </section></div>
}

export function SwingCameraCapture({videoUrl,onVideo,onVideos,videoQuality,qualityBusy}){
  const liveRef=useRef(null), streamRef=useRef(null), recorderRef=useRef(null), chunksRef=useRef([])
  const [cameraOpen,setCameraOpen]=useState(false),[recording,setRecording]=useState(false),[cameraError,setCameraError]=useState(''),[liveQuality,setLiveQuality]=useState(null)
  useEffect(()=>()=>stopCamera(),[])
  useEffect(()=>{
    if(!cameraOpen)return
    let active=true,busy=false
    const tick=async()=>{
      if(!active||busy||!liveRef.current?.videoWidth)return
      busy=true
      try{const q=await checkLivePose(liveRef.current);if(active)setLiveQuality(q)}catch{}finally{busy=false}
    }
    tick();const id=setInterval(tick,450)
    return()=>{active=false;clearInterval(id)}
  },[cameraOpen])
  async function openCamera(){
    setCameraError('');setLiveQuality(null)
    try{
      if(!navigator.mediaDevices?.getUserMedia) throw new Error('Live camera is in deze browser niet beschikbaar.')
      const stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'},width:{ideal:1280},height:{ideal:720}},audio:false})
      streamRef.current=stream;setCameraOpen(true)
      requestAnimationFrame(()=>{if(liveRef.current){liveRef.current.srcObject=stream;liveRef.current.play().catch(()=>{})}})
    }catch(e){setCameraError('Live camera kon niet worden geopend. Gebruik hieronder “Telefooncamera” of kies een bestaande video.')}
  }
  function stopCamera(){
    try{if(recorderRef.current?.state==='recording')recorderRef.current.stop()}catch{}
    streamRef.current?.getTracks?.().forEach(t=>t.stop());streamRef.current=null;setCameraOpen(false);setRecording(false);setLiveQuality(null)
  }
  function startRecording(){
    if(!streamRef.current)return
    chunksRef.current=[]
    try{
      const candidates=['video/mp4;codecs=h264','video/mp4','video/webm;codecs=vp9','video/webm']
      const mime=candidates.find(t=>window.MediaRecorder?.isTypeSupported?.(t))||''
      const rec=mime?new MediaRecorder(streamRef.current,{mimeType:mime}):new MediaRecorder(streamRef.current)
      recorderRef.current=rec
      rec.ondataavailable=e=>{if(e.data?.size)chunksRef.current.push(e.data)}
      rec.onstop=()=>{
        const type=rec.mimeType||chunksRef.current[0]?.type||'video/webm', ext=type.includes('mp4')?'mp4':'webm'
        const blob=new Blob(chunksRef.current,{type})
        if(blob.size)onVideo(new File([blob],`swing-${Date.now()}.${ext}`,{type}))
        stopCamera()
      }
      rec.start();setRecording(true)
    }catch(e){setCameraError('Opnemen in de live camera wordt op dit toestel niet ondersteund. Gebruik “Telefooncamera”.')}
  }
  function stopRecording(){try{recorderRef.current?.stop()}catch{} setRecording(false)}
  const box=liveQuality?.box
  const quality=liveQuality||{status:'red',message:'Zoek speelster…',detail:'Ga volledig in beeld staan.'}
  return <>
    {cameraOpen?<div className={`swing-live-camera quality-${quality.status}`}><video ref={liveRef} muted playsInline autoPlay/><div className="swing-live-overlay"><span className="swing-ground-line"/>{box&&<span className={`swing-pose-box ${quality.status}`} style={{left:`${box.x*100}%`,top:`${box.y*100}%`,width:`${box.width*100}%`,height:`${box.height*100}%`}}/>}<div className={`swing-live-quality ${quality.status}`}><strong>{quality.message}</strong><small>{quality.detail}</small><b>{quality.confidence||0}% pose</b></div></div><div className="swing-live-controls">{!recording?<button className="swing-record" onClick={startRecording}><i/> Opname starten</button>:<button className="swing-record recording" onClick={stopRecording}><i/> Stop opname</button>}<button className="swing-camera-close" onClick={stopCamera}>Sluiten</button></div></div>:videoUrl?<div className="swing-preview-wrap"><video className="swing-preview" src={videoUrl} controls playsInline/>{qualityBusy?<div className="swing-preview-tip">Opnamekwaliteit controleren…</div>:videoQuality?<div className={`swing-video-quality ${videoQuality.status}`}><strong>{videoQuality.message}</strong><small>{videoQuality.detail}</small><b>{videoQuality.confidence||0}% pose</b></div>:null}</div>:<div className="swing-video-empty"><Icon name="camera"/><strong>Film vanuit vast zijaanzicht</strong><small>Camera op ongeveer heuphoogte · hele speler én volledige knuppel in beeld</small></div>}
    <div className="swing-capture-instructions"><strong>AI-opnamecheck</strong><div><span>1</span><p><b>Groen</b> = lichaam betrouwbaar herkend en goed gekaderd.</p></div><div><span>2</span><p><b>Oranje</b> = analyse mogelijk, maar een deel is minder betrouwbaar.</p></div><div><span>3</span><p><b>Rood</b> = AI-analyse wordt geblokkeerd; neem opnieuw op.</p></div><p className="swing-bat-note">Let op: V1 controleert de lichaamshouding automatisch. De volledige knuppel moet je nog visueel binnen beeld houden.</p></div>
    {cameraError&&<div className="notice warning">{cameraError}</div>}
    <div className="swing-file-actions"><button className="swing-primary" type="button" onClick={openCamera}><Icon name="camera"/> Live camera</button><label className="swing-secondary">Telefooncamera<input type="file" accept="video/*" capture="environment" onChange={e=>onVideo(e.target.files?.[0])}/></label><label className="swing-secondary swing-multi-upload">Video's kiezen<input type="file" accept="video/*,.mov,.mp4" multiple onChange={e=>{onVideos?.(e.target.files);e.target.value=''}}/></label></div>
  </>
}

export function SwingResult({analysis,player,onNew}) {
  const metrics=analysis.metrics||{}, focus=analysis.focus||[]
  return <div className="swing-result"><section className="swing-result-hero"><div><p className="eyebrow">ANALYSERESULTAAT</p><h3>{personName(player)}</h3><p>{formatSwingDate(analysis.recorded_at)}</p></div><div className="swing-big-score"><strong>{Math.round(analysis.overall_score)}</strong><small>/100</small></div></section><p className="swing-result-note">AI-ondersteunde videoanalyse. Gebruik dit als coachhulpmiddel; de score is niet leidend en geen laboratoriummeting.</p>
    <div className="swing-score-grid">{Object.entries(metrics).map(([key,value])=>{const conf=analysis.metric_confidence?.[key];const info=swingMetricCatalog[key]||{};return <article key={key}><span>{info.label||key}{conf!=null?<small> · {conf}% confidence</small>:null}</span><strong>{value}</strong><div><i style={{width:`${Math.max(0,Math.min(100,Number(value)))}%`}}/></div><p className="swing-metric-observation"><b>Wat ziet de AI?</b> {metricObservationFromAnalysis(key,value,analysis)}</p><p className="swing-metric-explain"><b>Basisdoel:</b> {info.goal}</p><p className="swing-metric-explain"><b>Wat meten we?</b> {info.explanation||info.hint}</p></article>})}</div>
    <div className="swing-section-head"><div><p className="eyebrow orange">COACHINGFOCUS</p><h3>Belangrijkste aandachtspunten</h3></div></div><div className="swing-focus-list">{focus.map((item,index)=>{const info=swingMetricCatalog[item.key]||item;const drill=info.drillDetails;return <article key={item.key}><span>{index+1}</span><div><strong>{item.label||info.label}</strong><p>{metricObservationFromAnalysis(item.key,item.score,analysis)}</p>{drill&&<div className="swing-drill-detail"><div className="swing-drill-title"><Icon name="swing"/><span><b>{drill.name}</b><small>{drill.volume}</small></span></div><p><strong>Doel:</strong> {drill.goal}</p><p><strong>Uitvoering:</strong> {drill.steps}</p><p><strong>Focus:</strong> {drill.focus}</p><p><strong>Coach let op:</strong> {drill.coach}</p><p><strong>Benodigd:</strong> {drill.equipment}</p></div>}</div></article>})}</div>
    {focus.length>0&&<button className="swing-report-btn" onClick={()=>printSwingPlan(analysis,player)}><Icon name="swing"/> Mijn oefenrapport afdrukken</button>}
    {analysis.coach_note&&<div className="swing-coach-note"><strong>Coachnotitie</strong><p>{analysis.coach_note}</p></div>}{analysis.exit_velocity&&<div className="swing-exit"><span>Exit velo</span><strong>{analysis.exit_velocity}</strong></div>}<button className="swing-primary" onClick={onNew}><Icon name="camera"/> Nieuwe swing vergelijken</button></div>
}

export const swingMetricCatalog={
  head_stability:{label:'Head stability',goal:'Het hoofd voldoende stabiel houden zodat de ogen de bal rustig kunnen blijven volgen.',hint:'Rust van het hoofd tijdens load en contact',explanation:'Meet hoeveel het hoofd horizontaal en verticaal verplaatst tijdens de kern van de swing.',feedback:'Er is relatief veel hoofdbeweging.',drillDetails:{name:'No-stride tee drill',goal:'Een rustige basis creëren en onnodige hoofdverplaatsing verminderen.',steps:'Start in normale stance, maak geen stride en swing vanaf de tee. Houd de beweging gecontroleerd en bouw pas snelheid op als het hoofd rustig blijft.',focus:'Ogen en hoofd zo rustig mogelijk van load tot contact; rotatie zonder naar voren te vallen.',coach:'Let op extra hoofdbeweging, opveren of achter de swing aan vallen.',volume:'3 × 5 swings',equipment:'Tee, ballen en net'}},
  stride:{label:'Stride',goal:'Gecontroleerd naar een sterke, herhaalbare landingspositie bewegen van waaruit krachtig geroteerd kan worden.',hint:'Controle en herhaalbaarheid van de stap',explanation:'Beoordeelt de afstand van de voorwaartse stap en hoeveel de voorste voet na de landing nog verschuift.',feedback:'De stride verdient extra aandacht.',drillDetails:{name:'Stride & freeze',goal:'Controle en balans leren voelen op het moment dat de voorste voet landt.',steps:'Maak de normale load en stride. Bevries twee seconden zodra de voorste voet landt. Controleer balans en houding en swing daarna gecontroleerd door.',focus:'Zachte landing, hoofd tussen de voeten en een stabiele voorste voet.',coach:'De speelster mag niet doorvallen, bijstappen of na de freeze opnieuw positie zoeken.',volume:'3 × 5 herhalingen',equipment:'Tee, ballen en net'}},
  posture:{label:'Posture',goal:'Een atletische romp- en hoofdhoek behouden waaruit de speelster vrij en krachtig kan roteren.',hint:'Houding en rompcontrole door de swing',explanation:'Meet hoeveel de romphoek verandert van load richting contact.',feedback:'De houding verandert te veel door de beweging.',drillDetails:{name:'Posture tee',goal:'Roteren zonder de oorspronkelijke atletische lichaamshoek te verliezen.',steps:'Neem stance bij de tee. Pauzeer kort in load, voel de rompstand en swing terwijl borst en hoofd dezelfde functionele hoek behouden.',focus:'Draai rond de romp zonder omhoog te komen of over de plaat te vallen.',coach:'Let op vroeg strekken van benen/rug en een hoofd dat sterk omhoog of naar voren beweegt.',volume:'3 × 6 swings',equipment:'Tee, ballen en net'}},
  front_side:{label:'Front side',goal:'Een stabiele voorzijde creëren waartegen het lichaam gecontroleerd kan roteren.',hint:'Stabiliteit van voorste been en zijde',explanation:'Kijkt naar kniehoek en beweging van de voorste voet/zijde na landing.',feedback:'De front side geeft nog onvoldoende stabiele weerstand.',drillDetails:{name:'Firm front-side drill',goal:'Een stevige landing koppelen aan gecontroleerde rotatie.',steps:'Stride naar een rustige landing, voel druk in het voorste been en swing daarna vanaf de tee zonder dat de voorste voet verder schuift.',focus:'Voorste voet blijft staan; knie en heup geven een stevige maar niet geforceerde basis.',coach:'Voorkom dat de voorste knie instort of de voet na landing blijft doorlopen.',volume:'3 × 5 swings',equipment:'Tee, ballen en net'}},
  balance:{label:'Balance',goal:'Tijdens load, landing, contact en finish controle over het lichaamsgewicht behouden.',hint:'Balans vóór, tijdens en na contact',explanation:'Kijkt of de heup binnen de steunbasis van de voeten blijft en of de voeten na landing blijven bewegen.',feedback:'De swing eindigt minder stabiel dan gewenst.',drillDetails:{name:'Finish & hold',goal:'Leren krachtig te swingen zonder de controle over de eindpositie te verliezen.',steps:'Swing normaal vanaf de tee en houd de finish twee seconden vast. Reset als er een herstelstap nodig is.',focus:'Volledige swing met een rustige, controleerbare finish.',coach:'Let op bijstappen, wegvallen naar één zijde of een heup die buiten de voeten eindigt.',volume:'3 × 5 swings',equipment:'Tee, ballen en net'}},
  load_timing:{label:'Load → plant timing',goal:'Load, landing en launch in een herhaalbaar ritme laten samenwerken zonder te haasten of te wachten.',hint:'Tempo en controle richting foot plant',explanation:'Schat de verhouding tussen foot plant en het moment waarop de handen duidelijk versnellen.',feedback:'De timing tussen load en landing kan consistenter.',drillDetails:{name:'Load-pause-go',goal:'Bewustzijn ontwikkelen van de overgang tussen load, landing en launch.',steps:'Maak load en stride, pauzeer heel kort bij de landing en start daarna de swing. Verkort de pauze geleidelijk tot een vloeiende beweging.',focus:'Rustig tempo naar landing; daarna duidelijke intentie richting swing.',coach:'Voorkom dat handen al weg zijn vóór de landing of dat de speelster na plant lang stilvalt.',volume:'3 × 5 herhalingen',equipment:'Tee, ballen en net'}},
  sequencing:{label:'Sequencing',goal:'Beweging efficiënt laten opbouwen van onderlichaam naar romp/schouders en vervolgens handen/barrel.',hint:'Volgorde onderlichaam, romp en handen',explanation:'Schat wanneer heupen, romp/schouders en handen beginnen te versnellen. Bij één camerahoek blijft dit een indicatie.',feedback:'De bewegingsvolgorde verdient aandacht.',drillDetails:{name:'Slow motion sequence',goal:'De volgorde onderlichaam → romp → handen bewust leren voelen.',steps:'Voer de swing op ongeveer 30–40% snelheid uit. Start vanuit een stabiele landing, laat heupen inzetten, laat romp en schouders volgen en laat de handen als laatste versnellen. Bouw daarna langzaam snelheid op.',focus:'Geen losse armen; voel één doorlopende keten van grond naar barrel.',coach:'Kijk of schouders of handen vóór de heupen vertrekken, of juist of de heupen volledig wegdraaien zonder dat de romp volgt.',volume:'3 × 5 langzame swings + 2 × 5 normale swings',equipment:'Tee, ballen en eventueel PVC-stick'}},
  hand_connection:{label:'Hand connection',goal:'Handen functioneel met de lichaamsrotatie laten samenwerken zonder onnodig vroeg los te komen.',hint:'Handen verbonden met romp en rotatie',explanation:'Kijkt hoe sterk de afstand tussen handen, schouders en romp verandert tijdens launch naar contact.',feedback:'De handen raken vroeg los van de lichaamsrotatie.',drillDetails:{name:'Connection drill',goal:'Een compacte handroute en betere samenwerking met de romp voelen.',steps:'Maak korte tee-swings op 60% snelheid. Houd de handen dicht bij de draaiende romp tot de barrel vanzelf naar contact versnelt.',focus:'Compacte start; handen volgen de rotatie in plaats van vooruit te duwen.',coach:'Let op vroeg strekken van de armen of handen die recht naar de bal worden geduwd.',volume:'3 × 6 swings',equipment:'Tee, ballen en net'}}
}

export function metricObservationFromAnalysis(key,value,source){
  const specific=source?.observations?.[key]||source?.analysis_meta?.observations?.[key]
  if(specific)return specific
  const n=Number(value),info=swingMetricCatalog[key]||{}
  if(!Number.isFinite(n))return 'Niet betrouwbaar genoeg beoordeeld in deze video.'
  if(n>=82)return `De AI ziet ${info.label?.toLowerCase()||'dit onderdeel'} als relatief stabiel in deze swing.`
  if(n>=68)return 'De AI ziet een bruikbare basis, met nog zichtbare ruimte voor meer controle en herhaalbaarheid.'
  if(n>=52)return 'De AI ziet hier een duidelijk aandachtspunt. Bekijk dit samen met de video voordat je er coaching aan koppelt.'
  return 'De AI ziet hier een grote afwijking. Controleer camerahoek en zichtbaarheid en beoordeel dit daarna als coach.'
}

export function printSwingPlan(analysis,player){
  const esc=v=>String(v??'').replace(/[&<>\"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]))
  const focus=(analysis.focus||[]).slice(0,3)
  const cards=focus.map((item,index)=>{const info=swingMetricCatalog[item.key]||item,drill=info.drillDetails||{};return `<section class="drill"><div class="num">${index+1}</div><div><h2>${esc(info.label||item.label)}</h2><p class="obs"><b>AI-waarneming:</b> ${esc(metricObservationFromAnalysis(item.key,item.score,analysis))}</p><h3>${esc(drill.name||item.drill||'Oefening')}</h3><p><b>Doel:</b> ${esc(drill.goal||'')}</p><p><b>Uitvoering:</b> ${esc(drill.steps||'')}</p><p><b>Focus:</b> ${esc(drill.focus||'')}</p><p><b>Coach let op:</b> ${esc(drill.coach||'')}</p><p><b>Volume:</b> ${esc(drill.volume||'')}</p><p><b>Benodigd:</b> ${esc(drill.equipment||'')}</p></div></section>`}).join('')
  const w=window.open('','_blank')
  if(w) try{w.opener=null}catch{}
  if(!w)return
  w.document.write(`<!doctype html><html><head><title>Mijn OG - Swing oefenplan</title><style>@page{size:A4;margin:14mm}*{box-sizing:border-box}body{font-family:Arial,sans-serif;color:#17191d;margin:0}header{border-bottom:4px solid #f36c21;padding-bottom:12px;margin-bottom:16px}header small{color:#f36c21;font-weight:800;letter-spacing:.12em}h1{font-size:24px;margin:5px 0}header p{margin:3px 0;color:#60636b}.note{background:#fff4ed;border-left:4px solid #f36c21;padding:10px 12px;font-size:11px;margin:12px 0 18px}.drill{display:grid;grid-template-columns:30px 1fr;gap:10px;border:1px solid #ddd;border-radius:12px;padding:12px;margin-bottom:12px;break-inside:avoid}.num{width:28px;height:28px;border-radius:8px;background:#f36c21;color:white;display:grid;place-items:center;font-weight:800}.drill h2{font-size:15px;margin:2px 0 5px}.drill h3{font-size:14px;color:#e85d13;margin:10px 0 5px}.drill p{font-size:10.5px;line-height:1.45;margin:4px 0}.obs{background:#f5f5f6;padding:8px;border-radius:8px}footer{margin-top:18px;border-top:1px solid #ddd;padding-top:8px;font-size:9px;color:#777}</style></head><body><header><small>MIJN OG · SWING ANALYZER</small><h1>Persoonlijk oefenplan</h1><p><b>Speelster:</b> ${esc(personName(player))}</p><p><b>Datum analyse:</b> ${esc(formatSwingDate(analysis.recorded_at))}</p></header><div class="note"><b>Coachhulpmiddel:</b> de AI-waarnemingen ondersteunen de coach en zijn niet leidend. Selecteer oefeningen passend bij speler, intentie en trainingscontext.</div>${cards}${analysis.coach_note?`<section class="note"><b>Coachnotitie:</b> ${esc(analysis.coach_note)}</section>`:''}<footer>Mijn OG · Swing Analyzer · persoonlijk trainingsadvies</footer><script>window.onload=()=>window.print()<\/script></body></html>`)
  w.document.close()
}

export function formatSwingDate(value){try{return new Intl.DateTimeFormat('nl-NL',{day:'numeric',month:'short',year:'numeric'}).format(new Date(value))}catch{return ''}}
