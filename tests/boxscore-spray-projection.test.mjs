import test from 'node:test'
import assert from 'node:assert/strict'
import { calibrateSprayPoint, beyondReferenceFence, inSprayViewport } from '../lib/boxscore-spray-projection.mjs'

// Observed marker centres in the 1280x996 reference screenshot, rounded to pixels.
// Multiple events may share a marker. These are calibration checks, not independent
// measurements of real batted-ball distances.
const samples=[
  [310,33,1012,71], [269,-1,611,47], [226,-5,579,166],
  [244,-24,394,174], [188,-46,311,429], [113,-15,555,489],
  [235,43,995,313], [179,-17,502,317], [221,43,971,343],
  [75,-29,541,608], [74,31,714,613], [36,36,672,710],
  [192,17,753,282], [235,25,852,201], [179,24,790,339]
]
test('reference projection matches observed screenshot marker centres within 5 px',()=>{
  for(const [d,a,x,y] of samples){
    const p=calibrateSprayPoint({hitdistance:d,hitpull:a})
    assert.ok(Math.hypot(p.x-x,p.y-y)<5,'mismatch for '+d+' / '+a)
  }
})
test('result and handedness do not alter source coordinates',()=>{
  const base={hitdistance:269,hitpull:-1}
  assert.deepEqual(calibrateSprayPoint({...base,h:1,double:1,batter_bats:'L'}),calibrateSprayPoint({...base,h:1,homerun:1,batter_bats:'R'}))
})
test('no result-based clamping; reference HR remains beyond fence',()=>{
  const p=calibrateSprayPoint({hitdistance:310,hitpull:33,homerun:1})
  assert.equal(p.distance,310)
  assert.ok(beyondReferenceFence(p))
  assert.ok(inSprayViewport(p))
})
test('unknown or invalid source values do not create points',()=>{
  for(const p of [{},{hitdistance:0,hitpull:0},{hitdistance:-3,hitpull:0},{hitdistance:12,hitpull:null},{hitdistance:12,hitpull:91}])assert.equal(calibrateSprayPoint(p),null)
})
