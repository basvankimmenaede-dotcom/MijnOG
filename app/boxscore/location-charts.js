'use client'

import { useId, useState } from 'react'
import './location-charts.css'
import { classifyContact as hitKind, contactColors as hitColors, fenceFeet, distanceConflict, displayDistance } from '../../lib/boxscore-scouting.mjs'

const n=v=>v==null||v===''?null:Number.isFinite(Number(v))?Number(v):null
const pitch=p=>Number(p.pitch_pitches)>0
const hit=p=>Number(p.hittype)>0||Number(p.hitdistance)>0
const validPitch=p=>pitch(p)&&n(p.pitchheight)>0&&n(p.pitchoutside)!=null
const validHit=p=>hit(p)&&n(p.hitdistance)>0&&n(p.hitpull)!=null&&Math.abs(Number(p.hitpull))<=90
const count=(rows,fn)=>rows.filter(fn).length
const percent=(a,b)=>b?(a/b*100).toLocaleString('nl-NL',{maximumFractionDigits:1})+'%':'—'
const decimal=v=>v.toLocaleString('nl-NL',{minimumFractionDigits:1,maximumFractionDigits:1})
const pitchKind=p=>Number(p.pitch_balls)>0?'Ball':Number(p.pitch_strikes)>0?'Strike':'Overig'
const pitchColors={Ball:'#75cc72',Strike:'#ff9b35',Overig:'#61b9ec'}
const feetToMeters=0.3048
const field={base:60,rubber:43,circle:8,fence:fenceFeet,track:12}
const formatDist=ft=>decimal(ft*feetToMeters)+' m*'
const handLabel=h=>({L:'Links (L)',R:'Rechts (R)',S:'Switch (S)'})[h]||'Onbekend'
const eventDate=p=>p.game_date?String(p.game_date).slice(0,10):'Datum onbekend'
const opponent=(p,role)=> (role==='pitcher'?p.batter_team:p.pitcher_team)||'Onbekend'

function Legend({colors}) {
  return <div className="bs-location-legend">{Object.entries(colors).map(([label,color])=><span key={label}><i style={{background:color}}/>{label}</span>)}</div>
}
function KPIs({items}) {
  return <div className="bs-location-kpis">{items.map(([label,value])=><div key={label}><span>{label}</span><strong>{value}</strong></div>)}</div>
}
function Frame({eyebrow,heading,title,subtitle,actions,children}) {
  return <article className="bs-location-card"><header className="bs-location-head"><div className="bs-location-heading"><span>{eyebrow}</span><h4>{heading}</h4><p>{subtitle} · {title}</p></div>{actions}</header>{children}</article>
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
    <path d="M220 421 L0 268 M300 421 L520 268" stroke="#f6eee0" strokeOpacity=".8" strokeWidth="3.4"/>
    <path d="M204 411 L127 385 L163 353 L222 375 M316 411 L393 385 L357 353 L298 375" fill="none" stroke="#f9f2de" strokeWidth="2.4" strokeOpacity=".48"/>
    <rect y="167" width="520" height="283" opacity=".1" filter={t('grain')} style={{mixBlendMode:'soft-light'}}/>
    <rect width="520" height="450" fill={t('vignette')}/>
    <ellipse cx="260" cy="425" rx="56" ry="8" fill="#1d1714" opacity=".45"/>
    <path d="M216 407 H304 L300 424 L260 440 L220 424Z" fill="#e2ded1" stroke="#fff9ee" strokeWidth="1.8"/>
    <path d="M216 407 H304 L300 424 L260 440 L220 424Z" fill="#c6b6a1" opacity=".16" filter={t('grain')}/>
  </g>
}

