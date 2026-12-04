'use client'

import { useId, useState } from 'react'
import { eventKey } from '../../lib/boxscore-plate-appearance.mjs'
import './location-charts.css'
import { pitchOutcome, pitchOutcomeColors } from '../../lib/boxscore-match-report.mjs'
import { classifyContact as hitKind, contactColors as hitColors, prePitchCount } from '../../lib/boxscore-scouting.mjs'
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

// A decorative, deliberately schematic catcher-view stadium. No data are baked into the artwork.
function Stadium({uid}) {
  const t=(key)=>'url(#'+uid+key+')'
  const trees=Array.from({length:44},(_,i)=>({x:-10+i*12.3,y:111+Math.sin(i*2.7)*12,r:12+((i*17)%19)}))
  return <g aria-hidden="true">
    <defs>
      <linearGradient id={uid+'sky'} x2="0" y2="1"><stop stopColor="#0d1a2e"/><stop offset=".62" stopColor="#3d5267"/><stop offset="1" stopColor="#cf8861"/></linearGradient>
      <linearGradient id={uid+'grass'} x2="0" y2="1"><stop stopColor="#264831"/><stop offset="1" stopColor="#59763b"/></linearGradient>
      <linearGradient id={uid+'dirt'} x2="0" y2="1"><stop stopColor="#966e4e"/><stop offset=".55" stopColor="#9b5b39"/><stop offset="1" stopColor="#53311f"/></linearGradient>
      <radialGradient id={uid+'glow'}><stop stopColor="#fffbe0" stopOpacity=".9"/><stop offset=".14" stopColor="#fff4d5" stopOpacity=".36"/><stop offset="1" stopColor="#fff4d5" stopOpacity="0"/></radialGradient>
      <radialGradient id={uid+'vignette'}><stop offset=".2" stopColor="#000" stopOpacity="0"/><stop offset="1" stopColor="#000" stopOpacity=".58"/></radialGradient>
      <filter id={uid+'grain'} x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".7" numOctaves="3" seed="12" stitchTiles="stitch"/><feColorMatrix type="saturate" values="0"/></filter>
    </defs>
    <rect width="520" height="450" fill={t('sky')}/>
    <path d="M0 94 Q90 60 163 89 T330 77 T520 94 V0 H0Z" fill="#19273b" opacity=".42"/>
    <path d="M0 136 Q140 103 260 121 T520 116 V170 H0Z" fill="#1e3a32"/>
    {trees.map((tr,i)=><circle key={i} cx={tr.x} cy={tr.y} r={tr.r} fill={i%3===0?'#142d27':'#142822'} opacity=".95"/>)}
    <rect x="0" y="128" width="520" height="39" fill="#172a2c"/>
    {Array.from({length:21},(_,i)=><line key={i} x1={i*26} x2={i*26} y1="130" y2="167" stroke="#51605a" opacity=".5"/>)}
    <path d="M0 129 H520" stroke="#f1ca62" strokeWidth="3.2"/>
    <text x="260" y="151" fill="#a4b0a7" opacity=".48" textAnchor="middle" fontSize="11" fontWeight="800" letterSpacing="2">MIJN OG</text>
    {[74,446].map(x=><g key={x}>
      <rect x={x-1.6} y="52" width="3.2" height="92" fill="#7e8d95"/>
      <circle cx={x} cy="55" r="67" fill={t('glow')}/>
      <rect x={x-16} y="46" width="32" height="19" rx="2" fill="#53646c"/>
      {Array.from({length:8},(_,i)=><rect key={i} x={x-13+(i%4)*7} y={49+Math.floor(i/4)*7} width="5.6" height="5.6" rx="1" fill="#fffbed"/>)}
    </g>)}
    <rect y="167" width="520" height="101" fill={t('grass')}/>
    {Array.from({length:7},(_,i)=><path key={i} d={'M0 '+(173+i*i*2.3)+' H520 V'+(176+i*i*2.3)+' H0Z'} fill="#b3c185" opacity=".12"/>)}
    <path d="M0 250 Q260 192 520 250 V450 H0Z" fill={t('dirt')}/>
    <path d="M0 251 Q260 196 520 251" fill="none" stroke="#c49b70" strokeWidth="2" opacity=".6"/>
    <ellipse cx="260" cy="228" rx="38" ry="12" fill="#b48760" opacity=".75"/>
    <ellipse cx="260" cy="228" rx="38" ry="12" fill="none" stroke="#e6d9c2" strokeWidth="1.3" opacity=".72"/>
    <path d="M252 227 H268" stroke="#f5eee2" strokeWidth="2.6"/>
    <path d="M230 422 L0 268 M290 422 L520 268" stroke="#f6eee0" strokeOpacity=".8" strokeWidth="3.4"/>
    <path d="M204 411 L127 385 L163 353 L222 375 M316 411 L393 385 L357 353 L298 375" fill="none" stroke="#f9f2de" strokeWidth="2.4" strokeOpacity=".48"/>
    <rect y="167" width="520" height="283" opacity=".1" filter={t('grain')} style={{mixBlendMode:'soft-light'}}/>
    <rect width="520" height="450" fill={t('vignette')}/>
    <g transform="translate(260 425) scale(.75) translate(-260 -425)"><ellipse cx="260" cy="425" rx="56" ry="8" fill="#1d1714" opacity=".45"/>
    <path d="M216 407 H304 L300 424 L260 440 L220 424Z" fill="#e2ded1" stroke="#fff9ee" strokeWidth="1.8"/>
    <path d="M216 407 H304 L300 424 L260 440 L220 424Z" fill="#c6b6a1" opacity=".16" filter={t('grain')}/></g>
  </g>
}

