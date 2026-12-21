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

import {attendanceParticipantIds} from '../lib/attendance-roster.mjs'
test('general attendance includes team manager and coach without including another team',()=>{
 const rows=[{team_id:10,profile_id:'player',member_role:'player'},{team_id:10,profile_id:'renata',member_role:'staff'},{team_id:10,profile_id:'coach',member_role:'coach'},{team_id:5,profile_id:'other',member_role:'staff'}]
 assert.deepEqual(attendanceParticipantIds({type:'training',audienceMode:'all'},rows,10),['player','renata','coach'])
})
test('selected training only includes staff who responded, invited guests and assigned specialists',()=>{
 const rows=[{team_id:10,profile_id:'player',member_role:'player'},{team_id:10,profile_id:'renata',member_role:'staff'},{team_id:10,profile_id:'coach',member_role:'coach'},{team_id:10,profile_id:'specialist',member_role:'staff',specialist_only:true,specialist_event_ids:[1035]},{team_id:10,profile_id:'other-specialist',member_role:'staff',specialist_only:true,specialist_event_ids:[999]}]
 assert.deepEqual(attendanceParticipantIds({id:1035,type:'training',start:'2027-01-06T18:30:00Z',audienceMode:'selected',guestProfileIds:['guest']},rows,10,['renata']),['guest','renata','specialist'])
})
