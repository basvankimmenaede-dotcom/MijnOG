const base = 'https://boxscore.stenwessel.nl/api/'
const competition = 'sb2026'
const gameId = 203839

async function getJSON(path, fetcher) {
  let response
  try {
    response = await fetcher(base + path, {
      cache: 'no-store',
      redirect: 'error',
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(15000),
    })
    if (!response.ok) return { ok: false, httpStatus: response.status, error: 'HTTP ' + response.status }
    let data
    try { data = await response.json() }
    catch (error) {
      return { ok: false, httpStatus: response.status, error: error?.name === 'TimeoutError' ? 'Timeout' : 'Ongeldige JSON of onvolledige response' }
    }
    return { ok: true, httpStatus: response.status, data }
  } catch (error) {
    const code = error?.cause?.code || error?.code || error?.name || 'UNKNOWN'
    return { ok: false, httpStatus: response?.status ?? null, error: String(code).slice(0, 100) }
  }
}

export async function testBoxscore(fetcher = fetch) {
  const schedule = await getJSON(`fetchschedule.php?competition=${competition}`, fetcher)
  const games = schedule.data?.games
  const validSchedule = schedule.ok && Array.isArray(games) && games.length > 0 && games.some(g => Number(g.id) === gameId)
  const result = {
    competition,
    ok: false,
    schedule: { ok: validSchedule, httpStatus: schedule.httpStatus, gameCount: Array.isArray(games) ? games.length : null, ...(validSchedule ? {} : { error: schedule.error || 'Wedstrijdschema ontbreekt, is leeg of bevat de testwedstrijd niet' }) },
    game: { ok: false, skipped: true },
  }
  if (!validSchedule) return result
  const game = await getJSON(`fetchgamedata.php?competition=${competition}&game=${gameId}`, fetcher)
  const data = game.data?.gameData
  const boxScore = !!(game.data?.boxScore && Object.keys(game.data.boxScore).length)
  const gamePlays = !!(game.data?.gamePlays?.all && Object.keys(game.data.gamePlays.all).length)
  const validGame = game.ok && Number(data?.id) === gameId && boxScore && gamePlays
  result.game = {
    ok: validGame, httpStatus: game.httpStatus,
    id: data?.id ?? null,
    homeTeam: data?.homelabel ?? null,
    awayTeam: data?.awaylabel ?? null,
    homeRuns: data?.homeruns ?? null,
    awayRuns: data?.awayruns ?? null,
    boxScore, gamePlays,
    ...(validGame ? {} : { error: game.error || 'Verkeerde wedstrijd of ontbrekende wedstrijdgegevens' }),
  }
  result.ok = validGame
  return result
}
