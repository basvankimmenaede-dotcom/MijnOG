import test from 'node:test'
import assert from 'node:assert/strict'
import { buildPlayerIndex, identityFor } from '../lib/boxscore-player-identity.mjs'
import { selectMatchup } from '../lib/boxscore-scouting.mjs'

const game=(competition,game_id,players)=>({competition,game_id,players})
const player=(id,name,team)=>({id,name,team})

test('same full name with different season IDs and clubs produces one profile',()=>{
  const games=[game('sb2025',1,[player(571436,'Annick JANSEN','A')]),game('sb2026',2,[player(735577,'Annick Jansen','B')]),game('sb2026',3,[player(735577,'Annick JANSEN','B')])]
  const {playerMap,aliasMap}=buildPlayerIndex(games)
  assert.equal(playerMap.size,1)
  const key=identityFor(aliasMap,'sb2025',571436)
  assert.equal(identityFor(aliasMap,'sb2026',735577),key)
  assert.deepEqual([...playerMap.get(key).aliases],[['sb2025',571436],['sb2026',735577]])
  assert.equal(games.flatMap(g=>g.players.filter(p=>identityFor(aliasMap,g.competition,p.id)===key)).length,3)
})

test('same-season identical names and conflicting names on one source ID are not silently merged',()=>{
  const {playerMap,aliasMap}=buildPlayerIndex([
    game('sb2025',1,[player(1,'A Jansen'),player(2,'A Jansen')]),
    game('sb2026',2,[player(3,'A Jansen'),player(4,'B Jansen')]),
    game('sb2026',3,[player(4,'C Jansen')])
  ])
  assert.equal(playerMap.size,4)
  assert.notEqual(identityFor(aliasMap,'sb2025',1),identityFor(aliasMap,'sb2025',2))
  assert.notEqual(identityFor(aliasMap,'sb2025',1),identityFor(aliasMap,'sb2026',3))
  assert.ok([...playerMap.values()].every(p=>p.ambiguous))
})

test('source IDs reused for different people in different seasons stay distinct',()=>{
  const {aliasMap}=buildPlayerIndex([game('sb2025',1,[player(1,'A Jansen')]),game('sb2026',2,[player(1,'B Jansen')])])
  assert.notEqual(identityFor(aliasMap,'sb2025',1),identityFor(aliasMap,'sb2026',1))
  assert.equal(identityFor(aliasMap,'sb2025',0),null)
})

test('cross-season pitcher filter keeps both seasons and correct original event IDs',()=>{
  const {aliasMap}=buildPlayerIndex([
    game('sb2025',1,[player(10,'Annick Jansen'),player(20,'Pitcher A')]),
    game('sb2026',2,[player(11,'Annick JANSEN'),player(21,'Pitcher A'),player(22,'Pitcher B')])
  ])
  const raw=[{season:'sb2025',batterid:10,pitcherid:20,id:100},{season:'sb2026',batterid:11,pitcherid:21,id:101},{season:'sb2026',batterid:11,pitcherid:22,id:102}]
  const events=raw.map(p=>({...p,batter_key:identityFor(aliasMap,p.season,p.batterid),pitcher_key:identityFor(aliasMap,p.season,p.pitcherid)}))
  const selected=selectMatchup(events,{player:identityFor(aliasMap,'sb2026',11),against:identityFor(aliasMap,'sb2026',21)})
  assert.deepEqual(selected.map(p=>[p.id,p.batterid,p.pitcherid]),[[100,10,20],[101,11,21]])
  const pitcher=selectMatchup(events,{player:identityFor(aliasMap,'sb2026',21),role:'pitcher',against:identityFor(aliasMap,'sb2026',11)})
  assert.deepEqual(pitcher.map(p=>p.id),[100,101])
})
