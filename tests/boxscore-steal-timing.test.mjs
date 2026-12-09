import test from 'node:test'
import assert from 'node:assert/strict'
import {stealClauses,pitchOrdinals,playerStealTiming} from '../lib/boxscore-steal-timing.mjs'

const raw={gameData:{id:1,homeid:1,awayid:2},boxScore:{1:{1:[{playerid:10,firstname:'Runner',lastname:'A'}],2:[{playerid:11,firstname:'Batter',lastname:'B'}]},2:{1:[{playerid:12,firstname:'Runner',lastname:'A'}]}}}
const p={inning:1,home:1,batterid:11,pitch_pitches:1,pitch_balls:0,pitch_strikes:1,balls:0,strikes:0}
const plays=[
  {...p,id:1,playorder:1,narrative:'Called Strike 1.'},
  {...p,id:2,playorder:2,strikes:1,narrative:'Swinging Strike 2.'},
  {...p,id:3,playorder:3,strikes:2,narrative:'Foul.'},
  {...p,id:4,playorder:4,strikes:2,narrative:'Called Strike 2. A Runner to 2nd on stolen base.'},
  {...p,id:5,playorder:5,strikes:2,pitch_pitches:0,narrative:'A Runner out at 3rd CS25.'}
]
test('parse double steals, official CS on an error, and exclude ordinary pickoff attempts',()=>{
  assert.equal(stealClauses('Ball 1. A Runner to 3rd on stolen base. B Batter to 2nd on stolen base.').length,2)
  assert.equal(stealClauses('Ball 1. A Runner to 2nd on CS 2E4T.')[0].result,'CS')
  assert.equal(stealClauses('Catcher Pickoff Attempt at 1st').length,0)
})
test('ordinal includes repeated two-strike foul, and no-pitch CS has no count or pitch number',()=>{
  const results=playerStealTiming(raw,plays,10,{sb:1,cs:1})
  assert.equal(results.length,2)
  assert.equal(results[0].pitchNumber,4)
  assert.equal(results[0].count,'0-2')
  assert.equal(results[1].pitchNumber,null)
  assert.equal(results[1].count,null)
})
test('use the offensive roster, not the batter ID or ambiguous names across teams',()=>{
  assert.equal(playerStealTiming(raw,plays,12,{sb:1,cs:1}).length,0)
  assert.equal(playerStealTiming(raw,plays,11,{sb:1,cs:1}).length,0)
})
test('do not exceed official individual boxscore totals',()=>{
  assert.deepEqual(playerStealTiming(raw,plays,10,{sb:0,cs:1}).map(a=>a.result),['CS'])
})
test('missing start or inconsistent count never invents pitch ordinal',()=>{
  assert.equal(pitchOrdinals([{...p,id:1,playorder:1,balls:1}]).size,0)
  assert.equal(pitchOrdinals([plays[0],{...plays[1],strikes:2}]).has('2'),false)
})
