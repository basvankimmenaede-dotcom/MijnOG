'use client'

import { useEffect, useId, useState } from 'react'
import { pitchDensity, heatPixels, HEAT_STOPS } from '../../lib/boxscore-pitch-density.mjs'
import { eventKey } from '../../lib/boxscore-plate-appearance.mjs'
import './location-charts.css'
import { pitchOutcome, pitchOutcomeColors } from '../../lib/boxscore-match-report.mjs'
import { classifyContact as hitKind, contactColors as hitColors, prePitchCount, contactTypeLabel } from '../../lib/boxscore-scouting.mjs'
import { sprayReference, calibrateSprayPoint, beyondReferenceFence, inSprayViewport } from '../../lib/boxscore-spray-projection.mjs'

const n=v=>v==null||v===''?null:Number.isFinite(Number(v))?Number(v):null
const pitch=p=>Number(p.pitch_pitches)>0
const validPitch=p=>pitch(p)&&n(p.pitchheight)>0&&n(p.pitchoutside)!=null
const count=(rows,fn)=>rows.filter(fn).length
const percent=(a,b)=>b?(a/b*100).toLocaleString('nl-NL',{maximumFractionDigits:1})+'%':'—'
const pitchKind=pitchOutcome
const pitchColors=pitchOutcomeColors
const handLabel=h=>({L:'Links (L)',R:'Rechts (R)',S:'Switch (S)'})[h]||'Onbekend'
const eventDate=p=>p.game_date?String(p.game_date).slice(0,10):'Datum onbekend'
const opponent=(p,role)=> (role==='pitcher'?p.batter_team:p.pitcher_team)||'Onbekend'
const countLabel=p=>prePitchCount(p)||'Onbekend'

function Legend({colors,value='all',onChange}) {
  return <div className="bs-location-legend bs-filter-legend" role="group" aria-label="Filter pitchresultaat"><button type="button" aria-pressed={value==='all'} onClick={()=>onChange('all')}>Alles</button>{Object.entries(colors).map(([label,color])=><button type="button" key={label} aria-pressed={value===label} onClick={()=>onChange(value===label?'all':label)}><i style={{background:color}}/>{label}</button>)}</div>
}
function KPIs({items}) {
  return <div className="bs-location-kpis">{items.map(([label,value])=><div key={label}><span>{label}</span><strong>{value}</strong></div>)}</div>
}
function Frame({eyebrow,heading,title,subtitle,actions,children,compact=false}) {
  return <article className="bs-location-card"><header className="bs-location-head"><div className="bs-location-heading">{!compact&&<span>{eyebrow}</span>}<h4>{heading}</h4><p>{subtitle} · {title}</p></div>{actions}</header>{children}</article>
}

