import { scoutingRoster, eventContext } from './boxscore-scouting.mjs'

const API = 'https://boxscore.stenwessel.nl/api/'
export const validCompetition = s => typeof s === 'string' && /^sb20[0-9]{2}$/.test(s)
export const validId = n => Number.isSafeInteger(n) && n > 0
const n = v => Number.isFinite(Number(v)) ? Number(v) : 0
const fields = ['pa','ab','h','bb','hbp','sf','sh','so','hr','double','triple','rbi','r','sb','cs','pitch_pitches','pitch_strikes']

export class BoxscoreError extends Error {
  constructor(message, status = 502) { super(message); this.status = status }
}

export async function fetchSource(competition, gameId = null, fetcher = fetch) {
  if (!validCompetition(competition) || (gameId !== null && !validId(gameId))) throw new BoxscoreError('Ongeldige competitie of wedstrijd.', 400)
  const path = gameId === null ? 'fetchschedule.php?competition=' + competition : 'fetchgamedata.php?competition=' + competition + '&game=' + gameId
  let response
  try {
    response = await fetcher(API + path, { cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(15000), headers: { Accept: 'application/json' } })
    if (!response.ok) throw new BoxscoreError('Boxscore HTTP ' + response.status + '. Import gestopt; probeer later opnieuw.')
    const raw = await response.text()
    if (raw.length > 10000000) throw new BoxscoreError('Boxscore-response is groter dan de ingestelde limiet.')
    return JSON.parse(raw)
  } catch (e) {
    if (e instanceof BoxscoreError) throw e
    throw new BoxscoreError('Boxscore niet bereikbaar of ongeldige JSON: ' + String(e?.cause?.code || e?.name || 'UNKNOWN').slice(0, 60))
  }
}

export function finalGames(payload) {
  if (!Array.isArray(payload?.games)) throw new BoxscoreError('Ongeldig wedstrijdschema.')
  const found = new Map()
  for (const g of payload.games) {
    const id = Number(g?.id)
    if (validId(id) && Number(g?.gamestatus) === 3) found.set(id, {
      game_id: id, game_date: g.start || null, phase: g.gametypelabel || null,
      home_team: g.homelabel || null, away_team: g.awaylabel || null,
      home_runs: n(g.homeruns), away_runs: n(g.awayruns)
    })
  }
  return [...found.values()].sort((a,b) => String(a.game_date).localeCompare(String(b.game_date)) || a.game_id-b.game_id)
}

export function uniquePlays(raw) {
  const all = raw?.gamePlays?.all
  if (!all || typeof all !== 'object') throw new BoxscoreError('Play-by-play ontbreekt.')
  const seen = new Map()
  for (const inning of Object.values(all)) {
    for (const half of ['top','bot']) {
      const plays = inning?.[half]
      if (!Array.isArray(plays)) continue
      for (const play of plays) {
        const id = Number(play?.id)
        if (!validId(id)) throw new BoxscoreError('Spelactie zonder geldig ID.')
        if (Number(play.gameid) !== Number(raw.gameData.id)) throw new BoxscoreError('Spelactie behoort tot een andere wedstrijd.')
        if (!seen.has(id)) seen.set(id, play)
      }
    }
  }
  return [...seen.values()]
}

export function summarizeGame(competition, gameId, raw) {
  const g = raw?.gameData
  if (!validCompetition(competition) || !validId(gameId) || Number(g?.id) !== gameId || Number(g?.gamestatus) !== 3 || !raw?.boxScore?.totals)
    throw new BoxscoreError('Verkeerde of niet-afgeronde wedstrijd, of boxscore ontbreekt.')
  const year = raw?.tournamentInfo?.year ?? g?.event?.year
  if (year != null && String(year) !== competition.slice(2)) throw new BoxscoreError('Wedstrijd hoort bij een ander seizoen.')
  const players = new Map()
  const rowIds = new Set()
  for (const side of ['home','away']) {
    const teamId = String(g[side+'id'])
    const slots = raw.boxScore[teamId]
    if (!slots || typeof slots !== 'object') throw new BoxscoreError('Team-boxscore ontbreekt.')
    for (const rows of Object.values(slots)) {
      if (!Array.isArray(rows)) continue
      for (const r of rows) {
        const id = Number(r.playerid)
        const rowId = Number(r.id)
        if (!validId(id) || !validId(rowId)) throw new BoxscoreError('Ongeldige spelersregel.')
        if (rowIds.has(rowId)) continue
        rowIds.add(rowId)
        const p = players.get(id) || { id, name: [r.firstname,r.lastname].filter(Boolean).join(' '), team: g[side+'label'], team_id: Number(teamId), positions: [], stats: Object.fromEntries(fields.map(k=>[k,0])) }
        if (p.team_id !== Number(teamId)) throw new BoxscoreError('Speler-ID komt bij beide teams voor.')
        if (r.pos && !p.positions.includes(String(r.pos))) p.positions.push(String(r.pos))
        for (const k of fields) p.stats[k] += n(r[k])
        players.set(id,p)
      }
    }
  }
  const plays = uniquePlays(raw)
  if (!players.size || !plays.length) throw new BoxscoreError('Geen spelers of play-by-play gevonden.')
  const list = [...players.values()]
  return {
    competition, game_id: gameId, game_date: g.start || null, phase: g.gametypelabel || null,
    home_team: g.homelabel || null, away_team: g.awaylabel || null,
    home_runs: n(g.homeruns), away_runs: n(g.awayruns),
    player_ids: list.map(p=>p.id), players: list, event_count: plays.length,
    pitch_count: plays.reduce((a,p)=>a+n(p.pitch_pitches),0), raw
  }
}

export function readablePlays(raw) {
  const roster=scoutingRoster(raw)
  const fields=['id','inning','home','playorder','batterid','pitcherid','lineupslot','balls','strikes','outs','pitch_pitches','pitch_balls','pitch_strikes','pitchheight','pitchoutside','pitchtype','speed','pa','ab','h','double','triple','homerun','strikeout','bb','hbp','sac','sf','bunt','hitdistance','hitpull','hitlaunch','hittype','narrative','runner1','runner2','runner3','runner1after','runner2after','runner3after','rbi','flyout','groundout','runner0out','outbyrule','insidethepark','foul']
  return uniquePlays(raw).map(p=>({...Object.fromEntries(fields.map(k=>[k,p[k]??null])),...eventContext(p,roster,raw.gameData)}))
}

export function battingTotals(rows) {
  const s = Object.fromEntries(fields.map(k=>[k,0]))
  for (const row of rows) for (const k of fields) s[k] += n(row.stats?.[k])
  const tb = s.h + s.double + 2*s.triple + 3*s.hr
  const denom = s.ab+s.bb+s.hbp+s.sf
  return { ...s, avg: s.ab ? s.h/s.ab : null, obp: denom ? (s.h+s.bb+s.hbp)/denom : null, slg: s.ab ? tb/s.ab : null, kRate: s.pa ? s.so/s.pa : null, bbRate: s.pa ? s.bb/s.pa : null }
}
