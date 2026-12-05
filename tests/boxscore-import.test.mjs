import {test} from 'node:test'
import assert from 'node:assert/strict'
import {finalGames,summarizeGame,battingTotals,uniquePlays,fetchSource} from '../lib/boxscore-import.mjs'
const row={id:1,playerid:10,firstname:'Test',lastname:'Player',pos:'SS',pa:4,ab:3,h:2,double:1,bb:1}
const raw={tournamentInfo:{year:2026},gameData:{id:5,gamestatus:3,homeid:1,awayid:2,homelabel:'A',awaylabel:'B'},boxScore:{totals:{},1:{1:[row],90:[{...row,id:2,pa:0,ab:0,h:0,double:0,bb:0,pitch_pitches:10}]},2:{1:[{...row,id:3,playerid:20}]}},gamePlays:{all:{1:{top:[{id:1,gameid:5,pitch_pitches:1},{id:1,gameid:5,pitch_pitches:1}]}},scoring:[{id:1}]}}
test('schedule excludes cancelled and deduplicates games',()=>assert.deepEqual(finalGames({games:[{id:5,gamestatus:3},{id:5,gamestatus:3},{id:6,gamestatus:-1}]}).map(g=>g.game_id),[5]))
test('summaries combine position rows, not nested season totals',()=>{const r=summarizeGame('sb2026',5,raw);assert.equal(r.players.length,2);assert.equal(r.players[0].stats.pa,4);assert.equal(r.players[0].stats.pitch_pitches,10);assert.equal(r.pitch_count,1);assert.equal(r.event_count,1)})
test('recalculates ratios',()=>{const t=battingTotals(summarizeGame('sb2026',5,raw).players.slice(0,1));assert.equal(t.avg,2/3);assert.equal(t.obp,.75);assert.equal(t.slg,1)})
test('rejects wrong game and year',()=>{assert.throws(()=>summarizeGame('sb2026',6,raw));assert.throws(()=>summarizeGame('sb2025',5,raw))})
test('rejects wrong game play',()=>assert.throws(()=>uniquePlays({...raw,gamePlays:{all:{1:{top:[{id:1,gameid:6}]}}}})))
test('does not retry access and rate-limit errors',async()=>{for(const status of [403,429]){let calls=0;await assert.rejects(fetchSource('sb2026',5,async()=>{calls++;return new Response('',{status})}),/Boxscore HTTP/);assert.equal(calls,1)}})