// Catcher-perspective, textured night field based on the approved design.
// All stadium artwork is decorative. Pitch positions and the schematic zone
// remain independent of the field perspective.
function Stadium({uid}) {
  const t=key=>'url(#'+uid+key+')'
  const treeLayers=[0,1,2].flatMap(layer=>Array.from({length:42},(_,i)=>({
    x:-8+i*13+Math.sin(i*12.13+layer*7)*9,
    y:111+layer*9+Math.sin(i*3.17+layer)*7+Math.sin(i*.62)*9,
    r:8+((i*13+layer*7)%13),layer
  })))
  const foliage=Array.from({length:112},(_,i)=>({x:(i*137.508)%520,y:106+Math.sin(i*3.17)*14+((i*11)%33),r:2+((i*7)%7)}))
  const scratches=Array.from({length:155},(_,i)=>({x:(i*137.508)%520,y:203+((i*47.83)%245),length:1+((i*5.31)%13)}))
  const boxes=['M133 316 L225 316 L219 390 L91 390 Z','M295 316 L387 316 L429 390 L301 390 Z']
  const foulLines='M0 265 L133 316 M520 265 L387 316'
  const plate='M235 342 H285 V351 L260 365 L235 351 Z'
  return <g aria-hidden="true" pointerEvents="none">
    <defs>
      <linearGradient id={uid+'nightSky'} x1="0" y1="0" x2="0" y2="1"><stop stopColor="#070e19"/><stop offset=".68" stopColor="#121e2c"/><stop offset="1" stopColor="#35444b"/></linearGradient>
      <radialGradient id={uid+'skyHaze'} cx=".5" cy="1" r=".75"><stop stopColor="#c0bba0" stopOpacity=".18"/><stop offset="1" stopColor="#c0bba0" stopOpacity="0"/></radialGradient>
      <linearGradient id={uid+'grassNight'} x1="0" y1="0" x2="0" y2="1"><stop stopColor="#303d24"/><stop offset=".6" stopColor="#637747"/><stop offset="1" stopColor="#869254"/></linearGradient>
      <linearGradient id={uid+'clay'} x1="0" y1="0" x2="0" y2="1"><stop stopColor="#a96037"/><stop offset=".28" stopColor="#b96c40"/><stop offset=".62" stopColor="#a45b33"/><stop offset="1" stopColor="#744027"/></linearGradient>
      <radialGradient id={uid+'clayLight'} cx=".5" cy=".2" r=".8"><stop stopColor="#ffd5a1" stopOpacity=".22"/><stop offset="1" stopColor="#ffd5a1" stopOpacity="0"/></radialGradient>
      <radialGradient id={uid+'floodGlow'}><stop stopColor="#fffff3" stopOpacity=".9"/><stop offset=".14" stopColor="#fff8d8" stopOpacity=".43"/><stop offset=".4" stopColor="#f4e4c4" stopOpacity=".10"/><stop offset="1" stopColor="#e9e9d8" stopOpacity="0"/></radialGradient>
      <radialGradient id={uid+'nightVignette'} cx=".5" cy=".48" r=".72"><stop offset=".30" stopColor="#000" stopOpacity="0"/><stop offset="1" stopColor="#050709" stopOpacity=".48"/></radialGradient>
      <pattern id={uid+'fenceMesh'} width="5" height="7" patternUnits="userSpaceOnUse"><path d="M-2.5 0 L2.5 7 M2.5 0 L7.5 7 M-2.5 7 L2.5 0 M2.5 7 L7.5 0" fill="none" stroke="#969e90" strokeWidth=".35" opacity=".4"/></pattern>
      <filter id={uid+'clayGrain'} x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".8 .65" numOctaves="3" seed="23" stitchTiles="stitch"/><feColorMatrix type="saturate" values="0"/></filter>
      <filter id={uid+'chalkRough'} x="-4%" y="-8%" width="108%" height="116%"><feTurbulence type="fractalNoise" baseFrequency=".32" numOctaves="2" seed="8" result="rough"/><feDisplacementMap in="SourceGraphic" in2="rough" scale="1.5" xChannelSelector="R" yChannelSelector="G"/></filter>
      <clipPath id={uid+'clayClip'}><path d="M0 193 Q260 179 520 193 V450 H0Z"/></clipPath>
    </defs>
    <rect width="520" height="450" fill={t('nightSky')}/>
    <rect width="520" height="176" fill={t('skyHaze')}/>
    <path d="M0 127 Q65 108 116 126 T223 120 T343 120 T520 119 V171 H0Z" fill="#192b25"/>
    {treeLayers.map((tr,i)=><circle key={i} cx={tr.x} cy={tr.y} r={tr.r} fill={['#26372b','#1b2b21','#111f19'][tr.layer]} opacity=".98"/>)}
    {foliage.map((p,i)=><circle key={i} cx={p.x} cy={p.y} r={p.r} fill={i%3===0?'#394b31':'#1f3326'} opacity={i%3===0?.34:.53}/>)}
    <rect x="0" y="155" width="520" height="20" fill="#1e3028"/>
    <rect x="0" y="155" width="520" height="20" fill={t('fenceMesh')}/>
    {Array.from({length:27},(_,i)=><path key={i} d={'M'+i*20+' 154 V176'} stroke="#a0ab99" strokeWidth=".8" opacity=".55"/>)}
    <path d="M0 155 H520" stroke="#dfa737" strokeWidth="1.6"/>
    <path d="M0 156 H520" stroke="#f6d279" strokeWidth=".6"/>
    <path d="M0 174 H520" stroke="#7d8b72" strokeWidth=".8" opacity=".65"/>
    <g transform="translate(371 143)" opacity=".8"><path d="M4 13 V32 M24 13 V32" stroke="#7d8477" strokeWidth=".8"/><rect width="30" height="16" rx=".8" fill="#56625a" stroke="#a7aaa0" strokeWidth=".65"/><rect x="2" y="3" width="26" height="11" fill="#14231f"/><path d="M5 6 H12 M18 6 H25 M5 10 H11 M18 10 H25" stroke="#c7cdad" strokeWidth=".7"/></g>
    {[67,453].map(x=><g key={x}>
      <rect x={x-1.05} y="54" width="2.1" height="122" fill="#91958d"/>
      <path d={'M'+(x+1.05)+' 54 V176'} stroke="#495550" strokeWidth=".8"/>
      <circle cx={x} cy="54" r="66" fill={t('floodGlow')}/>
      <rect x={x-15} y="45" width="30" height="17" rx="1.6" fill="#68736d"/>
      {Array.from({length:8},(_,i)=><g key={i}><circle cx={x-10.5+(i%4)*7} cy={49+Math.floor(i/4)*7} r="4.3" fill="#fffdf3" opacity=".22"/><circle cx={x-10.5+(i%4)*7} cy={49+Math.floor(i/4)*7} r="2.7" fill="#fffef8"/></g>)}
    </g>)}
    <rect y="175" width="520" height="60" fill={t('grassNight')}/>
    {[177,180,185,190].map((y,i)=><path key={i} d={'M0 '+y+' Q260 '+(y-2)+' 520 '+y+' V'+(y+2)+' H0Z'} fill="#b5bf83" opacity=".11"/>)}
    <path d="M0 193 Q260 179 520 193 V450 H0Z" fill={t('clay')}/>
    <g clipPath={t('clayClip')}>
      <rect y="179" width="520" height="271" fill={t('clayLight')}/>
      <rect y="179" width="520" height="271" opacity=".30" filter={t('clayGrain')} style={{mixBlendMode:'soft-light'}}/>
      {Array.from({length:15},(_,i)=><ellipse key={i} cx="260" cy={211+i*.9} rx={91+i*23.5} ry={10+i*7.7} stroke={i%2?'#e4ad7e':'#7b452e'} strokeWidth={.65+(i%3)*.25} opacity={.13+(i%3)*.03} fill="none"/>)}
      {scratches.map((s,i)=><path key={i} d={'M'+s.x+' '+s.y+' l'+s.length+' '+((i%5)-2)*.55} stroke={i%2?'#e7ac7d':'#673820'} strokeWidth=".65" opacity=".17" fill="none"/>)}
    </g>
    <path d="M0 193 Q260 179 520 193" stroke="#d7a27b" strokeWidth="1.1" fill="none" opacity=".68"/>
    <ellipse cx="260" cy="211" rx="90" ry="11" fill="none" stroke="#eee3cf" strokeWidth="1.2" strokeOpacity=".87" filter={t('chalkRough')}/>
    <path d="M252 211 H268" stroke="#f0e2d0" strokeWidth="2.5" strokeOpacity=".88"/>
    <g fill="none" strokeLinecap="round" strokeLinejoin="miter" filter={t('chalkRough')}>
      <path d={foulLines} stroke="#f3e7d5" strokeWidth="3" opacity=".91"/>
      {boxes.map((d,i)=><path key={i} d={d} stroke="#f4e7d4" strokeWidth="3.3" opacity=".94"/>)}
      <path d={foulLines} stroke="#fff9ee" strokeWidth=".8" strokeDasharray="1.5 2" opacity=".8"/>
      {boxes.map((d,i)=><path key={i} d={d} stroke="#fff9ee" strokeWidth="1.3" strokeDasharray="2 2.5" opacity=".7"/>)}
    </g>
    <ellipse cx="260" cy="353" rx="29" ry="13" fill="#5c3626" opacity=".24"/>
    <path d={plate} fill="#e1c4a2" stroke="#f3e2cc" strokeWidth="1.2"/>
    <path d={plate} fill="#b98863" opacity=".16" filter={t('clayGrain')}/>
    <rect width="520" height="450" fill={t('nightVignette')}/>
  </g>
}

