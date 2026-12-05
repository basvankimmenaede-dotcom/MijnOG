import test from 'node:test'
import assert from 'node:assert/strict'
import {compactGame,competitionSummary,inningsToOuts,formatIP} from '../lib/boxscore-competition.mjs'
import {pitchOutcome,baseMask,eventBatting,situationSplits,countSplits,recentForm} from '../lib/boxscore-match-report.mjs'

const zeros={sb:0,cs:0,pitch_ip:'0.0',pitch_h:0,pitch_bb:0,pitch_er:0,pitch_bf:0,pitch_so:0,field_po:0,field_a:0,field_e:0,field_sba:0,field_csb:0,field_pb:0}
const row=(id,extras={})=>({...zeros,id,playerid:id,firstname:'Player',lastname:String(id),...extras})
const a=row(1,{pos:'C',pa:3,ab:2,h:1,bb:1,field_sba:3,field_csb:1,field_pb:1,field_po:9})
const b=row(2,{pos:'P',pitch_ip:'2.2',pitch_appear:1,pitch_er:1,pitch_h:2,pitch_bb:1,pitch_so:3,pitch_bf:12})
const c=row(3,{pos:'CF',sb:3,cs:1,pa:3,ab:3,h:1})
const raw={game_id:10,game_date:'2026-05-01',phase:'Reguliere Competitie',home_team:'A',away_team:'B',home_runs:5,away_runs:2,game_data:{id:10,homeid:11,awayid:12},box_score:{11:{1:[a,a],2:[b]},12:{1:[c]}}}

test('official catcher counts and IP are aggregated once, even for duplicate rows',()=>{
  const game=compactGame(raw)
  assert.equal(game.players.length,3)
  const {teams,players,opponents}=competitionSummary([game],'Reguliere Competitie','A')
  const catcher=players.find(p=>p.id===1)
  assert.equal(catcher.catchGames,1);assert.equal(catcher.field_sba,3);assert.equal(catcher.field_csb,1);assert.equal(catcher.csRate,.25)
  assert.equal(catcher.field_pb,1);assert.equal(catcher.pa,3)
  const pitcher=players.find(p=>p.id===2)
  assert.equal(pitcher.pitch_outs,8);assert.equal(formatIP(pitcher.pitch_outs),'2.2')
  assert.equal(pitcher.era,21/8);assert.equal(pitcher.whip,9/8)
  assert.equal(teams[0].wins,1);assert.equal(teams[0].rf,5);assert.equal(opponents[0].name,'B');assert.equal(opponents[0].ra,2)
  assert.equal(competitionSummary([game],'Other').teams.length,0)
})
test('invalid innings and missing official stats fail, rather than silently count zero',()=>{
  assert.equal(inningsToOuts('3.1'),10)
  assert.throws(()=>inningsToOuts('1.3'))
  assert.throws(()=>compactGame({...raw,box_score:{11:{1:[{...a,field_sba:null}]},12:{1:[c]}}}))
})
test('pitch results use play descriptions rather than unused called/foul/swing fields',()=>{
  for(const [p,want] of [[{narrative:'Called Strike 1. '},'Called strike'],[{narrative:'A strikes out looking KL23.',strikeout:1},'Called strike'],[{narrative:'Swinging Strike 2.'},'Swing & miss'],[{narrative:'A strikes out swinging.',strikeout:1},'Swing & miss'],[{narrative:'Foul. Runner advances.'},'Foutbal'],[{narrative:'A singles.',h:1},'In play'],[{narrative:'Ball 1.',pitch_balls:1},'Ball'],[{hbp:1},'HBP'],[{strikeout:1,pitch_strikes:1},'Strike onbekend']])assert.equal(pitchOutcome(p),want)
})
test('situational hitting uses pre-action bases, includes non-pitch PAs and excludes unknown bases from subgroups',()=>{
  const p={pa:1,ab:1,runner1:0,runner2:0,runner3:0,pitch_pitches:1,balls:2,strikes:1}
  const events=[{...p,h:1,runner1after:1010},{...p,runner1:1010},{...p,runner2:1020,h:1},{...p,runner1:1010,runner2:1020,runner3:1030,h:1,rbi:2},{...p,ab:0,bb:1,pitch_pitches:0},{...p,runner1:null}]
  const result=situationSplits(events)
  assert.equal(baseMask(events[0]),0);assert.equal(baseMask(events[3]),7)
  assert.equal(result.unknown,1)
  assert.equal(result.rows[0].pa,6);assert.equal(result.rows[1].pa,2);assert.equal(result.rows[2].pa,3)
  assert.equal(result.rows[3].avg,1);assert.equal(result.rows[5].rbi,2)
  assert.equal(countSplits(events).find(r=>r.label==='2-1').pa,5)
  assert.equal(eventBatting(events).avg,3/5)
})
test('form covers exactly 21 inclusive calendar days and three disjoint weeks',()=>{
  const row=game_date=>({game:{game_date},stats:{pa:1,ab:1,h:1}})
  const form=recentForm(['2026-04-30','2026-05-01','2026-05-07','2026-05-08','2026-05-14','2026-05-15','2026-05-21','2026-05-22'].map(row),'2026-05-21')
  assert.equal(form.recent.from,'2026-05-01');assert.equal(form.recent.to,'2026-05-21')
  assert.deepEqual(form.weeks.map(w=>w.games),[2,2,2]);assert.equal(form.recent.games,6);assert.equal(form.previous.games,1)
  assert.equal(recentForm([], '2026-05-21').recent.stats.avg,null)
})
