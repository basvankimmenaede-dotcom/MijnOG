import test from 'node:test'
import assert from 'node:assert/strict'
import {activeSeason,teamSeason,selectedTeamSeason,competitionsForSeason,statYear,eventYear,attendanceGameYear,playerSeasonOptions,seasonTeamOptions} from '../lib/seasons.mjs'
const team={id:10,name:'Dames 1',is_active:true,member_role:'player',seasons:{name:'2027',is_active:true}}
const old={id:5,name:'Dames Softbal 1',is_active:true,member_role:'player',seasons:{name:'Seizoen 2026',is_active:false}}
const comps=[{id:1,season_year:2026,team_id:null,is_active:true},{id:3,season_year:2027,team_id:null,is_active:true},{id:4,season_year:2027,team_id:10,is_active:true},{id:5,season_year:2027,team_id:10,is_active:true},{id:6,season_year:2027,team_id:99,is_active:true}]
test('active team season is the default even when the previous season has data',()=>{
 assert.equal(teamSeason(old),2026)
 assert.equal(activeSeason([old,team]),2027)
 assert.deepEqual(selectedTeamSeason(['10'],[team,old]),{year:2027,conflict:false})
 assert.deepEqual(selectedTeamSeason(['10','5'],[team,old]),{year:null,conflict:true})
})
test('new player without statistics starts in 2027',()=>{
 assert.deepEqual(playerSeasonOptions({teams:[team],personId:'mathilde'}),{current:2027,years:[2027]})
 assert.deepEqual(playerSeasonOptions({teams:[old,team],games:[{profile_id:'mathilde',team_id:5,game_date:'2026-07-01'}],personId:'mathilde'}),{current:2027,years:[2027,2026]})
})
test('2027 team sees its own competitions and the clubwide 2027 competition',()=>{
 assert.deepEqual(competitionsForSeason(comps,['10'],2027).map(c=>c.id),[3,4,5])
 assert.deepEqual(competitionsForSeason(comps,['5'],2026).map(c=>c.id),[1])
})
test('cross-calendar-year activities and stats follow their assigned season',()=>{
 const game={id:15,source:'supabase',competitionId:4,teamIds:[10],start:'2026-12-10T12:00:00Z'}
 assert.equal(eventYear(game,comps,[team]),2027)
 assert.equal(statYear({game_date:'2026-12-10',competition_id:4},comps,[team]),2027)
 assert.equal(attendanceGameYear({event_start:game.start},game,comps,[team]),2027)
 assert.equal(eventYear({source:'foys',start:'2026-06-01',teamIds:[10]},[],[team]),2026)
})
test('team filter includes a team without any matches',()=>{
 assert.deepEqual(seasonTeamOptions([], [team,old],2027).map(t=>t.id),['10'])
})
