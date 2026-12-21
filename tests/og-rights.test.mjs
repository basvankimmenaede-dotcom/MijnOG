import test from 'node:test'
import assert from 'node:assert/strict'
import {effectiveRights,hasTeamRight,specialistAssigned,hasEventRight,canManageEvent} from '../lib/og-rights.mjs'
import {appNavigation,appTab} from '../lib/ui-layout.mjs'
test('team manager operational defaults',()=>{const m={member_role:'staff',team_function:'team_manager'};assert.equal(hasTeamRight(m,'attendance'),true);assert.equal(hasTeamRight(m,'stats'),false)})
test('explicit empty delegation revokes default staff rights',()=>assert.deepEqual(effectiveRights({member_role:'staff',team_function:'team_manager',og_permissions:[]}),[]))
test('permissions never inherited from unrelated role',()=>assert.equal(hasTeamRight({member_role:'player'},'game'),false))
test('assignment weekday in Amsterdam',()=>assert.equal(specialistAssigned({specialist_weekdays:[1]}, {type:'training',id:1,start:'2027-01-03T23:30:00Z'}),true))
test('assignment date bounds and incidental assignment',()=>{const e={id:1,type:'training',start:'2027-01-04T20:00:00Z'};assert.equal(specialistAssigned({specialist_weekdays:[1],specialist_from:'2027-02-01'},e),false);assert.equal(specialistAssigned({specialist_event_ids:[1]},e),true)})
test('management nav only for delegates',()=>{assert.equal(appTab('Beheer',false,false),'Home');assert.equal(appNavigation(false,true).includes('Beheer'),true);assert.equal(appNavigation(false,false).includes('Stats'),false)})

test('coach permissions can be explicitly revoked',()=>assert.deepEqual(effectiveRights({member_role:'coach',og_permissions:[]}),[]))
test('specialist does not gain global planning rights',()=>assert.equal(hasTeamRight({member_role:'coach',specialist_only:true,og_permissions:['training','attendance']},'training'),false))

test('linked events require rights in every team',()=>{const event={teamId:1,teamIds:[1,2],type:'training'};assert.equal(canManageEvent([{id:1,member_role:'coach'}],event,'training'),false);assert.equal(canManageEvent([{id:1,member_role:'coach'},{id:2,member_role:'coach'}],event,'training'),true)})
test('specialist is allowed on assigned session only',()=>{const member={member_role:'staff',specialist_only:true,og_permissions:['training','attendance'],specialist_event_ids:[7]};const event={id:7,start:'2027-01-05T18:00:00Z',type:'training'};assert.equal(hasEventRight(member,event,'training'),true);assert.equal(hasEventRight(member,{...event,id:8},'attendance'),false)})