export function PitchMap({plays,domain,title,role='batter'}) {
  const uid=useId().replace(/:/g,'')+'-pitch-'
  const [mode,setMode]=useState('registrations')
  const [selected,setSelected]=useState(null)
  const valid=plays.filter(validPitch)
  const balls=count(plays,p=>pitchKind(p)==='Ball'),strikes=count(plays,p=>pitchKind(p)==='Strike')
  const other=plays.length-balls-strikes
  // The range is for inspection of original score codes, not a physical coordinate conversion.
  const sourceX=Math.max(60,domain?.x||60),sourceY=Math.max(70,domain?.y||70)
  const point=p=>[260+Number(p.pitchoutside)/sourceX*215,370-Number(p.pitchheight)/sourceY*302]
  const bins=Array.from({length:84},()=>0)
  for(const p of valid){const [x,y]=point(p);const c=Math.min(11,Math.max(0,Math.floor((x-45)/430*12))),r=Math.min(6,Math.max(0,Math.floor((y-68)/302*7)));bins[r*12+c]++}
  const peak=Math.max(1,...bins)
  const chosen=valid.find(p=>String(p.game_id)+'-'+p.id===selected)
  const sourceMode=mode!=='registrations'
  const hands=[...new Set(plays.map(p=>p.batter_bats).filter(Boolean))]
  const handedness=hands.length?hands.map(handLabel).join(' / '):'Onbekend'
  return <Frame eyebrow="MIJN OG / SCOUTING" heading="Pitchanalyse" title={title} subtitle={sourceMode?'Bronregistratie · geen echte locaties':'Strikezone · catcherperspectief'} actions={<div className="bs-location-toggle" aria-label="Pitchweergave">{[['registrations','Uitkomsten'],['points','Bronpunten'],['heat','Bronheatmap']].map(([key,label])=><button type="button" key={key} aria-pressed={mode===key} onClick={()=>{setMode(key);setSelected(null)}}>{label}</button>)}</div>}>
    <div className="bs-location-visual"><svg viewBox="0 0 520 450" role="img" aria-label={sourceMode?'Originele pitchcodes, geen werkelijke pitchlocaties':'Schematische strikezone boven home plate, vanuit de catcher'}>
      <Stadium uid={uid}/>
      {!sourceMode&&<><rect x="188" y="122" width="144" height="202" fill="#10171c" fillOpacity={sourceMode ? .28 : .56} stroke="white" strokeWidth="2.2" strokeDasharray={sourceMode?'5 5':undefined}/>
      {[1,2].map(i=><g key={i} stroke="#edece8" strokeOpacity=".76" strokeWidth="1.1" strokeDasharray="5 4"><path d={'M '+(188+48*i)+' 122 V324'}/><path d={'M188 '+(122+202/3*i)+' H332'}/></g>)}
      <path d="M176 122 H160 V324 H176 M160 223 H169" stroke="#f2f4f3" strokeWidth="1.4" fill="none"/>
      {['Hoog','Midden','Laag'].map((l,i)=><text key={l} x="151" y={126+99*i} textAnchor="end" fill="#fff" fontSize="13" fontWeight="650" stroke="#142024" strokeWidth="2.5" paintOrder="stroke">{l}</text>)}</>}
      {sourceMode&&<g><rect x="45" y="68" width="430" height="302" fill="#0c171c" fillOpacity=".72" stroke="#ffffff75"/>{[0,1,2,3,4].map(i=><g key={i}><line x1={45+i*107.5} x2={45+i*107.5} y1="68" y2="370" stroke="#ffffff30"/><text x={45+i*107.5} y="385" textAnchor="middle" fill="#eee" fontSize="10">{Math.round((i-2)*sourceX/2)}</text></g>)}<text x="260" y="398" textAnchor="middle" fill="#fff" fontSize="10">Horizontale broncode — geen inside/outside</text></g>}
      {mode==='registrations'&&<g>
        <rect x="196" y="184" width="128" height="78" rx="9" fill="#111a21" fillOpacity=".85" stroke="#ffffff30"/>
        <text x="260" y="211" textAnchor="middle" fill="#ffb16b" fontSize="11" fontWeight="800" letterSpacing="1.2">STRIKE %</text>
        <text x="260" y="245" textAnchor="middle" fill="#fff" fontSize="31" fontWeight="800">{percent(strikes,plays.length)}</text>
        <text x="260" y="348" textAnchor="middle" fill="#fff" fontSize="12" stroke="#20201b" strokeWidth="3" paintOrder="stroke">Werkelijke locaties niet beschikbaar</text>
      </g>}
      {mode==='heat'&&bins.map((v,i)=>v>0?<g key={i}><rect x={45+i%12*430/12} y={68+Math.floor(i/12)*302/7} width={430/12} height={302/7} rx="2" fill="#ff922d" fillOpacity={.15+.72*v/peak} stroke="#fff" strokeOpacity=".15"><title>{v} geregistreerde bronpunten</title></rect><text x={45+(i%12+.5)*430/12} y={68+(Math.floor(i/12)+.58)*302/7} fill="#fff" fontSize="11" textAnchor="middle" fontWeight="700">{v}</text></g>:null)}
      {mode==='points'&&valid.map((p,i)=>{const [cx,cy]=point(p),kind=pitchKind(p),key=String(p.game_id)+'-'+p.id;return <circle key={key+'-'+i} cx={cx} cy={cy} r={chosen===p?6:3.6} fill={pitchColors[kind]} fillOpacity=".8" stroke="#fff" strokeWidth=".7" onClick={()=>setSelected(key)} className="bs-location-point"><title>{kind+' · bron x '+p.pitchoutside+' · y '+p.pitchheight+' · '+(p.narrative||'')}</title></circle>})}
      {sourceMode&&<g><rect x="88" y="12" width="344" height="24" rx="12" fill="#151b21" fillOpacity=".86"/><text x="260" y="28" fill="#ffbc85" fontSize="11" textAnchor="middle" fontWeight="700">BRONCODES · GEEN WERKELIJKE PITCHLOCATIES</text></g>}
    </svg></div>
    <Legend colors={pitchColors}/>
    <KPIs items={[[ 'Pitches',plays.length ],['Strikes',strikes],['Balls',balls],['Strike %',percent(strikes,plays.length)]]}/>
    <div className="bs-location-note">Slaghandigheid uit Boxscore: {handedness}. {hands.includes('S')?'Werkelijke slagkant van switch hitters per pitch onbekend.':''} De broncodes worden niet gespiegeld zolang de referentierichting niet bevestigd is.</div>
    {chosen&&mode==='points'&&<div className="bs-location-detail"><strong>{pitchKind(chosen)} · inning {chosen.inning??'—'}</strong><span>Tegenstander: {opponent(chosen,role)} · {eventDate(chosen)}</span><span>Pitcher: {chosen.pitcher_name||'Onbekend'} · slagvrouw: {chosen.batter_name||'Onbekend'} ({handLabel(chosen.batter_bats)})</span><span>Bronwaarden: {chosen.pitchoutside} / {chosen.pitchheight}</span><span>{chosen.narrative||'Geen wedstrijdomschrijving.'}</span></div>}
    <div className="bs-location-note">{sourceMode?'Bronpunten zijn scorecodes. Ze hangen vrijwel volledig samen met de geregistreerde ball/strike-uitkomst en mogen niet als echte pitchposities of Zone% worden gelezen. '+valid.length+' / '+plays.length+' bruikbare bronpunten.':'De 3×3 strikezone is een illustratie. De bron levert geen betrouwbaar onafhankelijke pitchlocaties. Strike% is gebaseerd op geregistreerde strikes, niet op pitches binnen de zone.'}{other>0?' · '+other+' overige registraties.':''}</div>
  </Frame>
}

