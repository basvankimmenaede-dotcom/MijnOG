import { capitalize, normalizeMatchText } from './format.js'

export function attendanceStatusLabel(status) {
  if (status === 'present') return 'Aanwezig'
  if (status === 'maybe') return 'Misschien'
  if (status === 'absent') return 'Afwezig'
  if (status === 'injured') return 'Geblesseerd'
  if (status === 'late') return 'Te laat'
  return 'Nog reageren'
}

export function attendanceCoachSummary(rows = [], event) {
  const counts = { present:0, absent:0, injured:0, late:0, maybe:0 }
  rows.forEach(row => { if (counts[row.status] !== undefined) counts[row.status] += 1 })
  const parts = []
  if (counts.present) parts.push(`${counts.present} aanwezig`)
  if (counts.absent) parts.push(`${counts.absent} afwezig`)
  if (counts.injured) parts.push(`${counts.injured} geblesseerd`)
  if (counts.late) parts.push(`${counts.late} te laat`)
  if (counts.maybe) parts.push(`${counts.maybe} misschien`)
  return parts.join(' · ')
}

export function eventTeamMatches(event, teams = []) {
  // Mijn OG database is de bron van waarheid voor de kalender. Zodra een event
  // een team_id/event_teams-koppeling heeft, gebruiken we die altijd - ook als
  // external_source = 'foys'. FOYS-tekstmatching is alleen een fallback voor
  // oude/onvolledige events zonder expliciete teamkoppeling.
  const explicitIds = (event.teamIds?.length ? event.teamIds : event.teamId != null ? [event.teamId] : [])
    .map(Number)
    .filter(Number.isFinite)
  if (explicitIds.length) {
    return teams.filter(team => explicitIds.includes(Number(team.id))).map(team => Number(team.id))
  }

  if (event.type === 'training') return []

  const haystack = normalizeMatchText([event.title, event.description, event.location].filter(Boolean).join(' | '))
  return teams.filter(team => {
    const configured = String(team.foys_match_text || '').split(/[,;|\n]+/).map(value => normalizeMatchText(value)).filter(Boolean)
    const aliases = configured.length ? configured : [normalizeMatchText(team.name)].filter(Boolean)
    return aliases.some(alias => alias && haystack.includes(alias))
  }).map(team => Number(team.id))
}

// Bepaalt of een activiteit in de persoonlijke agenda (Home/Agenda) hoort.
// FOYS is alleen een databron: de database bevat wedstrijden van alle teams,
// maar een lid ziet alleen activiteiten van teams waarin hij/zij speelt of
// coacht, plus activiteiten waarvoor hij/zij persoonlijk is uitgenodigd.
export function isOwnEvent(event, teams = [], userId = null) {
  if (!event) return false
  if (userId && event.guestProfileIds?.includes(userId)) return true
  if (eventTeamMatches(event, teams).length) return true
  // Clubbrede trainingen zonder teamkoppeling (bijv. clubtraining) blijven zichtbaar.
  const linkedTeamIds = (event.teamIds?.length ? event.teamIds : event.teamId != null ? [event.teamId] : []).filter(id => id != null)
  return event.type === 'training' && event.audienceMode !== 'selected' && !linkedTeamIds.length
}

export function shortTeamLabel(team) {
  const alias = String(team.foys_match_text || '').split(/[,;|\n]+/).map(v => v.trim()).filter(Boolean)[0]
  return alias || team.name
}

export function ogTeamSortValue(team) {
  const sport = normalizeMatchText(team?.sport)
  const name = normalizeMatchText(team?.name)
  const sportRank = sport.includes('soft') ? 0 : sport.includes('honk') || sport.includes('baseball') ? 1 : 2
  const ageRank = /(^| )u ?21( |$)|onder ?21/.test(name) ? 1
    : /(^| )u ?15( |$)|onder ?15/.test(name) ? 2
    : /(^| )u ?12( |$)|onder ?12/.test(name) ? 3
    : 0
  return { sportRank, ageRank, name }
}

export function sortOgTeams(teamRows = []) {
  return [...teamRows].sort((a,b) => {
    const av=ogTeamSortValue(a), bv=ogTeamSortValue(b)
    return av.sportRank-bv.sportRank || av.ageRank-bv.ageRank || av.name.localeCompare(bv.name,'nl',{numeric:true})
  })
}

export function shareEventKey(event) {
  if (!event) return ''
  if (event.source === 'supabase' && event.id != null) return `event:${event.id}`
  return `foys:${event.uid || `${event.title || 'wedstrijd'}|${event.start || ''}`}`
}

