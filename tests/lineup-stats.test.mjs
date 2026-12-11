import test from 'node:test'
import assert from 'node:assert/strict'
import {lineupRates,lineupBatters,lineupSummary,matchBoxscoreProfiles,boxscoreLineupRows,lineupMatchup} from '../lib/lineup-stats.mjs'
test('line-up weighted rates exclude FLEX and include DP',()=>{
  const lineup={field_positions:{P:'p',C:'c'},special_roles:{DP:'d',FLEX:'p'},batting_order:['p','d','c']}
  assert.deepEqual(lineupBatters(lineup),['d','c'])
  const r=lineupSummary(lineup,[{profile_id:'p',ab:2,h:2},{profile_id:'c',ab:2,h:1,pa:2,tb:1},{profile_id:'d',ab:8,h:2,pa:8,tb:4}])
  assert.equal(r.avg,.3);assert.equal(r.slg,.5);assert.equal(r.coverage,2)
})
test('partial history is not reported as full stats',()=>{const r=lineupRates([{ab:4,h:1,bb:1,partial_batting:true}]);assert.equal(r.obp,.4);assert.equal(r.slg,null);assert.equal(r.kRate,null);assert.equal(r.sb,null)})
test('Boxscore names are only linked when unique',()=>{
 const profiles=[{id:'a',first_name:'A',last_name:'Test'},{id:'b',first_name:'B',last_name:'Test'}]
 const games=[{players:[{id:1,name:'A Test',stats:{ab:2,h:1,double:1}},{id:2,name:'B Test'},{id:3,name:'B Test'}]}]
 const ids=matchBoxscoreProfiles(games,profiles,'sb2026')
 assert.equal(ids.get('a'),1);assert.equal(ids.has('b'),false);assert.equal(boxscoreLineupRows(games,ids)[0].tb,2)
})
test('pitcher matchup uses only completed plate appearances',()=>{
 const r=lineupMatchup([{batterid:1,pitcherid:2,pa:0,ab:0},{batterid:1,pitcherid:2,pa:1,ab:1,h:1},{batterid:1,pitcherid:3,pa:1,ab:1}],1,2)
 assert.equal(r.avg,1);assert.equal(r.pa,1)
})
