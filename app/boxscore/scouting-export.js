'use client'

import {useMemo,useState} from 'react'
import {buildPlayerIndex,identityFor,normalizePlayerName} from '../../lib/boxscore-player-identity.mjs'
import {battingTotals} from '../../lib/boxscore-import.mjs'
import {pitchOutcome,eventBatting,firstPitchStats,situationSplits,baseMask} from '../../lib/boxscore-match-report.mjs'
import {classifyContact,contactColors,contactTypeLabel,prePitchCount} from '../../lib/boxscore-scouting.mjs'
import {calibrateSprayPoint,inSprayViewport,sprayReference} from '../../lib/boxscore-spray-projection.mjs'

const n=v=>Number.isFinite(Number(v))?Number(v):0
const valid=v=>v!=null&&v!==''&&Number.isFinite(Number(v))
const sum=(a,f)=>a.reduce((s,v)=>s+f(v),0)
const pct=(a,b)=>b>0?Math.round(a/b*100)+'%':'—'
const avg=v=>v==null?'—':Number(v).toFixed(3).replace(/^0/,'')
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const terminal=p=>n(p.pa)>0||n(p.ab)>0
const pitch=p=>n(p.pitch_pitches)>0
const contact=p=>n(p.hittype)>0||n(p.hitdistance)>0
const weight=(season,latest)=>{const diff=Number(latest.slice(2))-Number(season.slice(2));return diff<=0?1:diff===1?.5:.17*Math.pow(.5,diff-2)}
const sorted=rows=>[...rows].sort((a,b)=>String(a.game_date||'').localeCompare(String(b.game_date||''))||n(a.game_id)-n(b.game_id)||n(a.inning)-n(b.inning)||n(a.playorder)-n(b.playorder)||n(a.id)-n(b.id))
const t=(headers,rows,cls='')=>'<table class="'+cls+'"><thead><tr>'+headers.map(v=>'<th>'+esc(v)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(v=>'<td>'+esc(v)+'</td>').join('')+'</tr>').join('')+'</tbody></table>'
const section=(num,label,detail='')=>'<div class="section-title"><b><em>'+num+'</em> '+esc(label)+'</b><small>'+esc(detail)+'</small></div>'
const statsLine=s=>[s.pa,avg(s.avg),avg(s.obp),avg(s.slg),s.bb+' / '+pct(s.bb,s.pa),s.so+' / '+pct(s.so,s.pa)]
function weightedTotals(rows,latest){
  return battingTotals(rows.map(r=>({stats:Object.fromEntries(Object.entries(r.stats||{}).map(([k,v])=>[k,n(v)*weight(r.season,latest)]))})))
}
function weightedShare(rows,predicate,latest){
  return pct(sum(rows.filter(predicate),p=>weight(p.season,latest)),sum(rows,p=>weight(p.season,latest)))
}
function plateAppearances(plays){
  const groups=[],pending=new Map()
  for(const p of plays){
    const key=[p.season,p.game_id,p.inning,p.home,p.batterid].join('|')
    const g=pending.get(key)||[]
    g.push(p)
    if(terminal(p)){groups.push({end:p,events:g});pending.delete(key)}
    else pending.set(key,g)
  }
  return groups
}
function rosterAll(games,aliasMap,playerMap){
  const map=new Map()
  for(const g of games){
    for(const p of g.players||[]){
      const id=identityFor(aliasMap,g.competition,p.id),profile=playerMap.get(id)
      if(!profile)continue
      const old=map.get(id)||{id,profile,team:'Onbekend team',teamSeason:'',teamDate:'',teamGame:0,positions:new Set(),games:0,pa:0}
      old.games++;old.pa+=n(p.stats?.pa)
      const team=String(p.team||'').trim(),date=String(g.game_date||''),game=n(g.game_id),season=g.competition
      if(team&&(season>old.teamSeason||(season===old.teamSeason&&(date>old.teamDate||(date===old.teamDate&&(game>old.teamGame||(game===old.teamGame&&team.localeCompare(old.team,'nl')<0))))))){
        old.team=team;old.teamSeason=season;old.teamDate=date;old.teamGame=game;old.positions=new Set(p.positions||[])
      }else if(team===old.team&&season===old.teamSeason){
        for(const pos of p.positions||[])old.positions.add(pos)
      }
      map.set(id,old)
    }
  }
  return [...map.values()].sort((a,b)=>a.team.localeCompare(b.team,'nl')||a.profile.name.localeCompare(b.profile.name,'nl')||a.id.localeCompare(b.id))
}
function direction(rows,latest){
  const usable=rows.filter(p=>valid(p.hitpull)&&Math.abs(n(p.hitpull))<=90&&n(p.hitdistance)>0)
  return [weightedShare(usable,p=>n(p.hitpull)<-15,latest),weightedShare(usable,p=>Math.abs(n(p.hitpull))<=15,latest),weightedShare(usable,p=>n(p.hitpull)>15,latest)].join(' / ')
}
function pitchMaps(plays,latest){
  const usable=plays.filter(p=>pitch(p)&&valid(p.pitchoutside)&&valid(p.pitchheight)&&n(p.pitchheight)>0)
  const sx=Math.max(60,...usable.map(p=>Math.ceil(Math.abs(n(p.pitchoutside))/10)*10)),sy=Math.max(70,...usable.map(p=>Math.ceil(n(p.pitchheight)/10)*10))
  const cells=Array.from({length:9},()=>[])
  // Same schematic frame as location-charts.js; no physical location inference.
  for(const p of usable){
    const x=260+n(p.pitchoutside)/sx*170,y=344-n(p.pitchheight)/sy*250
    if(x<207||x>313||y<130||y>296)continue
    const ix=Math.min(2,Math.floor((x-207)/106*3)),iy=Math.min(2,Math.floor((y-130)/166*3))
    cells[iy*3+ix].push(p)
  }
  function map(label,type,ratioLabel){
    const cellsHtml=cells.map((rows,i)=>{
      const w=p=>weight(p.season,latest)
      let numerator=0,denominator=0,count=0,actual=0
      if(type==='avg'){
        const ab=rows.filter(p=>n(p.ab)>0)
        count=sum(ab,p=>n(p.ab));actual=sum(ab,p=>n(p.h));numerator=sum(ab,p=>w(p)*n(p.h));denominator=sum(ab,p=>w(p)*n(p.ab))
      }else if(type==='miss'){
        const swings=rows.filter(p=>n(p.pitch_pitches)===1&&['Swing & miss','Foutbal','In play'].includes(pitchOutcome(p)))
        count=swings.length;actual=swings.filter(p=>pitchOutcome(p)==='Swing & miss').length;numerator=sum(swings.filter(p=>pitchOutcome(p)==='Swing & miss'),w);denominator=sum(swings,w)
      }else{
        const bip=rows.filter(p=>contact(p)&&[1,2,3,4].includes(n(p.hittype)))
        count=bip.length;actual=bip.filter(p=>n(p.hittype)===2).length;numerator=sum(bip.filter(p=>n(p.hittype)===2),w);denominator=sum(bip,w)
      }
      const rate=denominator?numerator/denominator:null
      const danger=rate==null?0:type==='miss'?1-rate:rate
      const shade=count<10?'#f0eeeb':type==='miss'?(rate>=.30?'#cae9cf':rate<=.15?'#f5c2bc':'#ffe6c1'):(danger>=.32?'#f5c2bc':danger<=.18?'#cae9cf':'#ffe6c1')
      const x=10+(i%3)*30,y=7+Math.floor(i/3)*36
      return '<rect x="'+x+'" y="'+y+'" width="30" height="36" rx="1" fill="'+shade+'" stroke="#fff" stroke-width="1"/><text x="'+(x+15)+'" y="'+(y+17)+'" class="mapvalue">'+(rate==null?'—':type==='avg'?avg(rate):pct(numerator,denominator))+'</text><text x="'+(x+15)+'" y="'+(y+28)+'" class="mapratio">'+actual+'/'+count+'</text>'
    }).join('')
    return '<div class="heatmap"><b>'+label+'</b><small class="ratio-label">'+ratioLabel+'</small><svg viewBox="0 0 110 137" role="img" aria-label="'+label+'">'+cellsHtml+'<rect x="10" y="7" width="90" height="108" rx="1" fill="none" stroke="#998f84" stroke-width=".6"/><path d="M37 121 H73 V126 L55 135 L37 126 Z" fill="#fff" stroke="#998f84" stroke-width=".8"/></svg></div>'
  }
  return '<div class="heatmaps">'+map('AVG','avg','Hits / AB')+map('SWING &amp; MISS','miss','Missers / swings')+map('LINE DRIVE','ld','Line drives / BIP')+'</div><p class="muted small">Pitchlocaties niet gevalideerd; niet gebruiken voor wedstrijdplan. Onder elk gewogen cijfer: werkelijke aantallen. BIP = ballen in het spel met bekend contacttype. Grijs: minder dan 10 AB, swings of BIP.</p>'
}
function spray(rows,latest){
  const points=rows.map(p=>({p,q:calibrateSprayPoint(p)})).filter(({q})=>inSprayViewport(q))
  const colors=Object.entries(contactColors)
  const circles=points.map(({p,q})=>'<circle cx="'+q.x.toFixed(2)+'" cy="'+q.y.toFixed(2)+'" r="13" fill="'+contactColors[classifyContact(p)]+'" fill-opacity=".92" stroke="#fff" stroke-width="2.1"/>').join('')
  const types=[1,2,3,4,0].map(k=>({name:k?contactTypeLabel(k):'Onbekend',count:rows.filter(p=>k?n(p.hittype)===k:![1,2,3,4].includes(n(p.hittype))).length,share:weightedShare(rows,p=>k?n(p.hittype)===k:![1,2,3,4].includes(n(p.hittype)),latest)})).filter(x=>x.name!=='Onbekend'||x.count)
  const legend=colors.map(([k,v])=>'<span><i style="background:'+v+'"></i>'+esc(k)+'</span>').join('')
  return '<div class="spray"><div class="spraytitle">HITTINGANALYSE <small>'+points.length+' op kaart / '+rows.length+' ballen in spel</small></div><div class="fieldrow"><svg viewBox="'+sprayReference.viewBox+'" aria-label="Spraychart"><rect x="-20" y="-100" width="1320" height="1100" fill="#132820"/><path d="M59 548 A564.223 564.223 0 0 1 1181 548 L662 970 Q620 1003 578 970 Z" fill="#b48b60"/><path d="M70 539.934 A554.223 554.223 0 0 1 1170 539.934 L655 960 Q620 990 585 960 Z" fill="#32643a"/><path d="M358 564 A277.316 277.316 0 0 1 881 564 L620 817 Z" fill="#b88960"/><path d="M120 330 L620 817 L1118 335" fill="none" stroke="#fff9eb" stroke-width="4"/><path d="M59 548 A564.223 564.223 0 0 1 1181 548" stroke="#ffd368" stroke-width="7" fill="none"/><circle cx="620" cy="656" r="30" fill="#ae8259"/>'+[[451,648],[619,482],[789,648]].map(([x,y])=>'<rect x="'+(x-10)+'" y="'+(y-10)+'" width="20" height="20" fill="#fff" transform="rotate(45 '+x+' '+y+')"/>').join('')+'<path d="M609 807 H631 V817 L620 828 L609 817 Z" fill="#fff"/>'+[[270,230,'LF'],[620,135,'CF'],[970,230,'RF']].map(([x,y,l])=>'<text x="'+x+'" y="'+y+'" fill="#fff" text-anchor="middle" font-size="38" font-weight="700">'+l+'</text>').join('')+circles+'</svg><div class="legend">'+legend+'</div></div><div class="dir">Links / midden / rechts &nbsp; '+direction(rows,latest)+'</div></div><div class="contact"><b>CONTACTTYPE</b><div class="contactstats">'+types.map(v=>'<div><strong>'+v.share+'</strong><span>'+esc(v.name)+'</span></div>').join('')+'</div></div>'
}
function renderCard(item,games,data,phase){
  const {profile,team,teamSeason,positions}=item
  const seasons=[...profile.aliases.keys()].sort()
  const relevant=g=>!phase||g.phase===phase
  const rows=games.filter(g=>profile.aliases.has(g.competition)&&relevant(g)).flatMap(g=>(g.players||[]).filter(p=>String(p.id)===String(profile.aliases.get(g.competition))).map(p=>({...p,season:g.competition,game:g})))
  const latest=[...new Set(rows.map(r=>r.season))].sort().at(-1)||seasons.at(-1)
  const plays=sorted(data.flatMap(({season,id,value})=>(value.plays||[]).filter(p=>String(p.batterid)===String(id)&&relevant(p)).map(p=>({...p,season}))))
  const attempts=sorted(data.flatMap(({season,value})=>(value.stealAttempts||[]).filter(relevant).map(p=>({...p,season}))))
  const allPA=plateAppearances(plays)
  const last50=allPA.slice(-50),last150=allPA.slice(-150),last20=allPA.slice(-20)
  const recentPlays=last50.flatMap(g=>g.events)
  const ends=last50.map(g=>g.end)
  const recent=eventBatting(last20.map(g=>g.end))
  const previous=eventBatting(allPA.slice(0,Math.max(0,allPA.length-20)).slice(-50).map(g=>g.end))
  const lastDate=last20.at(-1)?.end?.game_date
  const firstDate=last20[0]?.end?.game_date
  const now=new Date(),fresh=lastDate&&firstDate&&Number(latest.slice(2))===now.getFullYear()&&now-Date.parse(firstDate)>=0&&now-Date.parse(firstDate)<=30*86400000
  const enough=recent.pa>=15&&previous.pa>=20&&fresh&&recent.obp!=null&&previous.obp!=null
  const delta=enough?(recent.obp+recent.slg)-(previous.obp+previous.slg):null
  const form=delta==null?'Nog geen actuele vorm':delta>=.20?'HOT':delta>=.08?'WARM':delta<=-.20?'COLD':delta<=-.08?'COOL':'STEADY'
  const formText=recent.pa?(fresh?'Laatste '+recent.pa+' PA':'Laatste '+recent.pa+' PA ('+latest.slice(2)+')')+': '+avg(recent.avg)+' AVG / '+avg(recent.obp)+' OBP':'Geen recente PA geregistreerd'
  const hist=weightedTotals(rows,latest),official=battingTotals(rows),latestRows=rows.filter(r=>r.season===latest)
  const latestStats=battingTotals(latestRows)
  const yearRows=seasons.filter(y=>rows.some(r=>r.season===y)).slice(-3)
  const byYear=yearRows.map(y=>({label:y.slice(2),s:battingTotals(rows.filter(r=>r.season===y)),p:plays.filter(p=>p.season===y&&contact(p))}))
  const bip=plays.filter(contact).slice(-100),pitches=plays.filter(pitch).slice(-500)
  const overallBip=plays.filter(contact)
  const recentStats=eventBatting(ends),recentContact=recentPlays.filter(contact)
  const columns=[...byYear.map(y=>({...y,weighted:false})),{label:'Gewogen',s:hist,p:overallBip,weighted:true},{label:'Laatste 50 PA',s:recentStats,p:recentContact,weighted:false}]
  const share=(col,fn)=>col.weighted?weightedShare(col.p,fn,latest):pct(col.p.filter(fn).length,col.p.length)
  const rateTable=[
    ['PA',...columns.map(c=>c.weighted?official.pa+'*':c.s.pa)],
    ['AVG',...columns.map(c=>avg(c.s.avg))],['OBP',...columns.map(c=>avg(c.s.obp))],['SLG',...columns.map(c=>avg(c.s.slg))],
    ['Vier wijd (BB / BB%)',...columns.map(c=>c.weighted?pct(c.s.bb,c.s.pa):c.s.bb+' / '+pct(c.s.bb,c.s.pa))],
    ['Drie slag (SO / K%)',...columns.map(c=>c.weighted?pct(c.s.so,c.s.pa):c.s.so+' / '+pct(c.s.so,c.s.pa))],
    ['Line drives / ballen in spel',...columns.map(c=>share(c,p=>n(p.hittype)===2))],
    ['Links / midden / rechts',...columns.map(c=>direction(c.p,c.weighted?latest:'sb0000'))]
  ]
  const f=firstPitchStats(recentPlays),firstKnown=n(f.known)
  const singlePitches=recentPlays.filter(p=>n(p.pitch_pitches)===1)
  const swings=singlePitches.filter(p=>['Swing & miss','Foutbal','In play'].includes(pitchOutcome(p)))
  const completed=last50.filter(g=>g.events.some(p=>prePitchCount(p)==='0-0')&&g.events.some(pitch))
  const pitchCounts=completed.map(g=>sum(g.events,p=>n(p.pitch_pitches)))
  const two=eventBatting(ends.filter(p=>prePitchCount(p)?.endsWith('-2')))
  const situ=situationSplits(last150.map(g=>g.end)).rows
  const outs=last150.map(g=>g.end).filter(p=>n(p.outs)===2&&baseMask(p)!=null&&(baseMask(p)&6)>0)
  const situRows=[...situ.filter(x=>['Honken leeg','Lopers op de honken','Runner in scoring position','Bases loaded'].includes(x.label)),{label:'2 outs & RISP',...eventBatting(outs)}]
  const countRows=[['First pitch swing',pct(f.swings,firstKnown)],['First pitch in play',pct(f.inPlay,firstKnown)],['Pitches per PA',pitchCounts.length?(sum(pitchCounts,x=>x)/pitchCounts.length).toFixed(1):'—'],['5+ pitches per PA',pct(pitchCounts.filter(x=>x>=5).length,pitchCounts.length)],['Swing & miss',pct(swings.filter(p=>pitchOutcome(p)==='Swing & miss').length,swings.length)],['AVG met 2 strikes',avg(two.avg)],['Vier wijd / drie slag',recentStats.bb+' / '+recentStats.so]]
  const totalAttempts=official.sb+official.cs
  const recentAttempts=attempts.slice(-50),timed=recentAttempts.filter(a=>a.pitchNumber!=null&&n(a.pitchNumber)>0)
  const groups=new Map()
  for(const a of timed){
    const key='Pitch '+a.pitchNumber+' / '+(a.count||'—')
    const old=groups.get(key)||{label:key,sb:0,cs:0,num:a.pitchNumber}
    old[a.result==='SB'?'sb':'cs']++;groups.set(key,old)
  }
  const sortedGroups=[...groups.values()].sort((a,b)=>b.sb+b.cs-a.sb-a.cs||a.num-b.num)
  const top=sortedGroups.slice(0,3)
  const other=sortedGroups.slice(3)
  if(other.length)top.push({label:'Overige geregistreerde situaties',sb:sum(other,x=>x.sb),cs:sum(other,x=>x.cs)})
  const unknown=recentAttempts.filter(a=>a.pitchNumber==null||n(a.pitchNumber)<=0)
  if(unknown.length)top.push({label:'Pitchnummer onbekend',sb:unknown.filter(a=>a.result==='SB').length,cs:unknown.filter(a=>a.result==='CS').length})
  const stealRows=top.map(g=>[g.label,g.sb+g.cs,g.sb+' / '+g.cs,pct(g.sb+g.cs,recentAttempts.length)])
  if(!stealRows.length)stealRows.push(['Geen timing geregistreerd','—','—','—'])
  const baseCounts=['2nd','3rd','home'].map(k=>[k,recentAttempts.filter(a=>a.base===k).length])
  const outcomeCounts=['Ball','Called strike','Swing & miss','Foutbal'].map(k=>[k,recentAttempts.filter(a=>a.pitchOutcome===k).length])
  const firstSteals=timed.filter(a=>n(a.pitchNumber)===1).length
  const hand=[...new Set(plays.map(p=>p.batter_bats).filter(Boolean))]
  const handText=hand.length===1?({R:'RHB',L:'LHB',S:'Switch'}[hand[0]]||hand[0]):'Slagzijde onbekend'
  const plan=[]
  if(recentStats.pa>=15&&recentStats.bbRate>=.12)plan.push(['COUNT','Geduldig aan slag: '+pct(recentStats.bb,recentStats.pa)+' BB in laatste '+recentStats.pa+' PA.'])
  else if(firstKnown>=15)plan.push(['COUNT',(f.swings/firstKnown>=.4?'Alert op first-pitch swing: ':'First-pitch swing: ')+pct(f.swings,firstKnown)+' ('+f.swings+'/'+firstKnown+' first pitches).'])
  if(swings.length>=20)plan.push(['PITCHING','Swing & miss '+pct(swings.filter(p=>pitchOutcome(p)==='Swing & miss').length,swings.length)+' ('+swings.filter(p=>pitchOutcome(p)==='Swing & miss').length+'/'+swings.length+' swings); pitchlocaties niet gevalideerd.'])
  if(bip.length>=15){const type=[1,2,3,4].sort((a,b)=>bip.filter(p=>n(p.hittype)===b).length-bip.filter(p=>n(p.hittype)===a).length)[0];plan.push(['VERDEDIGING',contactTypeLabel(type)+' '+weightedShare(bip,p=>n(p.hittype)===type,latest)+'; links/midden/rechts '+direction(bip,latest)+'.'])}
  if(totalAttempts>0)plan.push(['RUNNERS',totalAttempts+' pogingen, '+pct(official.sb,totalAttempts)+' succes.'+(timed.length>=3?' '+firstSteals+'/'+timed.length+' bekende pitchnummers op pitch 1.':'')])
  if(!plan.length)plan.push(['GAMEPLAN','Nog onvoldoende geregistreerde waarnemingen.'])
  const header='<header><div><div class="eyebrow">OPPONENT SCOUTING</div><h1>'+esc(profile.name)+'</h1><p>'+esc('Laatst bekende team: '+team+(teamSeason?' ('+teamSeason.slice(2)+')':''))+' · '+esc(handText)+(positions.size?' · '+esc([...positions].join(' / ')):'')+'</p><p>'+esc(phase||'Alle fases')+' · '+esc(latest.slice(2))+(profile.ambiguous?' · bron-ID '+esc(profile.aliases.get(latest)):'')+'</p></div><aside><small>ACTUELE VORM</small><h2>'+esc(form)+'</h2><b>'+esc(formText)+'</b><p>'+recent.h+' H / '+recent.ab+' AB · '+recent.bb+' BB · '+recent.so+' SO</p></aside></header>'
  return '<article class="sheet">'+header+section('01','PRESTATIENIVEAU & ONTWIKKELING',byYear.map(y=>y.label+' '+weight('sb'+y.label,latest).toFixed(2)).join(' / '))+t(['Statistiek',...columns.map(c=>c.label)],rateTable,'performance')+'<p class="muted small">* PA ongewogen; percentages en gemiddelden gewogen per seizoen. '+(latestStats.pa?'Laatste seizoen: '+latestStats.pa+' PA.':'')+'</p>'+section('02','PITCHING & CONTACT','Laatste '+pitches.length+' pitches / '+bip.length+' ballen in spel')+'<div class="two maps"><div class="mapbox">'+pitchMaps(pitches,latest)+'<div class="maplegend"><span>Gunstig</span><span>Gemengd</span><span>Risico</span><span>Weinig data</span></div></div><div class="mapbox spraybox">'+spray(bip,latest)+'</div></div><div class="two mid"><div>'+section('03','SLAGGEDRAG','Laatste '+recentStats.pa+' PA')+t(['Statistiek','Waarde'],countRows,'compact')+'</div><div>'+section('04','SITUATIONAL HITTING','Laatste '+last150.length+' PA')+t(['Situatie','PA','AVG','OBP'],situRows.map(x=>[x.label==='Runner in scoring position'?'RISP':x.label,x.pa,avg(x.avg),avg(x.obp)]),'compact')+'</div></div>'+section('05','BASERUNNING','Alle geselecteerde seizoenen')+'<div class="kpis">'+[['Pogingen',totalAttempts],['SB',official.sb],['CS',official.cs],['Succes',pct(official.sb,totalAttempts)],['Stealfrequentie','—']].map(([l,v])=>'<div><small>'+l+'</small><strong>'+v+'</strong></div>').join('')+'</div><div class="stealhead"><b>STEALTIMING / COUNT VOOR DE PITCH</b><small>'+recentAttempts.length+' geregistreerd · '+timed.length+' met pitchnummer</small></div>'+t(['Pitchnummer / count','Pogingen','SB / CS','Aandeel pogingen'],stealRows,'compact')+'<p class="muted small">Doelhonk: '+baseCounts.map(([k,v])=>({ '2nd':'2B','3rd':'3B',home:'Home'}[k])+': '+v).join(' · ')+' · '+outcomeCounts.map(([k,v])=>k+': '+v).join(' · ')+'</p><p class="muted small">Stealfrequentie niet beschikbaar: geldige stealmogelijkheden zijn nog niet gevalideerd.</p><div class="gameplan">'+section('06','GAMEPLAN VOOR DE WEDSTRIJD','')+plan.slice(0,4).map(([l,v])=>'<div><b>'+esc(l)+'</b><span>'+esc(v)+'</span></div>').join('')+'</div></article>'
}
const css='@page{size:A4 portrait;margin:8mm}*{box-sizing:border-box}body{margin:0;background:#e8e6e2;font:9pt Arial,Helvetica,sans-serif;color:#171717;-webkit-print-color-adjust:exact;print-color-adjust:exact} .toolbar{position:sticky;top:0;padding:12px;background:#1a1a1a;color:white;display:flex;align-items:center;justify-content:center;gap:12px;z-index:5}.toolbar button{background:#ff7620;color:#151515;font-weight:bold;border:0;border-radius:6px;padding:10px 20px;cursor:pointer}.sheet{width:194mm;min-height:278mm;background:#fff;margin:12px auto;padding:0;break-inside:avoid;break-after:page}.sheet:last-child{break-after:auto}header{background:#181818;color:white;border-radius:3mm;padding:3mm 4mm;display:grid;grid-template-columns:1.35fr 1fr;gap:4mm;align-items:center}header>div{border-left:1.1mm solid #ff7824;padding-left:3mm;min-width:0}.eyebrow{font-size:8pt;letter-spacing:1pt;color:#ff822e;font-weight:bold}h1{font-size:19pt;line-height:1.04;text-transform:uppercase;margin:1mm 0;overflow-wrap:anywhere}p{margin:0;line-height:1.3}header p{font-size:8pt;color:#e0e0e0}aside{background:#262626;border:1px solid #474747;border-radius:3mm;padding:2mm 3mm}aside small{color:#c8c8c8;font-weight:bold;font-size:7.7pt}aside h2{font-size:12pt;margin:.7mm 0}aside b{font-size:8pt;color:#ff9b59}aside p{margin-top:1mm}.section-title{display:flex;justify-content:space-between;align-items:baseline;gap:2mm;margin:2.4mm 0 1mm;white-space:nowrap}.section-title b{font-size:11pt;font-weight:800;letter-spacing:-.3pt}.section-title em{color:#d95a12;font-style:normal}.section-title small{font-size:7pt;color:#716b65;white-space:normal;text-align:right}table{width:100%;border-collapse:collapse;font-size:8pt;line-height:1.15;table-layout:auto}th{background:#eae7e2;text-align:right;text-transform:uppercase;color:#68635e;font-size:6.8pt;padding:1.1mm .9mm}td{padding:.75mm .9mm;border-bottom:.2mm solid #e1ddd8;text-align:right}th:first-child,td:first-child{text-align:left}tbody tr:nth-child(even){background:#f8f6f3}td:first-child{font-weight:600}.performance td:nth-last-child(2){color:#df5e0e;font-weight:700}.small{font-size:7pt}.muted{color:#716b65;margin-top:1mm}.two{display:grid;grid-template-columns:1.07fr 1fr;gap:2mm}.maps{align-items:stretch}.mapbox{border:.25mm solid #e0ddd7;border-radius:2.6mm;overflow:hidden;padding:2mm;min-width:0}.heatmaps{display:flex;gap:1.5mm;justify-content:space-around}.heatmap{min-width:0;width:33.33%;text-align:center}.heatmap b{font-size:8.2pt;display:block;white-space:nowrap}.heatmap svg{width:100%;height:auto;max-height:34mm;display:block;margin-top:1mm}.mapvalue{font-size:9.5px;font-weight:bold;text-anchor:middle;fill:#181818}.mapratio{font-size:7px;fill:#625b55;text-anchor:middle}.ratio-label{display:block;color:#716b65;font-size:6.5pt;line-height:1.15;white-space:nowrap;margin-top:.5mm}.maplegend{display:flex;flex-wrap:wrap;gap:1mm 2mm;margin-top:2mm;font-size:6.8pt;color:#716b65}.maplegend span:before{content:"";display:inline-block;width:2mm;height:2mm;border-radius:.5mm;margin-right:.7mm;background:#cae9cf}.maplegend span:nth-child(2):before{background:#ffe6c1}.maplegend span:nth-child(3):before{background:#f5c2bc}.maplegend span:nth-child(4):before{background:#f0eeeb}.spraybox{padding:0}.spray{padding:2mm;background:#101815;color:#fff}.spraytitle{font-weight:800;font-size:9pt;display:flex;align-items:center;justify-content:space-between;gap:1mm;border-left:1mm solid #ff7620;padding-left:1mm}.spraytitle small{font-size:6.5pt;font-weight:400}.fieldrow{display:flex;align-items:center;gap:2mm}.fieldrow svg{width:64%;height:auto;max-height:38mm}.legend{flex:1;display:grid;gap:1mm;font-size:6.4pt}.legend span{display:flex;gap:1mm;align-items:center}.legend i{width:2mm;height:2mm;display:inline-block;border:.15mm solid #fff;border-radius:50%;flex:none}.dir{text-align:center;font-size:7pt;font-weight:bold}.contact{padding:1.5mm 2mm}.contact>b{font-size:7.3pt}.contactstats{display:flex;gap:1mm;border-top:1mm solid #ff7620;margin-top:1mm;padding-top:1mm}.contactstats>div{flex:1;text-align:center;min-width:0}.contactstats strong{display:block;font-size:11pt}.contactstats span{font-size:6.6pt}.mid{margin-top:.5mm}.mid .section-title b{font-size:10pt}.mid .section-title small{font-size:6.5pt}.compact td{padding:.65mm .9mm}.compact th{padding:.8mm .9mm}.kpis{display:flex;gap:1.3mm;margin:1mm 0}.kpis div{flex:1;background:#f4f2ee;border:.2mm solid #e2ded9;border-radius:1.5mm;padding:1.4mm 1.8mm}.kpis small{display:block;color:#716b65;font-size:7.2pt}.kpis strong{display:block;font-size:14pt;margin-top:.7mm}.kpis div:last-child strong{color:#de6015}.stealhead{display:flex;justify-content:space-between;align-items:center;margin:1.5mm 0 .7mm;font-size:7.5pt;color:#d95a12}.stealhead small{color:#716b65;font-size:6.8pt}.gameplan{margin-top:2mm;background:#f5f2ee;border-top:.7mm solid #ff7620;border-radius:0 0 2mm 2mm;padding:1.5mm 2mm}.gameplan .section-title{margin:0 0 1mm}.gameplan>div:not(.section-title){display:grid;grid-template-columns:29mm 1fr;gap:1mm;font-size:8pt;line-height:1.27;margin:.4mm 0}.gameplan>div>b{color:#db5b0d;font-size:7.7pt}.gameplan .section-title b{color:#171717;font-size:10.7pt}@media print{body{background:white}.toolbar{display:none!important}.sheet{width:194mm;margin:0 auto;min-height:0;zoom:var(--print-scale,.9);break-inside:avoid;page-break-inside:avoid;break-after:page;page-break-after:always}.sheet:last-child{break-after:auto;page-break-after:auto}}'
function writeDocument(win,title,cards){
  win.document.open()
  win.document.write('<!doctype html><html lang="nl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>'+esc(title)+'</title><style>'+css+'</style></head><body><div class="toolbar"><span>'+cards.length+' scoutingkaarten · A4</span><button onclick="window.print()">Afdrukken / opslaan als PDF</button><button onclick="window.close()">Sluiten</button></div>'+cards.join('')+'</body></html>')
  win.document.close()
  // Fit each scouting card independently, leaving extra room for browser print margins.
  const fitCards=()=>{
    const targetHeight=268*96/25.4
    for(const sheet of win.document.querySelectorAll('.sheet')){
      const height=sheet.getBoundingClientRect().height
      if(height>0)sheet.style.setProperty('--print-scale',Math.min(1,targetHeight/height).toFixed(4))
    }
  }
  fitCards()
  win.document.fonts?.ready.then(()=>{if(!win.closed)fitCards()})
  win.document.querySelector('.toolbar button').onclick=()=>{fitCards();win.print()}
}

