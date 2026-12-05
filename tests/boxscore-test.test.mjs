import { test } from 'node:test'
import assert from 'node:assert/strict'
import { testBoxscore } from '../lib/boxscore-test.mjs'

const schedule = { games: [{ id: 203839 }, { id: 196579 }] }
const game = { gameData: { id: 203839, homelabel: 'Olympia', awaylabel: 'Sparks', homeruns: 5, awayruns: 3 }, boxScore: { totals: {} }, gamePlays: { all: { 1: {} } } }

test('valid schedule and game', async () => {
  let calls = []
  const result = await testBoxscore(async (url, options) => {
    calls.push(url)
    assert.equal(options.cache, 'no-store')
    return Response.json(calls.length === 1 ? schedule : game)
  })
  assert.equal(result.ok, true)
  assert.equal(result.schedule.gameCount, 2)
  assert.equal(result.game.id, 203839)
  assert.equal(result.game.homeRuns, 5)
  assert.equal(calls.length, 2)
})

test('stops after denied or rate-limited schedule', async () => {
  for (const status of [403, 429]) {
    let calls = 0
    const result = await testBoxscore(async () => { calls++; return new Response('', { status }) })
    assert.equal(result.ok, false)
    assert.equal(result.schedule.httpStatus, status)
    assert.equal(result.game.skipped, true)
    assert.equal(calls, 1)
  }
})

test('rejects invalid JSON', async () => {
  const result = await testBoxscore(async () => new Response('<html>'))
  assert.equal(result.ok, false)
  assert.equal(result.game.skipped, true)
})

test('rejects wrong game', async () => {
  let calls = 0
  const result = await testBoxscore(async () => Response.json(++calls === 1 ? schedule : { ...game, gameData: { id: 1 } }))
  assert.equal(result.ok, false)
  assert.equal(result.game.id, 1)
})

test('reports network errors', async () => {
  const result = await testBoxscore(async () => { throw new TypeError('fetch failed', { cause: { code: 'ENOTFOUND' } }) })
  assert.equal(result.schedule.error, 'ENOTFOUND')
  assert.equal(result.game.skipped, true)
})