export function PitchMap({plays,domain,title,role='batter',pitchFilter='all',onPitchFilter,compact=false,atBat=null,onClearAtBat}) {
  const uid=useId().replace(/:/g,'')+'-pitch-'
  const [mode,setMode]=useState(compact?'points':'registrations')
  const [selected,setSelected]=useState(null)
  const valid=plays.filter(validPitch)
  const balls=count(plays,p=>Number(p.pitch_balls)>0),strikes=count(plays,p=>Number(p.pitch_strikes)>0)
  const other=plays.length-balls-strikes
  // The range is for inspection of original score codes, not a physical coordinate conversion.
  const sourceX=Math.max(60,domain?.x||60,...valid.map(p=>Math.abs(Number(p.pitchoutside)))),sourceY=Math.max(70,domain?.y||70,...valid.map(p=>Number(p.pitchheight)))
  // Leave more space around a schematic zone. The original codes stay proportional.
  const plot={left:90,top:94,width:340,height:250}
  const point=p=>[260+Number(p.pitchoutside)/sourceX*plot.width/2,plot.top+plot.height-Number(p.pitchheight)/sourceY*plot.height]
  const bins=Array.from({length:84},()=>0)
  for(const p of valid){const [x,y]=point(p);const c=Math.min(11,Math.max(0,Math.floor((x-plot.left)/plot.width*12))),r=Math.min(6,Math.max(0,Math.floor((y-plot.top)/plot.height*7)));bins[r*12+c]++}
  const peak=Math.max(1,...bins)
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
  const hands=[...new Set(plays.map(p=>p.batter_bats).filter(Boolean))]
  const handedness=hands.length?hands.map(handLabel).join(' / '):'Onbekend'
  return <Frame compact={compact} eyebrow="MIJN OG / SCOUTING" heading="Pitchanalyse" title={title} subtitle={compact?'Broncodes · geen echte locaties':sourceMode?'Bronregistratie · geen echte locaties':'Strikezone · catcherperspectief'} actions={atBat?<button type="button" className="bs-atbat-clear" onClick={()=>{setSelected(null);onClearAtBat?.()}}>← Alle slagbeurten</button>:<div className="bs-location-toggle" aria-label="Pitchweergave">{[['registrations','Uitkomsten'],['points','Bronpunten'],['heat','Bronheatmap']].map(([key,label])=><button type="button" key={key} aria-pressed={displayMode===key} onClick={()=>{setMode(key);setSelected(null);if(key==='registrations')onPitchFilter?.('all')}}>{label}</button>)}</div>}>
    {atBat&&<div className="bs-atbat-header" aria-live="polite"><strong>{hitKind(atBat.hit)} · inning {atBat.hit.inning??'—'}</strong><span>{eventDate(atBat.hit)} · {atBat.hit.pitcher_name||'Onbekende pitcher'}{atBat.status==='ready'?' · '+atBat.total+' pitches':atBat.status==='loading'?' · Laden…':' · Niet geladen'}</span></div>}
    <div className="bs-location-visual"><svg viewBox="0 0 520 450" role="img" aria-label={sourceMode?'Originele pitchcodes, geen werkelijke pitchlocaties':'Schematische strikezone boven home plate, vanuit de catcher'}>
      <Stadium uid={uid}/>
      <g aria-label="Schematische strikezone; niet gekalibreerd op de broncodes">
        <rect x="207" y="130" width="106" height="166" fill="#121c21" fillOpacity=".42" stroke="#f8fafc" strokeOpacity=".92" strokeWidth="1.6" strokeDasharray={sourceMode?'5 3':undefined}/>
        {[1,2].map(i=><g key={i} stroke="#f8fafc" strokeOpacity=".75" strokeWidth="1" strokeDasharray="4 3"><path d={'M '+(207+106*i/3)+' 130 V296'}/><path d={'M207 '+(130+166*i/3)+' H313'}/></g>)}
        <text x="260" y="119" textAnchor="middle" fill="#f3f5f2" fontSize="10" fontWeight="700" stroke="#182024" strokeWidth="2.5" paintOrder="stroke">SCHEMATISCHE STRIKEZONE</text>
      </g>
      {sourceMode&&<text x="260" y="380" textAnchor="middle" fill="#d9dedb" fontSize="10">Broncodes · geen inside/outside</text>}
      {displayMode==='registrations'&&<g>
        <rect x="196" y="184" width="128" height="78" rx="9" fill="#111a21" fillOpacity=".85" stroke="#ffffff30"/>
        <text x="260" y="211" textAnchor="middle" fill="#ffb16b" fontSize="11" fontWeight="800" letterSpacing="1.2">STRIKE %</text>
        <text x="260" y="245" textAnchor="middle" fill="#fff" fontSize="31" fontWeight="800">{percent(strikes,plays.length)}</text>
        <text x="260" y="348" textAnchor="middle" fill="#fff" fontSize="12" stroke="#20201b" strokeWidth="3" paintOrder="stroke">Werkelijke locaties niet beschikbaar</text>
      </g>}
      {displayMode==='heat'&&bins.map((v,i)=>v>0?<g key={i}><rect x={plot.left+i%12*plot.width/12} y={plot.top+Math.floor(i/12)*plot.height/7} width={plot.width/12} height={plot.height/7} rx="2" fill={pitchFilter==='all'?'#ff922d':pitchColors[pitchFilter]} fillOpacity={.15+.72*v/peak} stroke="#fff" strokeOpacity=".15"><title>{v} geregistreerde bronpunten</title></rect><text x={plot.left+(i%12+.5)*plot.width/12} y={plot.top+(Math.floor(i/12)+.58)*plot.height/7} fill="#fff" fontSize="11" textAnchor="middle" fontWeight="700">{v}</text></g>:null)}
      {displayMode==='points'&&valid.map((p,i)=>{const [cx,cy]=point(p),kind=pitchKind(p),key=eventKey(p);return <circle key={key+'-'+i} cx={cx} cy={cy} r={chosen===p?6:atBat?5:3.6} fill={pitchColors[kind]} fillOpacity={atBat?1:.8} stroke="#fff" strokeWidth={atBat?1.1:.7} onClick={()=>setSelected(key)} className="bs-location-point"><title>{(p.pitchLabel?'Pitch '+p.pitchLabel+' · ':'')+kind+' · count '+countLabel(p)+' · bron x '+p.pitchoutside+' · y '+p.pitchheight+' · '+(p.narrative||'')}</title></circle>})}
      {atBat&&labels.map(l=><g key={l.key} pointerEvents="none"><path d={'M'+l.cx+' '+l.cy+' L'+l.x+' '+(l.y+3)} stroke="#e8ece8" strokeOpacity=".65" strokeWidth=".7"/><text x={l.x} y={l.y} textAnchor="middle" fill="#fff" fontSize="12" fontWeight="800" stroke="#10171c" strokeWidth="3.5" paintOrder="stroke">{l.label}</text></g>)}
      {atBat&&atBat.status!=='ready'&&<text x="260" y="215" textAnchor="middle" fill="#fff" stroke="#121b21" strokeWidth="4" paintOrder="stroke" fontSize="15" fontWeight="700">{atBat.status==='loading'?'Slagbeurt laden…':'Geen slagbeurt geladen'}</text>}
      {sourceMode&&<g><rect x="88" y="12" width="344" height="24" rx="12" fill="#151b21" fillOpacity=".86"/><text x="260" y="28" fill="#ffbc85" fontSize="11" textAnchor="middle" fontWeight="700">BRONCODES · GEEN WERKELIJKE PITCHLOCATIES</text></g>}
    </svg></div>
    <Legend colors={pitchColors} value={pitchFilter} onChange={changePitchFilter}/>
    {atBat?.status==='ready'&&<div className="bs-pitch-sequence" aria-label="Pitchvolgorde">{plays.map(p=><button type="button" key={eventKey(p)} aria-pressed={selected===eventKey(p)} onClick={()=>setSelected(eventKey(p))} title={'Count '+countLabel(p)}><b style={{background:pitchColors[pitchKind(p)]}}>{p.pitchLabel}</b><span>{pitchKind(p)}{!validPitch(p)?' · geen bronpunt':''}<small>{countLabel(p)}</small></span></button>)}</div>}
    {atBat?.status==='error'&&<div className="bs-location-note" role="alert">{atBat.error}</div>}
    {atBat?.status==='ready'&&(!atBat.complete||atBat.aggregated)&&<div className="bs-location-note">{!atBat.complete?'Slagbeurt mogelijk onvolledig. Nummers volgen de beschikbare registraties. ':''}{atBat.aggregated?'Een nummerbereik is een gebundelde registratie.':''}</div>}
    <KPIs items={[[ pitchFilter==='all'?'Pitches':'Geselecteerd',plays.reduce((sum,p)=>sum+Number(p.pitch_pitches||0),0) ],['Called strikes',count(plays,p=>pitchKind(p)==='Called strike')],['Swing & miss',count(plays,p=>pitchKind(p)==='Swing & miss')],['In play',count(plays,p=>pitchKind(p)==='In play')]]}/>
    {!compact&&<div className="bs-location-note">Slaghandigheid uit Boxscore: {handedness}. {hands.includes('S')?'Werkelijke slagkant van switch hitters per pitch onbekend.':''} De broncodes worden niet gespiegeld zolang de referentierichting niet bevestigd is.</div>}
    {chosen&&displayMode==='points'&&<div className="bs-location-detail"><strong>{pitchKind(chosen)} · count {countLabel(chosen)} · inning {chosen.inning??'—'}</strong><span>Tegenstander: {opponent(chosen,role)} · {eventDate(chosen)}</span><span>Pitcher: {chosen.pitcher_name||'Onbekend'} · slagvrouw: {chosen.batter_name||'Onbekend'} ({handLabel(chosen.batter_bats)})</span><span>Bronwaarden: {chosen.pitchoutside} / {chosen.pitchheight}</span><span>{chosen.narrative||'Geen wedstrijdomschrijving.'}</span></div>}
    {compact?<div className="bs-location-note">{sourceMode?valid.length+' / '+plays.length+' bronpunten':'Strike% op basis van geregistreerde uitkomsten'}</div>:<div className="bs-location-note">{sourceMode?'Bronpunten zijn scorecodes. Ze hangen vrijwel volledig samen met de geregistreerde ball/strike-uitkomst en mogen niet als echte pitchposities of Zone% worden gelezen. '+valid.length+' / '+plays.length+' bruikbare bronpunten.':'De 3×3 strikezone is een illustratie. De bron levert geen betrouwbaar onafhankelijke pitchlocaties. Strike% is gebaseerd op geregistreerde strikes, niet op pitches binnen de zone.'}{other>0?' · '+other+' overige registraties.':''}</div>}
  </Frame>
}