export default function ScoutingExport({seasons,allStates,api,busy}){
  const [phase,setPhase]=useState('Reguliere Competitie'),[query,setQuery]=useState(''),[selected,setSelected]=useState([]),[working,setWorking]=useState(false),[status,setStatus]=useState(''),[error,setError]=useState('')
  const games=useMemo(()=>seasons.flatMap(y=>(allStates[y]?.imported||[]).map(g=>({...g,competition:y}))),[seasons,allStates])
  const {playerMap,aliasMap}=useMemo(()=>buildPlayerIndex(games),[games])
  const phases=[...new Set(games.map(g=>g.phase).filter(Boolean))].sort()
  const activePhase=phases.includes(phase)?phase:''
  const roster=useMemo(()=>rosterAll(games,aliasMap,playerMap),[games,aliasMap,playerMap])
  const needle=normalizePlayerName(query)
  const shown=roster.filter(x=>normalizePlayerName(x.profile.name).includes(needle)||normalizePlayerName(x.team).includes(needle)||[...x.profile.names].some(name=>normalizePlayerName(name).includes(needle)))
  const grouped=new Map()
  for(const x of shown){if(!grouped.has(x.team))grouped.set(x.team,[]);grouped.get(x.team).push(x)}
  const picked=roster.filter(x=>selected.includes(x.id))
  function toggle(id){setSelected(old=>old.includes(id)?old.filter(x=>x!==id):[...old,id])}
  function selectGroup(members){
    const ids=members.map(x=>x.id)
    setSelected(old=>ids.every(id=>old.includes(id))?old.filter(id=>!ids.includes(id)):[...new Set([...old,...ids])])
  }
  async function exportCards(){
    if(!picked.length||working)return
    const win=window.open('','_blank')
    if(!win){setError('Sta pop-ups toe om de scoutingkaarten te openen.');return}
    win.document.write('<!doctype html><title>Scoutingkaarten laden</title><p style="font:16px Arial;padding:24px">Scoutingkaarten worden samengesteld…</p>');win.document.close()
    setWorking(true);setError('');setStatus('Gegevens verzamelen…')
    try{
      const cards=[]
      for(let i=0;i<picked.length;i++){
        const item=picked[i]
        if(win.closed)throw Error('Exportvenster gesloten.')
        setStatus((i+1)+' / '+picked.length+' · '+item.profile.name)
        const aliases=[...item.profile.aliases].filter(([y])=>games.some(g=>g.competition===y&&(!activePhase||g.phase===activePhase)&&(g.players||[]).some(p=>String(p.id)===String(item.profile.aliases.get(y)))))
        const data=await Promise.all(aliases.map(async([season,id])=>({season,id,value:await api(null,null,season,id)})))
        if(data.some(d=>!Array.isArray(d.value?.plays)))throw Error('Onvolledige wedstrijddata voor '+item.profile.name)
        cards.push(renderCard(item,games,data,activePhase))
      }
      if(win.closed)throw Error('Exportvenster gesloten.')
      writeDocument(win,'Scoutingkaarten – '+cards.length+' speelsters',cards)
      setStatus(cards.length+' scoutingkaarten gereed. Kies in het nieuwe venster Afdrukken / opslaan als PDF.')
    }catch(e){if(!win.closed)win.close();setError(e.message||'Export mislukt.');setStatus('')}
    finally{setWorking(false)}
  }
  return <div className="bs-panel" style={{marginBottom:16}}>
    <div className="bs-section-header"><div><p className="eyebrow orange">Opponent scouting</p><h2>Scoutingkaarten exporteren</h2><p>Selecteer speelsters uit alle teams voor één document met één A4 per speelster.</p></div><span className="type-chip">{picked.length} geselecteerd</span></div>
    <div className="bs-fields">
      <label>Zoek speelster of team<input className="bs-input" type="search" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Zoek op naam of team" disabled={working}/></label>
      <label>Wedstrijdfase voor statistieken<select className="bs-select" value={activePhase} disabled={working||busy} onChange={e=>setPhase(e.target.value)}><option value="">Alle fases</option>{phases.map(v=><option key={v}>{v}</option>)}</select></label>
    </div>
    <div className="bs-actions" style={{alignItems:'center',flexWrap:'wrap',gap:8}}>
      <button type="button" className="secondary bs-button" disabled={working||!shown.length} onClick={()=>setSelected(old=>[...new Set([...old,...shown.map(x=>x.id)])])}>Selecteer zichtbare speelsters</button>
      <button type="button" className="secondary bs-button" disabled={working||!picked.length} onClick={()=>setSelected([])}>Wis selectie</button>
      <button type="button" className="primary bs-button" disabled={busy||working||!picked.length} onClick={exportCards}>{working?'Kaarten samenstellen…':'Export PDF ('+picked.length+')'}</button>
    </div>
    <p className="subtle-loading">Gegroepeerd op laatst bekende team uit de geïmporteerde wedstrijden. De selectie blijft behouden tijdens het zoeken; statistieken gebruiken alle beschikbare seizoenen en clubs binnen de gekozen fase.</p>
    {picked.length>0&&<div style={{display:'flex',flexWrap:'wrap',gap:6,margin:'8px 0'}} aria-label="Geselecteerde speelsters">{picked.map(x=><button type="button" className="secondary bs-button" key={x.id} disabled={working} onClick={()=>toggle(x.id)} aria-label={'Verwijder '+x.profile.name+' uit selectie'} style={{fontSize:12,padding:'4px 8px',minHeight:0}}>{x.profile.name} ×</button>)}</div>}
    {!shown.length?<div className="bs-empty"><p>{roster.length?'Geen speelsters gevonden.':'Nog geen geïmporteerde speelsters.'}</p></div>:<div className="bs-table-wrap" style={{maxHeight:480,overflow:'auto'}}><table className="bs-table"><thead><tr><th scope="col">Selectie</th><th scope="col">Speelster</th><th scope="col">Laatst gezien</th><th scope="col">PA totaal</th><th scope="col">Positie</th></tr></thead>
    {[...grouped].map(([team,members])=><tbody key={team}><tr style={{background:'var(--og-soft, #f1eeea)'}}><th colSpan={5} scope="rowgroup" style={{textAlign:'left'}}><div style={{display:'flex',alignItems:'center',justifyContent:'space-between',gap:10}}><strong>{team} · {members.filter(x=>selected.includes(x.id)).length}/{members.length}</strong><button className="secondary bs-button" type="button" disabled={working} onClick={()=>selectGroup(members)} style={{fontSize:12,padding:'4px 8px',minHeight:0}}>{members.every(x=>selected.includes(x.id))?'Deselecteer zichtbare teamleden':'Selecteer zichtbare teamleden'}</button></div></th></tr>
      {members.map(x=><tr key={x.id} onClick={()=>{if(!working)toggle(x.id)}} style={{cursor:working?'default':'pointer',background:selected.includes(x.id)?'#fff0e5':undefined}}><td><input type="checkbox" aria-label={'Selecteer '+x.profile.name+' ('+team+')'} checked={selected.includes(x.id)} disabled={working} onClick={e=>e.stopPropagation()} onChange={()=>toggle(x.id)}/></td><td>{x.profile.name}{x.profile.ambiguous?' · ID '+x.profile.aliases.get(x.profile.latestSeason):''}</td><td>{x.teamSeason?x.teamSeason.slice(2):'—'}</td><td>{x.pa}</td><td>{[...x.positions].join(' / ')||'—'}</td></tr>)}</tbody>)}
    </table></div>}
    {status&&<p role="status" className="subtle-loading">{status}</p>}{error&&<p role="alert" className="notice error">{error}</p>}
  </div>
}