export function normalizeFoysFeedUrl(value) {
  try {
    let raw = String(value || '').trim()
    if (!raw) return null
    if (/^webcal:\/\//i.test(raw)) raw = raw.replace(/^webcal:/i, 'https:')
    const url = new URL(raw)
    const host = url.hostname.toLowerCase()
    const allowedHost = host === 'foys.io' || host.endsWith('.foys.io') || host === 'foys.tech' || host.endsWith('.foys.tech')
    if (url.protocol !== 'https:' || !allowedHost) return null
    return url.toString()
  } catch {
    return null
  }
}

export function isAllowedFoysFeedUrl(value) {
  return Boolean(normalizeFoysFeedUrl(value))
}

export function eventTransportKey(event) {
  if (!event) return ''
  if (event.type === 'game' && event.source === 'supabase' && event.id != null) return `event:${event.id}`
  if (event.type === 'game') return `foys:${event.uid || `${event.title}|${event.start}`}`
  return `event:${event.id}`
}

export function legacyEventTransportKey(event) {
  if (!event || event.type !== 'game' || event.source !== 'supabase') return eventTransportKey(event)
  return `foys:${event.uid || `${event.title}|${event.start}`}`
}

export function eventKeyCandidates(event) {
  return [...new Set([eventTransportKey(event), legacyEventTransportKey(event)].filter(Boolean))]
}

export function ownGameAttendanceForEvent(event, attendanceMap = {}) {
  for (const key of eventKeyCandidates(event)) if (attendanceMap[key]) return attendanceMap[key]
  return null
}

export function findTransportEvent(event, transportEvents = []) {
  const key = eventTransportKey(event)
  return transportEvents.find(row => row.event_key === key) || null
}

export function getTransportSummary(transportEvent, responses = []) {
  if (!transportEvent) return { seats:0, passengers:0, shortage:0, surplus:0 }
  const rows = responses.filter(row => row.event_key === transportEvent.event_key)
  const seats = rows.filter(row => row.mode === 'driver').reduce((sum,row) => sum + Number(row.seats_available || 0), 0)
  const passengers = rows.filter(row => row.mode === 'passenger').length
  return { seats, passengers, shortage:Math.max(0, passengers-seats), surplus:Math.max(0,seats-passengers), rows }
}

export function transportStatusLabel(transportEvent, responses) {
  if (!transportEvent) return 'Nog niet ingesteld'
  const summary = getTransportSummary(transportEvent, responses)
  if (summary.shortage > 0) return `${summary.shortage} ${summary.shortage===1?'plek':'plekken'} nodig`
  if (!summary.rows.length) return 'Nog geen vervoersreacties'
  if (summary.passengers === 0 && summary.seats === 0) return 'Geen meerijders'
  return `Vervoer geregeld · ${summary.seats} plekken`
}

export function matchClubLocation(event, locations = []) {
  const haystack = `${event?.title || ''} ${event?.location || ''}`.toLowerCase()
  return locations.find(location => {
    const needles = [location.match_text, location.address, location.name].filter(Boolean).map(value => String(value).toLowerCase())
    return needles.some(needle => needle.length >= 4 && haystack.includes(needle))
  }) || null
}

export function inferTransportTeam(event, teams = []) {
  if (!teams.length) return null
  const text = `${event?.title || ''} ${event?.description || ''}`.toLowerCase().replace(/[^a-z0-9]+/g, ' ')
  const scored = teams.map(team => {
    const name = String(team.name || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
    const tokens = name.split(/\s+/).filter(token => token.length >= 2 && !['onze','gezellen','og','team'].includes(token))
    const score = tokens.reduce((sum, token) => sum + (text.includes(token) ? token.length : 0), 0)
    return { team, score }
  }).sort((a,b) => b.score-a.score)
  if (scored[0]?.score > 0) return scored[0].team
  return teams.length === 1 ? teams[0] : teams[0]
}

export function groupByMonth(events) {
  return events.reduce((acc, event) => {
    const month = capitalize(new Date(event.start).toLocaleDateString('nl-NL', { month: 'long', year: 'numeric' }))
    acc[month] ||= []
    acc[month].push(event)
    return acc
  }, {})
}

export function normalizeTrainingEvent(row, eventTeamLinks = [], participantLinks = []) {
  const links = eventTeamLinks.filter(link => String(link.event_id) === String(row.id))
  const linkedTeams = links.map(link => link.teams).filter(Boolean)
  const teamIds = links.map(link => Number(link.team_id))
  if (!teamIds.length && row.team_id) teamIds.push(Number(row.team_id))
  return {
    id: row.id,
    uid: row.external_source === 'foys' && row.external_uid ? row.external_uid : `${row.type || 'training'}-${row.id}`,
    type: row.type === 'game' ? 'game' : 'training',
    source: row.external_source === 'foys' ? 'foys' : 'supabase',
    teamId: row.team_id,
    teamIds,
    audienceMode: row.audience_mode || 'all',
    teams: linkedTeams,
    guestProfileIds: participantLinks.filter(link => String(link.event_id) === String(row.id)).map(link => link.profile_id),
    title: row.title || (row.type === 'game' ? 'Wedstrijd' : 'Training'),
    description: row.description || '',
    start: row.start_at,
    end: row.end_at,
    meetAt: row.meet_at,
    seriesId:row.training_series_id||null,
    meetOverride:row.meet_override===true,
    location: row.location_name || row.location_address || '',
    locationAddress: row.location_address || '',
    competitionId: row.competition_id || null,
    status: row.status || 'scheduled',
    homeScore: row.home_score ?? null,
    awayScore: row.away_score ?? null,
    externalUid: row.external_uid || null,
    externalUrl: row.external_url || null
  }
}

export function eventTypeLabel(event) { return event?.type === 'training' ? 'Training' : 'Wedstrijd' }
