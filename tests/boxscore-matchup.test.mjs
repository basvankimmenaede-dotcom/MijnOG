import test from 'node:test'
import assert from 'node:assert/strict'
import { classifyContact, prePitchCount, selectMatchup, contactColors } from '../lib/boxscore-scouting.mjs'

test('official hits, outs, fielders choice and errors are distinct',()=>{
  const examples=[
    [{h:1},'Single'],[{h:1,double:1},'Double'],[{h:1,triple:1},'Triple'],[{h:1,homerun:1},'Homerun'],
    [{groundout:1},'Out'],[{sf:1},'Out'],
    [{narrative:'A reaches on fielders choice. B out at 2nd.'},"Fielder's choice"],
    [{narrative:"A reaches on a fielder's choice sacrifice hit.",sac:1},"Fielder's choice"],
    [{narrative:'A reaches on fielding error.'},'Error'],
    [{narrative:'A singles. B reaches on error.',h:1},'Single'],
    [{narrative:'A hits into a double play.'},'Out'],
    [{},'Onbekend']
  ]
  for(const [play,result] of examples){
    assert.equal(classifyContact(play),result)
    assert.ok(contactColors[result])
  }
})
test('pre-pitch count preserves zero and full counts, rejects missing/invalid counts',()=>{
  assert.equal(prePitchCount({pitch_pitches:1,balls:0,strikes:0}),'0-0')
  assert.equal(prePitchCount({pitch_pitches:'1',balls:'3',strikes:'2'}),'3-2')
  for(const p of [{},{pitch_pitches:0,balls:0,strikes:0},{pitch_pitches:1,balls:null,strikes:0},{pitch_pitches:1,balls:3,strikes:3}])assert.equal(prePitchCount(p),null)
})
test('same batter matchup selection applies to all pitches and contact events',()=>{
  const base={batterid:1,pitcherid:2,pitcher_team:'A',pitcher_throws:'L',pitch_pitches:1,balls:2,strikes:1}
  const events=[{...base,id:1},{...base,id:2,hittype:3,h:1},{...base,id:3,pitcherid:3},{...base,id:4,balls:1},{...base,id:5,pitcher_throws:'R'},{...base,id:6,pitcher_team:'B'}]
  const result=selectMatchup(events,{player:'1',role:'batter',against:'2',opponent:'A',hand:'L',count:'2-1'})
  assert.deepEqual(result.map(p=>p.id),[1,2])
  assert.deepEqual(result.filter(p=>p.hittype>0).map(p=>p.id),[2])
})
test('pitcher perspective filters against opposing batters, not own hitting events',()=>{
  const events=[{id:1,batterid:3,pitcherid:1,batter_team:'B',batter_bats:'L',hittype:2},{id:2,batterid:1,pitcherid:3,batter_team:'A',batter_bats:'R',hittype:1}]
  assert.deepEqual(selectMatchup(events,{player:'1',role:'pitcher',against:'3',opponent:'B',hand:'L'}).map(p=>p.id),[1])
})
