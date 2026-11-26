// Unit tests voor de pure hulpfuncties in lib/. Draai met: npm test
import { test } from 'node:test'
import assert from 'node:assert/strict'

// lib/stats.js importeert de Supabase-client; die heeft env-variabelen nodig.
process.env.NEXT_PUBLIC_SUPABASE_URL ||= 'https://example.supabase.co'
process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||= 'test'

const { capitalize, formatTravelMinutes, toDateInput, toTimeInput, googleMapsRouteUrl } = await import('../lib/format.js')
const { personName, initials, teamDisplayName, comparePlayersByJersey, cleanPosition, cleanPositions, playerSportLine, translateRole } = await import('../lib/people.js')
const { normalizeFoysFeedUrl, isAllowedFoysFeedUrl, eventTransportKey, legacyEventTransportKey, isOwnEvent } = await import('../lib/events.js')
const { iScoreInningsOuts, battingObpForRows, battingRates, statRate, statPercent, pitchingStatsForPlayer } = await import('../lib/stats.js')

test('capitalize', () => {
  assert.equal(capitalize('januari 2026'), 'Januari 2026')
  assert.equal(capitalize(''), '')
})

test('formatTravelMinutes', () => {
  assert.equal(formatTravelMinutes(45), '45 min')
  assert.equal(formatTravelMinutes(60), '1 uur')
  assert.equal(formatTravelMinutes(95), '1 uur 35 min')
  assert.equal(formatTravelMinutes('abc'), '')
})

test('toDateInput / toTimeInput', () => {
  const d = new Date(2026, 3, 5, 9, 7)
  assert.equal(toDateInput(d), '2026-04-05')
  assert.equal(toTimeInput(d), '09:07')
  assert.equal(toDateInput(null), '')
})

test('googleMapsRouteUrl gebruikt maps_url als die er is', () => {
  assert.equal(googleMapsRouteUrl({ maps_url: 'https://maps.example/x' }), 'https://maps.example/x')
  assert.match(googleMapsRouteUrl({ address: 'Sportpark 1' }), /Sportpark%201/)
})

test('personName en initials', () => {
  assert.equal(personName({ first_name: 'Anna', last_name: 'de Vries' }), 'Anna de Vries')
  assert.equal(personName(null), 'Onbekend lid')
  assert.equal(personName({}), 'Naam nog niet ingesteld')
  assert.equal(initials({ first_name: 'anna', last_name: 'vries' }), 'AV')
  assert.equal(initials({}), 'OG')
})

test('teamDisplayName', () => {
  assert.equal(teamDisplayName({ first_name: 'Anna', last_name: 'de Vries' }), 'A. de Vries')
  assert.equal(teamDisplayName({ first_name: 'Anna' }), 'Anna')
  assert.equal(teamDisplayName(null), 'Onbekend')
})

test('comparePlayersByJersey sorteert op rugnummer, zonder nummer achteraan', () => {
  const players = [{ first_name: 'C', jersey_number: null }, { first_name: 'B', jersey_number: '12' }, { first_name: 'A', jersey_number: '3' }]
  assert.deepEqual(players.sort(comparePlayersByJersey).map(p => p.first_name), ['A', 'B', 'C'])
})

test('cleanPosition verwijdert vreemde tekens', () => {
  assert.equal(cleanPosition(' $ss€ '), 'SS')
  assert.equal(cleanPosition('2b'), '2B')
  assert.deepEqual(cleanPositions(['cf', '', '£']), ['CF'])
})

test('playerSportLine', () => {
  assert.equal(playerSportLine({ primary_position: 'p', secondary_positions: ['1b'], throws_hand: 'L', bats_side: 'S' }), 'P / 1B · gooit L · slaat S')
  assert.equal(playerSportLine(null), 'Spelersgegevens nog niet ingesteld')
})

test('translateRole', () => {
  assert.equal(translateRole('admin'), 'beheerder')
  assert.equal(translateRole(undefined), 'lid')
})