// Use one common source-distance scale across seasons. All playing-field geometry is in feet.
export function SprayMap({plays,title,role='batter',hitResult='all',onHitResult,compact=false,selectedHit,onSelectHit}) {
  const uid=useId().replace(/:/g,'')+'-spray-'
  const [selected,setSelected]=useState(null)
  const plotted=plays.map(p=>({p,point:calibrateSprayPoint(p)})).filter(({point})=>point)
  const visible=plotted.filter(({point})=>inSprayViewport(point))
  const conflicts=visible.filter(({p,point})=>hitKind(p)!=='Homerun'&&Math.abs(point.angle)<=45&&beyondReferenceFence(point))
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
        {conflict&&<circle cx={cx} cy={cy} r="17" stroke="#ffd368" strokeWidth="2.5" strokeDasharray="4 3" fill="none"/>}
        <circle cx={cx} cy={cy} r={active?14:11} fill={hitColors[kind]} fillOpacity=".97" stroke={active?'#ffb16b':'#f8fafc'} strokeWidth={active?4:2.5} className="bs-location-point" tabIndex={0} role="button" aria-label={kind+' · count '+countLabel(p)+' · '+(role==='pitcher'?(p.batter_name||'onbekende slagvrouw'):(p.pitcher_name||'onbekende pitcher'))+' op '+eventDate(p)} onClick={()=>selectHit(p)} onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();selectHit(p)}}}><title>{kind+' · count '+countLabel(p)+' · '+(role==='pitcher'?(p.batter_name||'Onbekende slagvrouw'):(p.pitcher_name||'Onbekende pitcher'))+' · '+opponent(p,role)+' · '+(p.narrative||'')}</title></circle>
      </g>})}
    </svg></div>
    <div className="bs-location-legend bs-filter-legend" role="group" aria-label="Filter slagresultaat"><button type="button" aria-pressed={hitResult==='all'} onClick={()=>{setSelected(null);onHitResult?.('all')}}>Alles</button>{Object.entries(hitColors).map(([label,color])=><button type="button" key={label} aria-pressed={hitResult===label} onClick={()=>{setSelected(null);onHitResult?.(hitResult===label?'all':label)}}><i style={{background:color}}/>{label}</button>)}</div>
    <KPIs items={[[ 'Contactacties',plays.length ],['Hits',count(plays,p=>Number(p.h)>0||Number(p.homerun)>0)],['Homeruns',count(plays,p=>Number(p.homerun)>0)],['Op kaart',visible.length]]}/>
    {chosen&&<div className="bs-location-detail"><strong>{hitKind(chosen.p)} · inning {chosen.p.inning??'—'}</strong><span className="bs-count-label"><strong>Count vóór contact: {countLabel(chosen.p)}</strong></span><span>Tegenstander: {opponent(chosen.p,role)} · {eventDate(chosen.p)}</span><span>Pitcher: {chosen.p.pitcher_name||'Onbekend'} ({handLabel(chosen.p.pitcher_throws)})</span>{role==='pitcher'&&<span>Slagvrouw: {chosen.p.batter_name||'Onbekend'} ({handLabel(chosen.p.batter_bats)})</span>}<span>Bronafstand {chosen.point.distance} · richting {chosen.point.angle}° · contacttype {chosen.p.hittype??'onbekend'}</span><span>{chosen.p.narrative||'Geen wedstrijdomschrijving.'}</span></div>}
    {compact?<div className="bs-location-note">{visible.length} / {plays.length} op kaart · Afstanden indicatief. {conflicts.length>0?conflicts.length+' niet-HR buiten het referentiehek (gele ring).':''}</div>:<div className="bs-location-note">{visible.length} / {plays.length} contactacties op de kaart. Vaste projectie gereconstrueerd uit de KNBSB-referentie (Annick Jansen, reguliere competitie 2026). Bronafstanden zijn niet bewezen fysieke meters. Geen kunstmatige verplaatsing van slagpunten. {conflicts.length>0?conflicts.length+' niet-HR buiten het referentiehek (gele ring); officieel resultaat blijft intact. ':''}{plotted.length>visible.length?(plotted.length-visible.length)+' punten buiten het vaste kaartbereik.':''}</div>}
  </Frame>
}
