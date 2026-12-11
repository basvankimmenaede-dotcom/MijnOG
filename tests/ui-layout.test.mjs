import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {homeActivityPlan,stableSnapshot,validPreference,numericColumn} from '../lib/ui-layout.mjs'
test('home selects the next active event, does not duplicate it, and retains cancelled events',()=>{
  const past={id:1,start:'2026-01-01'},cancelled={id:2,start:'2027-01-01',status:'cancelled'},game={id:3,start:'2027-01-02'},training={id:4,start:'2027-01-03'}
  const result=homeActivityPlan([training,game,cancelled,past],Date.parse('2026-12-11'))
  assert.equal(result.next,game)
  assert.deepEqual(result.upcoming.map(e=>e.id),[2,4])
  assert.equal(homeActivityPlan([cancelled],Date.parse('2026-12-11')).next,cancelled)
})
test('snapshot ignores object key order, but respects batting order and changed fields',()=>{
  assert.equal(stableSnapshot({x:1,y:{b:2,a:3}}),stableSnapshot({y:{a:3,b:2},x:1}))
  assert.notEqual(stableSnapshot({order:['a','b']}),stableSnapshot({order:['b','a']}))
  assert.notEqual(stableSnapshot({status:'present'}),stableSnapshot({status:'absent'}))
})
test('stored screen choices must be available to the current account',()=>{
  assert.equal(validPreference('10',['all',10,11],'all'),'10')
  assert.equal(validPreference('999',['all',10,11],'all'),'all')
})
test('numeric alignment distinguishes names, unavailable values and numbers',()=>{
  const rows=[{name:'A',avg:.312},{name:'B',avg:null}]
  assert.equal(numericColumn(rows,'avg'),true)
  assert.equal(numericColumn(rows,'name'),false)
  assert.equal(numericColumn(rows,'missing'),false)
})
test('global design tokens are loaded before shared layout and no longer duplicated in legacy',()=>{
  const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8')
  const root=read('app/globals.css')
  assert.ok(root.indexOf('tokens.css')<root.indexOf('legacy.css'))
  assert.ok(root.indexOf('legacy.css')<root.indexOf('layout.css'))
  assert.doesNotMatch(read('app/styles/legacy.css'),/:root\s*\{/)
  const layout=read('app/styles/layout.css')
  assert.match(layout,/@media\(min-width:1024px\)/)
  assert.match(layout,/minmax\(0,1fr\)/)
  assert.doesNotMatch(read('app/layout.js'),/userScalable:\s*false/)
})
test('draft editor does not assume a linked game',()=>{
  const source=readFileSync(new URL('../components/lineup.js',import.meta.url),'utf8')
  assert.match(source,/event\?\.guestProfileIds/)
  assert.match(source,/isDraft\?draftName\|\|'Concept':event\.title/)
})
