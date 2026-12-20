import test from 'node:test'
import assert from 'node:assert/strict'
import {appNavigation,appTab,appTitle} from '../lib/ui-layout.mjs'
test('players have four buttons and hidden tabs fall back to Home',()=>{
  assert.deepEqual(appNavigation(false),['Home','Agenda','Team','Meer'])
  assert.equal(appTab('Stats',false),'Home')
  assert.equal(appTab('Coach',false),'Home')
  assert.equal(appTab('Agenda',false),'Agenda')
})
test('coaches and admins retain their existing screens',()=>{
  assert.deepEqual(appNavigation(true),['Home','Agenda','Coach','Team','Meer'])
  assert.equal(appTab('Coach',true),'Coach')
  assert.equal(appTab('Stats',true),'Stats')
})
test('title follows selected membership and falls back without a linked team',()=>{
  const teams=[{id:1,name:'Dames 1'},{id:2,name:'Dames 2'}]
  assert.equal(appTitle(teams),'Mijn OG | Dames 1')
  assert.equal(appTitle(teams,{id:'2',name:'Old name'}),'Mijn OG | Dames 2')
  assert.equal(appTitle(teams,{id:3,name:'Other'}),'Mijn OG | Dames 1')
  assert.equal(appTitle([],null),'Mijn OG')
  assert.equal(appTitle([],{id:3,name:'Softbal U21'},true),'Mijn OG | Softbal U21')
})
