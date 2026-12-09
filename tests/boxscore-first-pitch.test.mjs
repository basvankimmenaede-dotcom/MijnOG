import test from 'node:test'
import assert from 'node:assert/strict'
import {firstPitchStats} from '../lib/boxscore-match-report.mjs'
const pitch=(narrative,extra={})=>({pitch_pitches:1,balls:0,strikes:0,narrative,...extra})
test('first-pitch swing, contact and in-play rates have distinct numerators',()=>{
  const events=[pitch('Swinging Strike 1.'),pitch('Foul.'),pitch('A singles.',{h:1,ab:1,pa:1}),pitch('Called Strike 1.'),pitch('Ball 1.',{pitch_balls:1}),pitch('Hit by pitch.',{hbp:1}),pitch('',{pitch_strikes:1}),pitch(''),pitch('Swinging Strike 2.',{strikes:1}),pitch('Foul.',{pitch_pitches:2}),pitch('Foul.',{balls:null})]
  assert.deepEqual(firstPitchStats(events),{total:8,known:6,unknown:2,swings:3,contact:2,inPlay:1})
})
test('no recorded first pitches produces zero counts, not invented outcomes',()=>{
  assert.deepEqual(firstPitchStats([pitch('Foul.',{balls:1}),pitch('Foul.',{pitch_pitches:0})]),{total:0,known:0,unknown:0,swings:0,contact:0,inPlay:0})
})