// Expand the source plot on all sides so smoothing does not cut off edge points.
const densityBounds={left:46,top:50,width:428,height:338}
const densityGradient='linear-gradient(90deg, '+HEAT_STOPS.map(([v,r,g,b])=>'rgb('+r+','+g+','+b+') '+v*100+'%').join(', ')+')'
function PitchDensityLayer({points}) {
  const [rendered,setRendered]=useState(null)
  useEffect(()=>{
    try{
      const data=pitchDensity(points,densityBounds)
      if(!data.count){setRendered({points,empty:true});return}
      const canvas=document.createElement('canvas')
      canvas.width=data.cols;canvas.height=data.rows
      const ctx=canvas.getContext('2d')
      if(!ctx)throw Error('Canvas unavailable')
      const pixels=ctx.createImageData(data.cols,data.rows)
      pixels.data.set(heatPixels(data))
      ctx.putImageData(pixels,0,0)
      setRendered({points,href:canvas.toDataURL('image/png')})
    }catch{setRendered({points,error:true})}
  },[points])
  if(rendered?.points!==points)return null
  if(rendered.empty||rendered.error)return <text x="260" y="215" textAnchor="middle" fill="#fff" fontSize="12" fontWeight="700" stroke="#151b21" strokeWidth="3" paintOrder="stroke">{rendered.empty?'Geen bronpunten in deze selectie':'Heatmap niet beschikbaar'}</text>
  return <image x={densityBounds.left} y={densityBounds.top} width={densityBounds.width} height={densityBounds.height} href={rendered.href} preserveAspectRatio="none" pointerEvents="none" aria-hidden="true"/>
}
export function PitchMap({plays,domain,title,role='batter',pitchFilter='all',onPitchFilter,compact=false,atBat=null,onClearAtBat}) {
  const uid=useId().replace(/:/g,'')+'-pitch-'
  const [mode,setMode]=useState(compact?'points':'registrations')
  const [selected,setSelected]=useState(null)
  const valid=plays.filter(validPitch)
  const strikes=count(plays,p=>Number(p.pitch_strikes)>0)
  // The range is for inspection of original score codes, not a physical coordinate conversion.
  const sourceX=Math.max(60,domain?.x||60,...valid.map(p=>Math.abs(Number(p.pitchoutside)))),sourceY=Math.max(70,domain?.y||70,...valid.map(p=>Number(p.pitchheight)))
  // Leave more space around a schematic zone. The original codes stay proportional.
  const plot={left:90,top:94,width:340,height:250}
  const point=p=>[260+Number(p.pitchoutside)/sourceX*plot.width/2,plot.top+plot.height-Number(p.pitchheight)/sourceY*plot.height]
  const chosen=valid.find(p=>eventKey(p)===selected)
  const displayMode=atBat?'points':mode==='registrations'&&pitchFilter!=='all'?'points':mode
  const labels=[]
  if(atBat)for(const p of valid){
    const [x,y]=point(p),options=[[0,-12],[13,-13],[-13,-13],[18,1],[-18,1],[0,16],[22,-23],[-22,-23],[0,-30],[30,12],[-30,12]]
    const offset=options.find(([dx,dy])=>labels.every(l=>Math.abs(l.x-(x+dx))>=17||Math.abs(l.y-(y+dy))>=14))||[0,-12-labels.length*4]
    labels.push({key:eventKey(p),x:x+offset[0],y:y+offset[1],cx:x,cy:y,label:p.pitchLabel})
  }
  const sourceMode=displayMode!=='registrations'
  function changePitchFilter(value){
    setSelected(null)
    if(value!=='all'&&mode==='registrations')setMode('points')
    onPitchFilter?.(value)
  }
  return <Frame compact={compact} eyebrow="MIJN OG / SCOUTING" heading="Pitchanalyse" title={title} subtitle={compact?'Broncodes · geen echte locaties':sourceMode?'Bronregistratie · geen echte locaties':'Strikezone · catcherperspectief'} actions={atBat?<button type="button" className="bs-atbat-clear" onClick={()=>{setSelected(null);onClearAtBat?.()}}>← Alle slagbeurten</button>:<div className="bs-location-toggle" aria-label="Pitchweergave">{[['registrations','Uitkomsten'],['points','Bronpunten'],['heat','Heatmap']].map(([key,label])=><button type="button" key={key} aria-pressed={displayMode===key} onClick={()=>{setMode(key);setSelected(null);if(key==='registrations')onPitchFilter?.('all')}}>{label}</button>)}</div>}>
    {atBat&&<div className="bs-atbat-header" aria-live="polite"><strong>{hitKind(atBat.hit)} · inning {atBat.hit.inning??'—'}</strong><span>{eventDate(atBat.hit)} · {atBat.hit.pitcher_name||'Onbekende pitcher'}{atBat.status==='ready'?' · '+atBat.total+' pitches':atBat.status==='loading'?' · Laden…':' · Niet geladen'}</span></div>}
    <div className="bs-location-visual"><svg viewBox="0 0 520 450" role="img" aria-label={sourceMode?'Originele pitchcodes, geen werkelijke pitchlocaties':'Schematische strikezone boven home plate, vanuit de catcher'}>
      <Stadium uid={uid}/>
      {displayMode==='heat'&&<PitchDensityLayer points={valid.map(point)}/>}
      <g aria-label="Schematische strikezone; niet gekalibreerd op de broncodes">
        <rect x="207" y="130" width="106" height="166" fill="#121c21" fillOpacity={displayMode==='heat'?.08:.42} stroke="#f8fafc" strokeOpacity=".92" strokeWidth="1.6" strokeDasharray={sourceMode?'5 3':undefined}/>
        {[1,2].map(i=><g key={i} stroke="#f8fafc" strokeOpacity=".75" strokeWidth="1" strokeDasharray="4 3"><path d={'M '+(207+106*i/3)+' 130 V296'}/><path d={'M207 '+(130+166*i/3)+' H313'}/></g>)}
        <text x="260" y="119" textAnchor="middle" fill="#f3f5f2" fontSize="10" fontWeight="700" stroke="#182024" strokeWidth="2.5" paintOrder="stroke">SCHEMATISCHE STRIKEZONE</text>
      </g>
      {sourceMode&&<text x="260" y="419" textAnchor="middle" fill="#f3eae2" fontSize="10" stroke="#42281f" strokeWidth="2.5" paintOrder="stroke">Broncodes · geen inside/outside</text>}
      {displayMode==='registrations'&&<g>
        <rect x="196" y="184" width="128" height="78" rx="9" fill="#111a21" fillOpacity=".85" stroke="#ffffff30"/>
        <text x="260" y="211" textAnchor="middle" fill="#ffb16b" fontSize="11" fontWeight="800" letterSpacing="1.2">STRIKE %</text>
        <text x="260" y="245" textAnchor="middle" fill="#fff" fontSize="31" fontWeight="800">{percent(strikes,plays.length)}</text>
        <text x="260" y="348" textAnchor="middle" fill="#fff" fontSize="12" stroke="#20201b" strokeWidth="3" paintOrder="stroke">Werkelijke locaties niet beschikbaar</text>
      </g>}
      {displayMode==='points'&&valid.map((p,i)=>{const [cx,cy]=point(p),kind=pitchKind(p),key=eventKey(p);return <circle key={key+'-'+i} cx={cx} cy={cy} r={chosen===p?6:atBat?5:3.6} fill={pitchColors[kind]} fillOpacity={atBat?1:.8} stroke="#fff" strokeWidth={atBat?1.1:.7} onClick={()=>setSelected(key)} className="bs-location-point"><title>{(p.pitchLabel?'Pitch '+p.pitchLabel+' · ':'')+kind+' · count '+countLabel(p)+' · bron x '+p.pitchoutside+' · y '+p.pitchheight+' · '+(p.narrative||'')}</title></circle>})}
      {atBat&&labels.map(l=><g key={l.key} pointerEvents="none"><path d={'M'+l.cx+' '+l.cy+' L'+l.x+' '+(l.y+3)} stroke="#e8ece8" strokeOpacity=".65" strokeWidth=".7"/><text x={l.x} y={l.y} textAnchor="middle" fill="#fff" fontSize="12" fontWeight="800" stroke="#10171c" strokeWidth="3.5" paintOrder="stroke">{l.label}</text></g>)}
      {atBat&&atBat.status!=='ready'&&<text x="260" y="215" textAnchor="middle" fill="#fff" stroke="#121b21" strokeWidth="4" paintOrder="stroke" fontSize="15" fontWeight="700">{atBat.status==='loading'?'Slagbeurt laden…':'Geen slagbeurt geladen'}</text>}
      {sourceMode&&<g><rect x="88" y="12" width="344" height="24" rx="12" fill="#151b21" fillOpacity=".86"/><text x="260" y="28" fill="#ffbc85" fontSize="11" textAnchor="middle" fontWeight="700">BRONCODES · GEEN WERKELIJKE PITCHLOCATIES</text></g>}
    </svg></div>
    {displayMode==='heat'&&<div className="bs-heat-scale">
      <div className="bs-heat-scale-head"><strong>Relatieve dichtheid</strong><span>{valid.length} bronpunten · {pitchFilter==='all'?'Alle uitkomsten':pitchFilter}</span></div>
      <div className="bs-heat-ramp" style={{background:densityGradient}} aria-hidden="true"/>
      <div className="bs-heat-scale-labels"><span>Laag</span><span>Hoog</span></div>
      <small>Vloeiende dichtheid per selectie, niet vergelijkbaar als absoluut aantal. Bronposities zijn geen werkelijke werplocaties.</small>
    </div>}
    <Legend colors={pitchColors} value={pitchFilter} onChange={changePitchFilter}/>
    {atBat?.status==='ready'&&<div className="bs-pitch-sequence" aria-label="Pitchvolgorde">{plays.map(p=><button type="button" key={eventKey(p)} aria-pressed={selected===eventKey(p)} onClick={()=>setSelected(eventKey(p))} title={'Count '+countLabel(p)}><b style={{background:pitchColors[pitchKind(p)]}}>{p.pitchLabel}</b><span>{pitchKind(p)}{!validPitch(p)?' · geen bronpunt':''}<small>{countLabel(p)}</small></span></button>)}</div>}
    {atBat?.status==='error'&&<div className="bs-location-note" role="alert">{atBat.error}</div>}
    {atBat?.status==='ready'&&(!atBat.complete||atBat.aggregated)&&<div className="bs-location-note">{!atBat.complete?'Slagbeurt mogelijk onvolledig. Nummers volgen de beschikbare registraties. ':''}{atBat.aggregated?'Een nummerbereik is een gebundelde registratie.':''}</div>}
    <KPIs items={[[ pitchFilter==='all'?'Pitches':'Geselecteerd',plays.reduce((sum,p)=>sum+Number(p.pitch_pitches||0),0) ],['Called strikes',count(plays,p=>pitchKind(p)==='Called strike')],['Swing & miss',count(plays,p=>pitchKind(p)==='Swing & miss')],['In play',count(plays,p=>pitchKind(p)==='In play')]]}/>
    {chosen&&displayMode==='points'&&<div className="bs-location-detail"><strong>{pitchKind(chosen)} · count {countLabel(chosen)} · inning {chosen.inning??'—'}</strong><span>Tegenstander: {opponent(chosen,role)} · {eventDate(chosen)}</span><span>Pitcher: {chosen.pitcher_name||'Onbekend'} · slagvrouw: {chosen.batter_name||'Onbekend'} ({handLabel(chosen.batter_bats)})</span><span>Bronwaarden: {chosen.pitchoutside} / {chosen.pitchheight}</span><span>{chosen.narrative||'Geen wedstrijdomschrijving.'}</span></div>}
  </Frame>
}

