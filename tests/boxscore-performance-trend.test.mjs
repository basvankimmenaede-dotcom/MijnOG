import test from 'node:test'
import assert from 'node:assert/strict'
import { trendPoints, gameOpponent } from '../lib/boxscore-performance-trend.mjs'

const game=(date,id,opponent,h,ab,extra={})=>({team:'OG',game:{game_id:id,game_date:date,home_team:id%2?'OG':opponent,away_team:id%2?opponent:'OG'},stats:{pa:ab,h,ab,...extra}})
const rows=[
  game('2026-04-04',1,'A',1,1),
  game('2026-04-11',3,'C',1,4),
  game('2026-04-11',2,'B',1,5),
  game('2026-04-18',4,'D',1,2,{pa:3,bb:1}),
  game('2026-04-25',5,'E',0,0),
  game('2026-04-31',6,'F',1,1)
]
test('season average is cumulative and weighted, with a single date for each doubleheader',()=>{
  const points=trendPoints([...rows].reverse())
  assert.deepEqual(points.map(p=>p.date),['2026-04-04','2026-04-11','2026-04-18'])
  assert.deepEqual(points.map(p=>p.games),[1,3,4])
  assert.equal(points[1].stats.avg,3/10)
  assert.equal(points[1].dayStats.avg,2/9)
  assert.equal(points[2].stats.avg,4/12)
  assert.equal(points[2].stats.obp,5/13)
  assert.deepEqual(points[1].dayGames.map(gameOpponent),['B','C'])
})
test('rolling mode retains the last N games at the end of each date',()=>{
  const points=trendPoints(rows,'3')
  assert.deepEqual(points.map(p=>p.date),['2026-04-11','2026-04-18'])
  assert.equal(points[1].stats.avg,3/11)
  assert.equal(points[1].games,3)
  assert.deepEqual(points[1].dayGames.map(gameOpponent),['D'])
  assert.deepEqual(trendPoints(rows,'5'),[])
})
test('undefined averages remain null rather than zero',()=>{
  const points=trendPoints([game('2026-04-04',1,'A',0,0,{pa:1,bb:1})])
  assert.equal(points[0].stats.avg,null)
  assert.equal(points[0].stats.obp,1)
})
