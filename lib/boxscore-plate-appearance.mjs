// Read-only play-by-play helpers; no inferred pitch locations.
export function eventKey(p){return [p.season||'',p.game_id??'',p.id].map(String).join('-')}

export function plateAppearancePitches(plays,hit){
  const hasOrder=p=>p.playorder!=null&&p.playorder!==''&&Number.isFinite(Number(p.playorder));
  const terminal=p=>Number(p.pa)>0||Number(p.ab)>0;
  const isPitch=p=>Number(p.pitch_pitches)>0;
  const sameBatter=p=>String(p.batterid)===String(hit.batterid);
  if(hit?.id==null||hit.inning==null||hit.home==null||hit.batterid==null)return null;
  const rows=plays.filter(p=>String(p.inning)===String(hit.inning)&&String(p.home)===String(hit.home)&&hasOrder(p)).sort((a,b)=>Number(a.playorder)-Number(b.playorder)||Number(a.id)-Number(b.id));
  const index=rows.findIndex(p=>String(p.id)===String(hit.id)&&sameBatter(p));
  if(index<0)return null;
  const before=[];
  for(let i=index-1;i>=0;i--){
    const p=rows[i];
    if(terminal(p))break;
    if(isPitch(p)){
      if(!sameBatter(p))break;
      before.unshift(p);
    }
  }
  const picked=rows[index],sequence=[...before,...(isPitch(picked)?[picked]:[])];
  let ended=terminal(picked);
  if(!ended){
    for(let i=index+1;i<rows.length;i++){
      const p=rows[i];
      if((isPitch(p)||terminal(p))&&!sameBatter(p))break;
      if(isPitch(p))sequence.push(p);
      if(terminal(p)){ended=true;break;}
    }
  }
  let number=0;
  const pitches=sequence.map(p=>{
    const count=Math.max(1,Math.trunc(Number(p.pitch_pitches)));
    const from=number+1;
    number+=count;
    return {...p,season:hit.season,game_id:hit.game_id,pitchNumber:from,pitchLabel:count===1?String(from):from+'–'+number};
  });
  const first=pitches[0];
  const startsAtZero=first&&first.balls!=null&&first.strikes!=null&&Number(first.balls)===0&&Number(first.strikes)===0;
  return {pitches,total:number,complete:!!startsAtZero&&ended,aggregated:pitches.some(p=>Number(p.pitch_pitches)>1)};
}
