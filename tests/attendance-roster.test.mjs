import test from 'node:test'
import assert from 'node:assert/strict'
import {groupAttendanceRoster,rosterRevision} from '../lib/attendance-roster.mjs'
const row=(profile_id,last_name,status,absence_reason)=>({profile_id,first_name:'Test',last_name,status,absence_reason})
test('roster groups every participant exactly once, including late and injured',()=>{
 const groups=groupAttendanceRoster([row('1','Zwart','present'),row('2','Bakker','late'),row('3','Aarts','injured','private'),row('4','B','absent'),row('5','D','maybe'),row('6','E',null)])
 assert.deepEqual(groups.present.map(r=>r.profile_id),['2','1'])
 assert.equal(groups.absent.length,2)
 assert.equal(groups.absent[0].absence_reason,'private')
 assert.equal(groups.maybe.length,1)
 assert.equal(groups.none.length,1)
})
test('player preview never renders note or injury classification',()=>{
 const groups=groupAttendanceRoster([row('1','A','injured','private'),row('2','B','absent','private')],true)
 assert.ok(groups.absent.every(r=>r.status==='absent'&&r.absence_reason===null))
})
test('roster refreshes when a registration is saved, even when status stays the same',()=>{
 const a={profile_id:'1',event_id:2,status:'absent',updated_at:'2026-12-10'}
 assert.notEqual(rosterRevision([a]),rosterRevision([{...a,updated_at:'2026-12-11'}]))
})