// Use one common source-distance scale across seasons. All playing-field geometry is in feet.
export function SprayMap({plays,title,role='batter',hitResult='all',onHitResult,compact=false,selectedHit,onSelectHit}) {
  const uid=useId().replace(/:/g,'')+'-spray-'
  const [selected,setSelected]=useState(null)
  const plotted=plays.map(p=>({p,point:calibrateSprayPoint(p)})).filter(({point})=>point)
  const visible=plotted.filter(({point})=>inSprayViewport(point))
  const keyOf=eventKey
  const chosen=visible.find(({p})=>keyOf(p)===(onSelectHit?selectedHit:selected))
  function selectHit(p){if(onSelectHit)onSelectHit(p);else setSelected(keyOf(p))}
  const t=key=>'url(#'+uid+key+')'
  const fieldPath='M59 548 A564.2232142857143 564.2232142857143 0 0 1 1181 548 L662 970 Q620 1003 578 970 Z'
  const fieldInner='M70 539.9343333958592 A554.2232142857143 554.2232142857143 0 0 1 1170 539.9343333958592 L655 960 Q620 990 585 960 Z'
  const infieldPath='M358 564 A277.316 277.316 0 0 1 881 564 L620 817 Z'
  // Mowing stripes radiate from home plate; restrict them to fair territory.
  // The clipping triangle extends the existing foul lines without changing their geometry.
  const mowingPoint=angle=>{const a=angle*Math.PI/180;return [620+1500*Math.sin(a),817-1500*Math.cos(a)]}
  return <Frame compact={compact} eyebrow="MIJN OG / SCOUTING" heading="Hittinganalyse" title={title} subtitle={compact?'Indicatieve slaglocaties':role==='pitcher'?'Tegen jou geslagen ballen · KNBSB referentieprojectie':'Geslagen ballen · KNBSB referentieprojectie'} actions={<span className="bs-location-chip">70 M · REFERENTIEHEK</span>}>
    <div className="bs-location-visual"><svg viewBox={sprayReference.viewBox} role="img" aria-label="Softbalveld met vaste projectie gereconstrueerd uit de KNBSB-spraychart; slagresultaten zijn de officiële registraties">
      <defs>
        <radialGradient id={uid+'background'}><stop stopColor="#344c35"/><stop offset="1" stopColor="#10221d"/></radialGradient>
        <radialGradient id={uid+'grass'} cx=".5" cy=".72" r=".77"><stop stopColor="#587b38"/><stop offset=".55" stopColor="#396d36"/><stop offset="1" stopColor="#234c31"/></radialGradient>
        <linearGradient id={uid+'dirt'} x2=".15" y2="1"><stop stopColor="#c2966b"/><stop offset="1" stopColor="#91603e"/></linearGradient>
        <clipPath id={uid+'fieldclip'}><path d={fieldInner}/></clipPath>
        <clipPath id={uid+'fairclip'}><polygon points="620,817 -732.1560574948665,-500 1980.7178423236515,-500"/></clipPath>
        <clipPath id={uid+'infieldclip'}><path d={infieldPath}/></clipPath>
        <filter id={uid+'grain'} x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".65" numOctaves="3" seed="9"/><feColorMatrix type="saturate" values="0"/></filter>
      </defs>
      <rect x="-20" y="-100" width="1320" height="1100" fill={t('background')}/>
      {Array.from({length:31},(_,i)=>{const a=(-83+i*166/30)*Math.PI/180;return <circle key={i} cx={620+Math.sin(a)*610} cy={609-Math.cos(a)*610} r={13+((i*13)%21)} fill={i%3===0?'#1b3729':'#162b23'} opacity=".65"/>})}
      <path d={fieldPath} fill="#b48b60"/>
      <path d={fieldInner} fill="#32643a"/>
      <g clipPath={t('fieldclip')} aria-hidden="true">
        <g clipPath={t('fairclip')}>
          <path d={fieldInner} fill={t('grass')}/>
          {Array.from({length:10},(_,i)=>{const a=-90+i*18,b=a+9;return <path key={i} d={'M620 817 L'+mowingPoint(a).join(' ')+' L'+mowingPoint(b).join(' ')+' Z'} fill="#c5d891" opacity=".13"/>})}
          <rect x="50" y="40" width="1140" height="944" opacity=".09" filter={t('grain')} style={{mixBlendMode:'soft-light'}}/>
        </g>
      </g>
      <path d={infieldPath} fill={t('dirt')}/>
      <rect x="348" y="365" width="544" height="456" opacity=".12" filter={t('grain')} clipPath={t('infieldclip')} style={{mixBlendMode:'soft-light'}}/>
      {/* Goat head from the existing OG crest, clipped to exclude the wordmark and baseball. */}
      <svg x="570" y="220" width="100" height="104" viewBox="108 137 296 307" opacity=".17" aria-hidden="true" pointerEvents="none">
        <defs><clipPath id={uid+'goatclip'}><path d="M225 140 C217 149 198 158 193 183 Q188 201 194 213 L203 216 Q149 213 112 239 Q141 236 155 247 Q172 254 192 245 L203 242 Q193 253 195 262 L186 270 Q194 277 199 290 Q199 313 213 338 Q223 358 224 376 Q228 397 242 402 L240 415 Q246 428 256 440 Q266 428 272 415 L269 402 Q283 397 288 376 Q289 358 299 338 Q313 313 313 290 Q318 277 326 270 L317 262 Q319 253 309 242 L320 245 Q340 254 357 247 Q371 236 400 239 Q363 213 309 216 L318 213 Q324 201 319 183 C314 158 295 149 287 140 Q301 161 289 188 Q284 201 280 209 Q256 203 232 209 Q228 201 223 188 Q211 161 225 140 Z"/></clipPath></defs>
        <image href="/og-logo.png" x="0" y="0" width="512" height="512" preserveAspectRatio="xMidYMid meet" clipPath={t('goatclip')}/>
      </svg>
      <circle cx="620" cy="656" r="30" fill="#b4865e"/>
      <circle cx="620" cy="656" r="30" stroke="#f4e3cb" strokeWidth="2" fill="none" opacity=".7"/>
      <rect x="609" y="653" width="22" height="6" rx="1" fill="#fdfcf3"/>
      <path d="M120 330 L620 817 L1118 335" stroke="#fff9eb" strokeWidth="3" fill="none"/>
      <path d="M59 548 A564.2232142857143 564.2232142857143 0 0 1 1181 548" stroke="#152c23" strokeWidth="13" fill="none"/>
      <path d="M59 548 A564.2232142857143 564.2232142857143 0 0 1 1181 548" stroke="#ffd368" strokeWidth="5" fill="none"/>
      {[120,1118].map((x,i)=><g key={x}><path d={'M '+x+' '+(i===0?330:335)+' v-31'} stroke="#edc54f" strokeWidth="5"/><circle cx={x} cy={i===0?299:304} r="3" fill="#fff2a1"/></g>)}
      {[[451,648],[619,482],[789,648]].map(([x,y],i)=><rect key={i} x={x-8} y={y-8} width="16" height="16" rx="1" fill="white" transform={'rotate(45 '+x+' '+y+')'}/>)}
      <path d="M570 777 H670 V828 L620 879 L570 828 Z" fill="#b58a61"/>
      <path d="M609 807 H631 V817 L620 828 L609 817 Z" fill="#fff"/>
      <path d="M585 797 H607 V831 H585 Z M633 797 H655 V831 H633 Z M607 831 H633 V850 H607 Z" fill="none" stroke="#fff9eb" strokeWidth="2.5"/>
      {[[270,230,'LF'],[620,135,'CF'],[970,230,'RF']].map(([x,y,label])=><text key={label} x={x} y={y} fill="#f8f9e9" opacity=".68" fontSize="27" fontWeight="800" textAnchor="middle" stroke="#24432c" strokeWidth="5" paintOrder="stroke">{label}</text>)}
      <path d="M620 40 V6" stroke="#f7cf62" strokeWidth="2.5"/>
      <rect x="472" y="-36" width="296" height="42" rx="11" fill="#15241d" stroke="#e3b94d" strokeWidth="2"/>
      <text x="620" y="-9" fill="#ffe1a0" fontSize="20" fontWeight="800" textAnchor="middle">HOMERUNHEK · 70 M</text>
      {visible.map(({p,point},i)=>{const {x:cx,y:cy}=point,kind=hitKind(p),key=keyOf(p),conflict=kind!=='Homerun'&&Math.abs(point.angle)<=45&&beyondReferenceFence(point),active=chosen?.p===p;return <g key={key+'-'+i}>
        {conflict&&<circle cx={cx} cy={cy} r="17" stroke="#ffd368" strokeWidth="2.5" strokeDasharray="4 3" fill="none"><title>Niet-homerun buiten indicatief referentiehek</title></circle>}
        <circle cx={cx} cy={cy} r={active?14:11} fill={hitColors[kind]} fillOpacity=".97" stroke={active?'#ffb16b':'#f8fafc'} strokeWidth={active?4:2.5} className="bs-location-point" tabIndex={0} role="button" aria-label={kind+' · count '+countLabel(p)+' · '+(role==='pitcher'?(p.batter_name||'onbekende slagvrouw'):(p.pitcher_name||'onbekende pitcher'))+' op '+eventDate(p)} onClick={()=>selectHit(p)} onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();selectHit(p)}}}><title>{kind+' · count '+countLabel(p)+' · '+(role==='pitcher'?(p.batter_name||'Onbekende slagvrouw'):(p.pitcher_name||'Onbekende pitcher'))+' · '+opponent(p,role)+' · '+(p.narrative||'')}</title></circle>
      </g>})}
    </svg></div>
    <div className="bs-location-legend bs-filter-legend" role="group" aria-label="Filter slagresultaat"><button type="button" aria-pressed={hitResult==='all'} onClick={()=>{setSelected(null);onHitResult?.('all')}}>Alles</button>{Object.entries(hitColors).map(([label,color])=><button type="button" key={label} aria-pressed={hitResult===label} onClick={()=>{setSelected(null);onHitResult?.(hitResult===label?'all':label)}}><i style={{background:color}}/>{label}</button>)}</div>
    <KPIs items={[[ 'Contactacties',plays.length ],['Hits',count(plays,p=>Number(p.h)>0||Number(p.homerun)>0)],['Homeruns',count(plays,p=>Number(p.homerun)>0)],['Op kaart',visible.length]]}/>
    {chosen&&<div className="bs-location-detail"><strong>{hitKind(chosen.p)} · inning {chosen.p.inning??'—'}</strong><span className="bs-count-label"><strong>Count vóór contact: {countLabel(chosen.p)}</strong></span><span>Tegenstander: {opponent(chosen.p,role)} · {eventDate(chosen.p)}</span><span>Pitcher: {chosen.p.pitcher_name||'Onbekend'} ({handLabel(chosen.p.pitcher_throws)})</span>{role==='pitcher'&&<span>Slagvrouw: {chosen.p.batter_name||'Onbekend'} ({handLabel(chosen.p.batter_bats)})</span>}<span>Bronafstand {chosen.point.distance} · richting {chosen.point.angle}° · contacttype: {contactTypeLabel(chosen.p.hittype)}</span><span>{chosen.p.narrative||'Geen wedstrijdomschrijving.'}</span></div>}
  </Frame>
}
