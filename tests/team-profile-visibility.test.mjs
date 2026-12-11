import test from 'node:test'
import assert from 'node:assert/strict'
import {canOpenTeamPlayerProfile} from '../lib/people.js'
test('ordinary players and staff cannot open the detailed team player profile, including their own',()=>{
 assert.equal(canOpenTeamPlayerProfile({id:'player',role:'member'},{member_role:'player'}),false)
 assert.equal(canOpenTeamPlayerProfile({id:'staff',role:'member'},{member_role:'staff'}),false)
})
test('admins and coaches of the selected team keep access; no access outside the coached team',()=>{
 assert.equal(canOpenTeamPlayerProfile({id:'admin',role:'admin'},undefined),true)
 assert.equal(canOpenTeamPlayerProfile({id:'coach',role:'member'},{member_role:'coach'}),true)
 assert.equal(canOpenTeamPlayerProfile({id:'coach',role:'member'},undefined),false)
 assert.equal(canOpenTeamPlayerProfile({id:'coach',role:'member'},{member_role:'player'}),false)
 assert.equal(canOpenTeamPlayerProfile(null,{member_role:'coach'}),false)
})
