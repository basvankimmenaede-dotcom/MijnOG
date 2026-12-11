import test from 'node:test'
import assert from 'node:assert/strict'
import {compareTeamMembers,comparePeopleByLastName} from '../lib/people.js'
const row=(member_role,team_function,first_name,last_name,jersey_number)=>({member_role,team_function,person:{first_name,last_name,jersey_number}})
test('head coach, assistant coaches, other coaches, staff and players',()=>{
  const roster=[row('player',null,'Anna','Bakker',99),row('staff','team_manager','A','Aarts'),row('coach','pitching_trainer','A','Bos'),row('coach','assistant_coach','A','Adams'),row('coach','head_coach','Z','Zwart')]
  assert.deepEqual([...roster].sort(compareTeamMembers).map(r=>r.person.last_name),['Zwart','Adams','Bos','Aarts','Bakker'])
})
test('players ordered by surname then first name, not jersey number',()=>{
  const roster=[row('player',null,'Anna','Zwart',1),row('player',null,'Zoe','Bakker',99),row('player',null,'Babs','Bakker',12),row('player',null,'A','',2)]
  assert.deepEqual(roster.sort(compareTeamMembers).map(r=>r.person.first_name),['Babs','Zoe','Anna','A'])
})
test('surname matching uses Dutch collation and tolerates missing names',()=>{
  assert.equal(comparePeopleByLastName({last_name:' Bakker '},{last_name:'bakker'}),0)
  assert.ok(comparePeopleByLastName({last_name:'Bakker'},null)<0)
})
