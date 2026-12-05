import test from 'node:test'
import assert from 'node:assert/strict'
import {pitchDensity,heatPixels} from '../lib/boxscore-pitch-density.mjs'

const bounds={left:0,top:0,width:100,height:100}
const options={sigma:8,step:2}
const at=(grid,x,y)=>grid.values[y*grid.cols+x]

test('Gaussian density adds coincident records and falls off smoothly',()=>{
  const one=pitchDensity([[51,51]],bounds,options)
  const two=pitchDensity([[51,51],[51,51]],bounds,options)
  assert.equal(one.count,1)
  assert.equal(one.peak,1)
  assert.equal(two.peak,2)
  assert.equal(two.count,2)
  assert.equal(at(one,20,25),at(one,30,25))
  assert.ok(at(one,25,25)>at(one,29,25))
})
test('concentrated points are hotter than isolated points',()=>{
  const d=pitchDensity([[21,21],[21,21],[21,21],[81,81]],bounds,options)
  assert.ok(at(d,10,10)>at(d,40,40)*2.9)
  const pixels=heatPixels(d)
  const peak=4*(10*d.cols+10)
  assert.deepEqual([...pixels.slice(peak,peak+4)],[239,45,54,240])
})
test('invalid or out-of-bounds coordinates do not create density',()=>{
  const d=pitchDensity([[NaN,5],[200,5]],bounds,options)
  assert.equal(d.count,0)
  assert.equal(d.peak,0)
  assert.ok(heatPixels(d).every(v=>v===0))
})