test('normalizeFoysFeedUrl staat alleen https-feeds van foys toe', () => {
  assert.equal(normalizeFoysFeedUrl('webcal://club.foys.io/cal.ics'), 'https://club.foys.io/cal.ics')
  assert.equal(normalizeFoysFeedUrl('http://club.foys.io/cal.ics'), null)
  assert.equal(normalizeFoysFeedUrl('https://evil.com/foys.io'), null)
  assert.equal(normalizeFoysFeedUrl('https://foys.io.evil.com/x'), null)
  assert.equal(isAllowedFoysFeedUrl('https://app.foys.tech/x'), true)
  assert.equal(isAllowedFoysFeedUrl(''), false)
})

test('eventTransportKey', () => {
  assert.equal(eventTransportKey({ type: 'training', id: 7 }), 'event:7')
  assert.equal(eventTransportKey({ type: 'game', source: 'supabase', id: 3 }), 'event:3')
  assert.equal(eventTransportKey({ type: 'game', uid: 'abc' }), 'foys:abc')
  assert.equal(legacyEventTransportKey({ type: 'game', source: 'supabase', id: 3, uid: 'abc' }), 'foys:abc')
  assert.equal(eventTransportKey(null), '')
})

test('iScoreInningsOuts rekent innings om naar outs', () => {
  assert.equal(iScoreInningsOuts('4.2'), 14)
  assert.equal(iScoreInningsOuts('3,1'), 10)
  assert.equal(iScoreInningsOuts(5), 15)
  assert.equal(iScoreInningsOuts(null), 0)
})

test('battingObpForRows: officiële formule en partial-regels', () => {
  // (H + BB + HBP) / (AB + BB + HBP + SF) = (3+1+1)/(10+1+1+1)
  assert.ok(Math.abs(battingObpForRows([{ ab: 10, h: 3, bb: 1, hbp: 1, sf: 1 }]) - 5 / 13) < 1e-9)
  // partial: (H + BB) / (AB + BB)
  assert.ok(Math.abs(battingObpForRows([{ ab: 4, h: 1, bb: 1, partial_batting: true }]) - 2 / 5) < 1e-9)
})

test('battingRates', () => {
  const r = battingRates([{ ab: 4, h: 2, bb: 0, tb: 3 }, { ab: 4, h: 0, bb: 0, tb: 0 }])
  assert.equal(r.avg, 0.25)
  assert.equal(r.slg, 3 / 8)
  assert.equal(r.ops, r.obp + r.slg)
  assert.equal(battingRates([{ ab: 3, h: 1, partial_batting: true }]).slg, null)
})

test('statRate / statPercent', () => {
  assert.equal(statRate(0.3333), '.333')
  assert.equal(statRate(null), '—')
  assert.equal(statPercent(0.456), '46%')
})

test('pitchingStatsForPlayer berekent ERA over 7 innings', () => {
  const s = pitchingStatsForPlayer('p1', { id: 1 }, [{ profile_id: 'p1', team_id: 1, innings_outs: 21, er: 2, bb: 1, h: 5 }])
  assert.equal(s.hasData, true)
  assert.equal(s.ip, '7.0')
  assert.equal(s.era, '2,00')
  assert.equal(s.whip, '0,86')
})

test('isOwnEvent toont alleen activiteiten van eigen teams', () => {
  const teams = [{ id: 1, name: 'Dames Softbal 1' }]
  // expliciet gekoppelde wedstrijd
  assert.equal(isOwnEvent({ type: 'game', teamIds: [1] }, teams), true)
  assert.equal(isOwnEvent({ type: 'game', teamIds: [2] }, teams), false)
  // FOYS-wedstrijd zonder koppeling: herkenning op teamnaam
  assert.equal(isOwnEvent({ type: 'game', teamIds: [], title: 'OG Dames Softbal 1 - Tex Town' }, teams), true)
  assert.equal(isOwnEvent({ type: 'game', teamIds: [], title: 'OG U21 - Tex Town' }, teams), false)
  // training van ander team niet, clubbrede training wel
  assert.equal(isOwnEvent({ type: 'training', teamIds: [2], audienceMode: 'all' }, teams), false)
  assert.equal(isOwnEvent({ type: 'training', teamIds: [], audienceMode: 'all' }, teams), true)
  // persoonlijk uitgenodigd
  assert.equal(isOwnEvent({ type: 'training', teamIds: [2], guestProfileIds: ['u1'] }, teams, 'u1'), true)
})