// Use one common source-distance scale across seasons. All playing-field geometry is in feet.
export function SprayMap({plays,maxDistance,maxLateral,title}) {
  const uid=useId().replace(/:/g,'')+'-spray-'
  const [selected,setSelected]=useState(null)
  const valid=plays.filter(validHit)
  const longest=Math.max(0,...valid.map(p=>Number(p.hitdistance)))
  const conflicts=count(valid,distanceConflict)
  const extent=Math.max(330,Number(maxDistance)||330,longest)
  const lateral=Math.max(160,Number(maxLateral)||0,...valid.map(p=>Math.abs(Math.sin(Number(p.hitpull)*Math.PI/180)*Number(p.hitdistance))))
  const s=Math.min(1.13,235/lateral,350/extent),ox=260,oy=410
  const xy=(angle,d)=>[ox+Math.sin(angle*Math.PI/180)*d*s,oy-Math.cos(angle*Math.PI/180)*d*s]
  const arc=(d,a=45)=>{const left=xy(-a,d),right=xy(a,d),r=d*s;return 'M '+left.join(' ')+' A '+r+' '+r+' 0 0 1 '+right.join(' ')}
  const sector=(d,a=45)=>'M '+ox+' '+oy+' L '+xy(-a,d).join(' ')+' A '+(d*s)+' '+(d*s)+' 0 0 1 '+xy(a,d).join(' ')+' Z'
  const base1=xy(45,field.base),base3=xy(-45,field.base),base2=xy(0,Math.SQRT2*field.base),rubber=xy(0,field.rubber)
  const fenceLeft=xy(-45,field.fence),fenceRight=xy(45,field.fence)
  const chosen=valid.find(p=>String(p.game_id)+'-'+p.id===selected)
  const t=key=>'url(#'+uid+key+')'
  return <Frame eyebrow="MIJN OG / SCOUTING" heading="Hittinganalyse" title={title} subtitle="Spray chart · dames fastpitch" actions={<span className="bs-location-chip">70 M · REFERENTIEHEK</span>}>
    <div className="bs-location-visual"><svg viewBox="0 0 520 450" role="img" aria-label="Softbaldiamant met referentiehek op 70 meter, geregistreerde slagrichtingen en indicatieve afstanden">
      <defs>
        <radialGradient id={uid+'background'}><stop stopColor="#344c35"/><stop offset="1" stopColor="#10221d"/></radialGradient>
        <radialGradient id={uid+'grass'} cx=".5" cy=".72" r=".77"><stop stopColor="#587b38"/><stop offset=".55" stopColor="#396d36"/><stop offset="1" stopColor="#234c31"/></radialGradient>
        <linearGradient id={uid+'dirt'} x2=".15" y2="1"><stop stopColor="#c2966b"/><stop offset="1" stopColor="#91603e"/></linearGradient>
        <pattern id={uid+'stripes'} width="42" height="42" patternUnits="userSpaceOnUse" patternTransform="rotate(-24)"><rect width="21" height="42" fill="#c5d891" opacity=".12"/></pattern>
        <filter id={uid+'grain'} x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".65" numOctaves="3" seed="9"/><feColorMatrix type="saturate" values="0"/></filter>
      </defs>
      <rect width="520" height="450" fill={t('background')}/>
      {Array.from({length:36},(_,i)=>{const a=-83+i*4.75;const [x,y]=xy(a,field.fence+34+((i*19)%18));return <circle key={i} cx={x} cy={y} r={8+((i*13)%12)} fill={i%3===0?'#1b3729':'#162b23'} opacity=".65"/>})}
      <path d={sector(field.fence+22,58)} fill="#283f30"/>
      <path d={sector(field.fence)} fill="#b48b60"/>
      <path d={sector(field.fence-field.track)} fill={t('grass')}/>
      <path d={sector(field.fence-field.track)} fill={t('stripes')}/>
      <path d={sector(field.fence-field.track)} opacity=".12" filter={t('grain')} style={{mixBlendMode:'soft-light'}}/>
      {[100,150,200].map(d=><g key={d}><path d={arc(d)} stroke="#e6eddd" strokeOpacity=".5" strokeDasharray="4 5" strokeWidth=".8" fill="none"/><text x={ox+7} y={oy-d*s-5} fill="#f3f5ec" fontSize="10" stroke="#1b4729" strokeWidth="2" paintOrder="stroke">{Math.round(d*feetToMeters)} m</text></g>)}
      <path d={sector(95)} fill={t('dirt')}/>
      <path d={sector(95)} opacity=".14" filter={t('grain')} style={{mixBlendMode:'soft-light'}}/>
      <circle cx={rubber[0]} cy={rubber[1]} r={field.circle*s} stroke="#fff4e1" strokeWidth="1.5" fill="#a77450"/>
      <rect x={rubber[0]-1*s} y={rubber[1]-.3*s} width={2*s} height={.6*s} fill="white"/>
      <path d={'M '+ox+' '+oy+' L '+base1.join(' ')+' L '+base2.join(' ')+' L '+base3.join(' ')+' Z'} stroke="#d4b28e" strokeWidth="1" fill="none"/>
      <path d={'M '+fenceLeft.join(' ')+' L '+ox+' '+oy+' L '+fenceRight.join(' ')} stroke="#fff9eb" strokeWidth="1.6" fill="none"/>
      <path d={arc(field.fence)} fill="none" stroke="#152c23" strokeWidth="8"/>
      {Array.from({length:19},(_,i)=>-45+i*5).map(a=>{const [x,y]=xy(a,field.fence);return <circle key={a} cx={x} cy={y} r="2" fill="#8d9f8c"/>})}
      <path d={arc(field.fence)} fill="none" stroke="#ffd368" strokeWidth="2.8"/>
      {[fenceLeft,fenceRight].map(([x,y],i)=><g key={i}><path d={'M '+x+' '+(y+2)+' v-21'} stroke="#edc54f" strokeWidth="3.2"/><circle cx={x} cy={y-21} r="1.9" fill="#fff2a1"/></g>)}
      {[base1,base2,base3].map(([x,y],i)=><rect key={i} x={x-3.1} y={y-3.1} width="6.2" height="6.2" fill="white" transform={'rotate(45 '+x+' '+y+')'}/>)}
      <path d={'M '+(ox-4.8)+' '+(oy-5)+' h9.6 v5 l-4.8 4 -4.8 -4Z'} fill="white"/>
      {[[-30,'LF'],[0,'CF'],[30,'RF']].map(([a,label])=>{const [x,y]=xy(a,183);return <text key={label} x={x} y={y} fill="#f8f9e9" opacity=".85" fontSize="15" fontWeight="800" textAnchor="middle" stroke="#24432c" strokeWidth="3" paintOrder="stroke">{label}</text>})}
      <path d={'M260 '+(oy-field.fence*s-5)+' V'+(oy-field.fence*s-25)} stroke="#f7cf62" strokeWidth="1.2"/>
      <rect x="181" y={oy-field.fence*s-53} width="158" height="28" rx="7" fill="#15241d" stroke="#e3b94d"/>
      <text x="260" y={oy-field.fence*s-35} fill="#ffe1a0" fontSize="10.5" fontWeight="800" textAnchor="middle">HOMERUNHEK · 70 M</text>
      {valid.map((p,i)=>{const conflict=distanceConflict(p),[cx,cy]=xy(Number(p.hitpull),displayDistance(p)),kind=hitKind(p),key=String(p.game_id)+'-'+p.id;return <g key={key+'-'+i}>{kind==='Homerun'&&<path d={'M '+ox+' '+oy+' L '+cx+' '+cy} stroke="#ff9b43" strokeOpacity=".7" strokeWidth="1" strokeDasharray="3 5"/>}<circle cx={cx} cy={cy} r={chosen===p?7:kind==='Homerun'?5.4:3.8} fill={hitColors[kind]} fillOpacity={conflict ? .2 : .95} stroke={conflict?hitColors[kind]:'#e1e6dd'} strokeWidth={conflict?2:1} strokeDasharray={conflict?'2 2':undefined} className="bs-location-point" onClick={()=>setSelected(key)}><title>{kind+' · '+formatDist(Number(p.hitdistance))+' · '+(p.pitcher_name||'Onbekende pitcher')+' · '+(p.pitcher_team||'Onbekende tegenstander')+(conflict?' · afwijkende bronafstand; alleen richting getoond':'')+' · '+(p.narrative||'')}</title></circle></g>})}
      <text x="260" y="438" fill="#e8ecdf" fontSize="10" textAnchor="middle" fontWeight="650" letterSpacing="1.1">HOME PLATE</text>
    </svg></div>
    <Legend colors={hitColors}/>
    <KPIs items={[[ 'Contactacties',plays.length ],['Hits',count(plays,p=>Number(p.h)>0||Number(p.homerun)>0)],['Homeruns',count(plays,p=>Number(p.homerun)>0)],['Verste bronafstand*',longest?formatDist(longest):'—']]}/>
    {chosen&&<div className="bs-location-detail"><strong>{hitKind(chosen)} · {formatDist(Number(chosen.hitdistance))} · inning {chosen.inning??'—'}</strong><span>Tegenstander: {opponent(chosen,'batter')} · {eventDate(chosen)}</span><span>Pitcher: {chosen.pitcher_name||'Onbekend'} ({handLabel(chosen.pitcher_throws)})</span><span>Bronafstand {chosen.hitdistance} · richting {chosen.hitpull}{distanceConflict(chosen)?' · afwijkende afstand, alleen richting aan hek weergegeven':''}</span><span>{chosen.narrative||'Geen wedstrijdomschrijving.'}</span></div>}
    <div className="bs-location-note">{valid.length} / {plays.length} contactacties met richting en afstand. * Afstanden voorlopig omgerekend alsof de bron feet gebruikt. Geregistreerde schattingen, geen gemeten landingspunten. Hek op 70 m als referentie. {conflicts>0?conflicts+' niet-HR met bronafstand buiten het hek: open gestippelde markering aan het hek toont uitsluitend de richting, niet de afstand. ':''} Officiële slagresultaten blijven intact; veldafmetingen kunnen per locatie verschillen.</div>
  </Frame>
}
