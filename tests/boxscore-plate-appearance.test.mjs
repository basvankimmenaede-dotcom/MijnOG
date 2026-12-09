import test from 'node:test'
import assert from 'node:assert/strict'
import {plateAppearancePitches,eventKey} from '../lib/boxscore-plate-appearance.mjs'
const rows=[
  {
    "id": 1,
    "inning": 1,
    "home": 0,
    "batterid": 4,
    "playorder": 1,
    "pitch_pitches": 1,
    "pa": 1,
    "balls": 0,
    "strikes": 0
  },
  {
    "id": 2,
    "inning": 1,
    "home": 0,
    "batterid": 5,
    "playorder": 2,
    "pitch_pitches": 1,
    "pa": 0,
    "balls": 0,
    "strikes": 0,
    "pitcherid": 10
  },
  {
    "id": 3,
    "inning": 1,
    "home": 0,
    "batterid": 5,
    "playorder": 3,
    "pitch_pitches": 0,
    "pa": 0,
    "balls": 1,
    "strikes": 0
  },
  {
    "id": 4,
    "inning": 1,
    "home": 0,
    "batterid": 5,
    "playorder": 4,
    "pitch_pitches": 1,
    "pa": 0,
    "balls": 1,
    "strikes": 0,
    "pitcherid": 11
  },
  {
    "id": 5,
    "inning": 1,
    "home": 0,
    "batterid": 5,
    "playorder": 5,
    "pitch_pitches": 1,
    "pa": 1,
    "balls": 1,
    "strikes": 1,
    "pitcherid": 11
  },
  {
    "id": 6,
    "inning": 1,
    "home": 0,
    "batterid": 5,
    "playorder": 6,
    "pitch_pitches": 1,
    "pa": 1,
    "balls": 0,
    "strikes": 0
  },
  {
    "id": 7,
    "inning": 1,
    "home": 1,
    "batterid": 5,
    "playorder": 7,
    "pitch_pitches": 1,
    "pa": 1,
    "balls": 0,
    "strikes": 0
  }
]
test('sort pitches and retain earlier pitcher plus nonpitch gaps',()=>{const r=plateAppearancePitches([...rows].reverse(),{...rows[4],season:'sb2026',game_id:42});assert.equal(r.complete,true);assert.deepEqual(r.pitches.map(p=>p.id),[2,4,5]);assert.deepEqual(r.pitches.map(p=>p.pitchLabel),['1','2','3']);assert.equal(eventKey(r.pitches[0]),'sb2026-42-2')})
test('do not cross completed plate appearances or innings',()=>{assert.equal(plateAppearancePitches(rows,rows[5]).pitches.length,1);assert.equal(plateAppearancePitches(rows,rows[6]).pitches.length,1)})
test('nonterminal contact still returns full appearance',()=>{assert.deepEqual(plateAppearancePitches(rows,rows[3]).pitches.map(p=>p.id),[2,4,5])})
test('missing opening pitches marked incomplete',()=>{assert.equal(plateAppearancePitches(rows.filter(p=>p.id!==2),rows[4]).complete,false)})
test('aggregate pitch registration gets range, not invented points',()=>{const r=plateAppearancePitches([{...rows[1],pitch_pitches:2},...rows.slice(2)],rows[4]);assert.deepEqual(r.pitches.map(p=>p.pitchLabel),['1–2','3','4']);assert.equal(r.aggregated,true)})
