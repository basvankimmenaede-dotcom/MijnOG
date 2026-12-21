'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { Agenda } from '../components/agenda'
import { InviteSetup, Login, PasswordRecovery } from '../components/auth'
import { effectiveRights, specialistAssigned, visibleToTeam } from '../lib/og-rights.mjs'
import { CoachDashboard } from '../components/coach'
import { Dashboard } from '../components/dashboard'
import { More, NotificationInbox } from '../components/more'
import { Stats } from '../components/stats'
import { Team } from '../components/team'
import { AbsenceModal, StaffInvitations } from '../components/training'
import { Icon } from '../components/ui'
import { eventTeamMatches, eventTransportKey, isOwnEvent, normalizeTrainingEvent } from '../lib/events'
import { iconNameForTab } from '../lib/format'
import { supabase } from '../lib/supabase'
import { appNavigation, appTab, appTitle } from '../lib/ui-layout.mjs'

const allTabs = ['Home', 'Agenda', 'Stats', 'Coach', 'Beheer', 'Team', 'Meer']

export default function HomePage() {
  const [session, setSession] = useState(null)
  const [authReady, setAuthReady] = useState(false)
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState('')
  const [requestedTab, setActiveTab] = useState('Home')
  const [headerTeam, setHeaderTeam] = useState(null)
  const [profile, setProfile] = useState(null)
  const [clubSeasons,setClubSeasons]=useState([])
  const [ownSeasonTeams,setOwnSeasonTeams]=useState([])
  const [teams, setTeams] = useState([])
  const [calendarConnection, setCalendarConnection] = useState(null)
  const [calendarEvents, setCalendarEvents] = useState([])
  const [trainingEvents, setTrainingEvents] = useState([])
  const [attendance, setAttendance] = useState([])
  const [visibleProfiles, setVisibleProfiles] = useState([])
  const [allMemberships, setAllMemberships] = useState([])
  const [eventTeamLinks, setEventTeamLinks] = useState([])
  const [eventParticipantLinks, setEventParticipantLinks] = useState([])
  const [calendarState, setCalendarState] = useState({ loading: false, error: '' })
  const [recoveryMode, setRecoveryMode] = useState(false)
  const [inviteMode, setInviteMode] = useState(false)
  const [absenceEvent, setAbsenceEvent] = useState(null)
  const [absenceReason, setAbsenceReason] = useState('')
  const [attendanceBusy, setAttendanceBusy] = useState(false)
  const [clubLocations, setClubLocations] = useState([])
  const [transportEvents, setTransportEvents] = useState([])
  const [transportResponses, setTransportResponses] = useState([])
  const [teamMessages, setTeamMessages] = useState([])
  const [notificationsOpen, setNotificationsOpen] = useState(false)
  const [gameAttendance, setGameAttendance] = useState([])
  const [playerRequests, setPlayerRequests] = useState([])
  const [playerRequestCandidates, setPlayerRequestCandidates] = useState([])
  const [pushSubscriptions, setPushSubscriptions] = useState([])
  const [playerGameStats, setPlayerGameStats] = useState([])
  const [playerMeasurements, setPlayerMeasurements] = useState([])
  const [playerCards, setPlayerCards] = useState([])
  const [playerCardMetrics, setPlayerCardMetrics] = useState([])
  const [playerPitchingStats, setPlayerPitchingStats] = useState([])
  const [gameHighlights, setGameHighlights] = useState([])
  const [competitions, setCompetitions] = useState([])
  const [swingAccess, setSwingAccess] = useState(null)
  const loadedDataRef = useRef(new Set())
  const loadingDataRef = useRef(new Map())
  const refreshQueueRef = useRef(Promise.resolve())
  const fullEventsLoadedRef = useRef(false)
  const isCoachUser = profile?.role === 'admin' || teams.some(team => team.member_role === 'coach'&&(effectiveRights(team).length||team.specialist_only))
  const hasOperations=teams.some(t=>t.member_role!=='coach'&&(effectiveRights(t).length||t.specialist_weekdays?.length||t.specialist_event_ids?.length))
  const navTabs = appNavigation(isCoachUser,hasOperations)
  const activeTab = appTab(requestedTab, isCoachUser,hasOperations)

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search)
      setInviteMode(params.get('invite') === '1')
      const requestedTab = params.get('tab')
      if (requestedTab && allTabs.includes(requestedTab)) setActiveTab(requestedTab)
    }
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session ?? null)
      setAuthReady(true)
    })
    const { data: listener } = supabase.auth.onAuthStateChange((event, newSession) => {
      if (event === 'PASSWORD_RECOVERY') setRecoveryMode(true)
      setSession(newSession)
      setAuthReady(true)
    })
    return () => listener.subscription.unsubscribe()
  }, [])

  useEffect(() => {
    setHeaderTeam(null)
    if (!session?.user?.id) {
      setProfile(null); setClubSeasons([]); setOwnSeasonTeams([]); setTeams([]); setCalendarConnection(null); setCalendarEvents([]); setTrainingEvents([]); setAttendance([]); setVisibleProfiles([]); setAllMemberships([]); setEventTeamLinks([]); setEventParticipantLinks([]); setClubLocations([]); setTransportEvents([]); setTransportResponses([]); setTeamMessages([]); setGameAttendance([]); setPlayerRequests([]); setPlayerRequestCandidates([]); setPushSubscriptions([]); setPlayerGameStats([]); setPlayerMeasurements([]); setPlayerCards([]); setPlayerCardMetrics([]); setPlayerPitchingStats([]); setGameHighlights([]); setCompetitions([]); setSwingAccess(null); loadedDataRef.current.clear(); loadingDataRef.current.clear(); fullEventsLoadedRef.current = false
      return
    }
    loadUserData(session.user.id, session.access_token)
  }, [session?.user?.id])

  useEffect(() => {
    if (!session?.user?.id || !profile?.id) return
    ensureDataForTab(activeTab, session.user.id)
  }, [activeTab, session?.user?.id, profile?.id])

  function perfCount(data) {
    if (Array.isArray(data)) return `${data.length} rijen`
    if (data == null) return '0 rijen'
    return '1 rij'
  }

  async function timedQuery(label, query) {
    const started = typeof performance !== 'undefined' ? performance.now() : Date.now()
    try {
      const result = await query
      const elapsed = Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - started)
      console.info(`[MIJN OG PERF] ${label}: ${elapsed} ms · ${perfCount(result?.data)}${result?.error ? ` · ERROR ${result.error.message}` : ''}`)
      return result
    } catch (error) {
      const elapsed = Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - started)
      console.error(`[MIJN OG PERF] ${label}: ${elapsed} ms · EXCEPTION`, error)
      return { data: null, error }
    }
  }

  async function loadUserData(userId, accessToken = session?.access_token) {
    setLoading(true)
    setMessage('')
    const bootStarted = typeof performance !== 'undefined' ? performance.now() : Date.now()

    // v3.1.34: de eerste schermweergave haalt alleen de data op die Home echt nodig heeft.
    // Zware tabellen (spelers, stats, metingen, aanwezigheidshistorie, enz.) worden pas
    // geladen wanneer de gebruiker de betreffende tab opent.
    const [profileResult, teamResult, calendarResult,seasonResult] = await Promise.all([
      timedQuery('BOOT profile', supabase.from('profiles').select('*').eq('id', userId).maybeSingle()),
      timedQuery('BOOT own teams', supabase.from('team_members').select('member_role, team_function, og_permissions, specialist_only, specialist_weekdays, specialist_from, specialist_until, specialist_event_ids, teams(id, name, sport, season_id, is_active, team_photo_url, foys_match_text, seasons(name,is_active))').eq('profile_id', userId)),
      timedQuery('BOOT FOYS connection', supabase.from('calendar_connections').select('*').eq('profile_id', userId).eq('provider', 'foys').maybeSingle()),
      timedQuery('BOOT club seasons',supabase.from('seasons').select('id,name,is_active'))
    ])

    if(!seasonResult.error)setClubSeasons(seasonResult.data||[])
    if(!teamResult.error)setOwnSeasonTeams((teamResult.data||[]).filter(row=>row.teams).map(row=>({...row.teams,member_role:row.member_role,team_function:row.team_function,og_permissions:row.og_permissions,specialist_only:row.specialist_only,specialist_weekdays:row.specialist_weekdays,specialist_from:row.specialist_from,specialist_until:row.specialist_until,specialist_event_ids:row.specialist_event_ids})))
    if (profileResult.error) setMessage(`Profiel kon niet worden geladen: ${profileResult.error.message}`)
    else setProfile(profileResult.data)
    if (teamResult.error) setMessage(`Teamgegevens konden niet worden geladen: ${teamResult.error.message}`)
    else setTeams((teamResult.data ?? []).filter(row => row.teams && row.teams.is_active !== false && row.teams.seasons?.is_active !== false).map(row => ({ ...row.teams, member_role:row.member_role,team_function:row.team_function,og_permissions:row.og_permissions,specialist_only:row.specialist_only,specialist_weekdays:row.specialist_weekdays,specialist_from:row.specialist_from,specialist_until:row.specialist_until,specialist_event_ids:row.specialist_event_ids })))
    if (calendarResult.error) { setMessage(`Agendakoppeling kon niet worden geladen: ${calendarResult.error.message}`); setCalendarConnection(null) }
    else setCalendarConnection(calendarResult.data)

    // Alleen recente + toekomstige activiteiten voor Home. Volledige historie volgt pas
    // wanneer een tab die nodig heeft wordt geopend.
    const since = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000).toISOString()
    const eventResult = await timedQuery('BOOT recent events', supabase.from('events').select('*').gte('start_at', since).order('start_at', { ascending: true }))
    const eventIds = (eventResult.data || []).map(row => row.id).filter(id => id != null)
    const [eventTeamsResult, eventParticipantsResult] = eventIds.length ? await Promise.all([
      timedQuery('BOOT event teams', supabase.from('event_teams').select('event_id,team_id,teams(id,name,sport,season_id,is_active,seasons(name,is_active))').in('event_id', eventIds)),
      timedQuery('BOOT event participants', supabase.from('event_participants').select('event_id,profile_id').in('event_id', eventIds))
    ]) : [{ data: [], error: null }, { data: [], error: null }]

    if (eventResult.error) setMessage(`Activiteiten konden niet worden geladen: ${eventResult.error.message}`)
    else {
      const teamLinks = eventTeamsResult.data ?? []
      const participantLinks = eventParticipantsResult.data ?? []
      setEventTeamLinks(teamLinks)
      setEventParticipantLinks(participantLinks)
      const normalizedEvents = (eventResult.data ?? []).map(row => normalizeTrainingEvent(row, teamLinks, participantLinks))
      setTrainingEvents(normalizedEvents.filter(event => event.type === 'training'))
      setCalendarEvents(normalizedEvents.filter(event => event.type === 'game'))
    }

    setSwingAccess(profileResult.data?.role === 'admin' ? 'admin' : null)
    setLoading(false)
    const bootElapsed = Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - bootStarted)
    console.info(`[MIJN OG PERF] BOOT TOTAL: ${bootElapsed} ms`)

    // Home-data mag na de eerste render binnenkomen en blokkeert de app niet.
    window.setTimeout(() => { ensureDataForTab('Home', userId) }, 0)

    // FOYS controleert nog steeds licht op de achtergrond, maar nooit in de boot-critical path.
    window.setTimeout(() => { maybeAutoSyncFoys(accessToken) }, 1200)
  }

  async function loadFullEvents() {
    if (fullEventsLoadedRef.current) return
    const eventResult = await timedQuery('LAZY full events', supabase.from('events').select('*').order('start_at', { ascending: true }))
    if (eventResult.error) return
    const eventIds = (eventResult.data || []).map(row => row.id).filter(id => id != null)
    const [eventTeamsResult, eventParticipantsResult] = eventIds.length ? await Promise.all([
      timedQuery('LAZY full event teams', supabase.from('event_teams').select('event_id,team_id,teams(id,name,sport,season_id,is_active,seasons(name,is_active))').in('event_id', eventIds)),
      timedQuery('LAZY full event participants', supabase.from('event_participants').select('event_id,profile_id').in('event_id', eventIds))
    ]) : [{ data: [], error: null }, { data: [], error: null }]
    const teamLinks = eventTeamsResult.data ?? []
    const participantLinks = eventParticipantsResult.data ?? []
    setEventTeamLinks(teamLinks)
    setEventParticipantLinks(participantLinks)
    const normalizedEvents = (eventResult.data ?? []).map(row => normalizeTrainingEvent(row, teamLinks, participantLinks))
    setTrainingEvents(normalizedEvents.filter(event => event.type === 'training'))
    setCalendarEvents(normalizedEvents.filter(event => event.type === 'game'))
    fullEventsLoadedRef.current = true
  }

  async function ensureData(key, userId = session?.user?.id, force = false) {
    if (!userId) return null
    const pending = loadingDataRef.current.get(key)
    if (pending) {
      if (!force) return pending
      await pending
      return ensureData(key,userId,true)
    }
    if (!force && loadedDataRef.current.has(key)) return null
    if (force) loadedDataRef.current.delete(key)
    const task = (async()=>{
    let result = null
    try {
      switch (key) {
        case 'attendance': result = await timedQuery('LAZY attendance', supabase.from('attendance').select('*')); if (!result.error) setAttendance(result.data ?? []); break
        case 'profiles': result = await timedQuery('LAZY profiles', supabase.from('profiles').select('id, first_name, last_name, jersey_number, role, avatar_url, primary_position, secondary_positions, throws_hand, bats_side, is_placeholder')); if (!result.error) setVisibleProfiles(result.data ?? []); break
        case 'memberships': result = await timedQuery('LAZY memberships', supabase.from('team_members').select('id,team_id,profile_id,member_role,team_function,specialist_only,specialist_weekdays,specialist_from,specialist_until,specialist_event_ids')); if (!result.error) setAllMemberships(result.data ?? []); break
        case 'locations': result = await timedQuery('LAZY locations', supabase.from('club_locations').select('*').eq('is_active', true).order('name')); if (!result.error) setClubLocations(result.data ?? []); break
        case 'transportEvents': result = await timedQuery('LAZY transport events', supabase.from('transport_events').select('*')); if (!result.error) setTransportEvents(result.data ?? []); break
        case 'transportResponses': result = await timedQuery('LAZY transport responses', supabase.from('transport_responses').select('*')); if (!result.error) setTransportResponses(result.data ?? []); break
        case 'messages': result = await timedQuery('LAZY team messages', supabase.from('team_messages').select('*').order('created_at', { ascending: false }).limit(50)); if (!result.error) setTeamMessages(result.data ?? []); break
        case 'gameAttendance': result = await timedQuery('LAZY game attendance', supabase.from('game_attendance').select('*')); if (!result.error) setGameAttendance(result.data ?? []); break
        case 'playerRequests': result = await timedQuery('LAZY player requests', supabase.from('player_requests_safe').select('*').order('created_at', { ascending: false })); if (!result.error) setPlayerRequests(result.data ?? []); break
        case 'playerCandidates': result = await timedQuery('LAZY request candidates', supabase.from('player_request_candidates').select('*')); if (!result.error) setPlayerRequestCandidates(result.data ?? []); break
        case 'pushSubscriptions': result = await timedQuery('LAZY push subscriptions', supabase.from('push_subscriptions').select('profile_id,enabled').eq('enabled', true)); if (!result.error) setPushSubscriptions(result.data ?? []); break
        case 'gameStats': result = await timedQuery('LAZY game stats', supabase.from('player_game_stats').select('*,teams(id,name,sport,season_id,is_active,seasons(name,is_active))').order('game_date', { ascending: true })); if (!result.error) setPlayerGameStats(result.data ?? []); break
        case 'measurements': result = await timedQuery('LAZY measurements', supabase.from('player_measurements').select('*').order('measured_at', { ascending: true })); if (!result.error) setPlayerMeasurements(result.data ?? []); break
        case 'cards': result = await timedQuery('LAZY player cards', supabase.from('player_cards').select('*').order('sort_order', { ascending: true })); if (!result.error) setPlayerCards(result.data ?? []); break
        case 'cardMetrics': result = await timedQuery('LAZY card metrics', supabase.from('player_card_metrics').select('*').order('sort_order', { ascending: true })); if (!result.error) setPlayerCardMetrics(result.data ?? []); break
        case 'pitchingStats': result = await timedQuery('LAZY pitching stats', supabase.from('player_pitching_stats').select('*,teams(id,name,sport,season_id,is_active,seasons(name,is_active))').order('game_date', { ascending: true })); if (!result.error) setPlayerPitchingStats(result.data ?? []); break
        case 'highlights': result = await timedQuery('LAZY highlights', supabase.from('game_highlights').select('*').order('updated_at', { ascending: false })); if (!result.error) setGameHighlights(result.data ?? []); break
        case 'competitions': result = await timedQuery('LAZY competitions', supabase.from('competitions').select('*').eq('is_active', true).order('season_year', { ascending: false }).order('name')); if (!result.error) setCompetitions(result.data ?? []); break
        case 'swingAccess': result = await timedQuery('LAZY swing access', supabase.from('swing_analyzer_permissions').select('access_level').eq('profile_id', userId).maybeSingle()); if (!result.error) setSwingAccess(profile?.role === 'admin' ? 'admin' : result.data?.access_level || null); break
      }
      if (result && !result.error) loadedDataRef.current.add(key)
      return result
    } finally {
      loadingDataRef.current.delete(key)
    }
    })()
    loadingDataRef.current.set(key,task)
    return task
  }

  async function ensureDataForTab(tab, userId = session?.user?.id) {
    if (!userId) return
    const tabStarted = typeof performance !== 'undefined' ? performance.now() : Date.now()
    const keysByTab = {
      Home: ['attendance','gameAttendance','messages','transportEvents','transportResponses','playerRequests','playerCandidates','pushSubscriptions'],
      Agenda: ['attendance','gameAttendance','profiles','memberships','locations','transportEvents','transportResponses','playerRequests','playerCandidates','gameStats','highlights','competitions'],
      Stats: ['attendance','gameAttendance','gameStats','measurements','competitions'],
      Beheer: ['attendance','gameAttendance','profiles','memberships','locations','transportEvents','transportResponses','messages','playerRequests','playerCandidates','pushSubscriptions','gameStats','measurements','cards','cardMetrics','pitchingStats','highlights','competitions','swingAccess'],
      Coach: ['attendance','gameAttendance','profiles','memberships','locations','transportEvents','transportResponses','messages','playerRequests','playerCandidates','pushSubscriptions','gameStats','measurements','cards','cardMetrics','pitchingStats','highlights','competitions','swingAccess'],
      Team: ['attendance','gameAttendance','gameStats','measurements','cards','cardMetrics','pitchingStats','competitions'],
      Meer: ['attendance','gameAttendance','memberships','gameStats','measurements','cards','cardMetrics','pitchingStats','competitions']
    }
    if (tab !== 'Home') await loadFullEvents()
    await Promise.all((keysByTab[tab] || []).map(key => ensureData(key, userId, ['attendance','gameAttendance','competitions'].includes(key))))
    const elapsed = Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - tabStarted)
    console.info(`[MIJN OG PERF] TAB ${tab} ready: ${elapsed} ms`)
  }

  async function refreshEventsOnly() {
    const since = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000).toISOString()
    const eventQuery = fullEventsLoadedRef.current
      ? supabase.from('events').select('*').order('start_at', { ascending: true })
      : supabase.from('events').select('*').gte('start_at', since).order('start_at', { ascending: true })
    const eventResult = await timedQuery(fullEventsLoadedRef.current ? 'REFRESH full events' : 'REFRESH recent events', eventQuery)
    if (eventResult.error) return
    const eventIds = (eventResult.data || []).map(row => row.id).filter(id => id != null)
    const [eventTeamsResult, eventParticipantsResult] = eventIds.length ? await Promise.all([
      timedQuery('REFRESH event teams', supabase.from('event_teams').select('event_id,team_id,teams(id,name,sport,season_id,is_active,seasons(name,is_active))').in('event_id', eventIds)),
      timedQuery('REFRESH event participants', supabase.from('event_participants').select('event_id,profile_id').in('event_id', eventIds))
    ]) : [{ data: [], error: null }, { data: [], error: null }]
    if (eventTeamsResult.error || eventParticipantsResult.error) return
    const teamLinks = eventTeamsResult.data ?? []
    const participantLinks = eventParticipantsResult.data ?? []
    setEventTeamLinks(teamLinks)
    setEventParticipantLinks(participantLinks)
    const normalizedEvents = (eventResult.data ?? []).map(row => normalizeTrainingEvent(row, teamLinks, participantLinks))
    setTrainingEvents(normalizedEvents.filter(event => event.type === 'training'))
    setCalendarEvents(normalizedEvents.filter(event => event.type === 'game'))
  }

  async function maybeAutoSyncFoys(accessToken = session?.access_token) {
    if (!accessToken || typeof window === 'undefined') return
    const successKey = 'mijnog:foys-central-sync:last-success'
    const attemptKey = 'mijnog:foys-central-sync:last-attempt'
    const lastSuccess = Number(window.localStorage.getItem(successKey) || 0)
    const lastAttempt = Number(window.localStorage.getItem(attemptKey) || 0)
    const successInterval = 60 * 60 * 1000
    const retryInterval = 10 * 60 * 1000
    if (Date.now() - lastSuccess < successInterval) return
    if (Date.now() - lastAttempt < retryInterval) return

    // FOYS is alleen een databron. De app blijft altijd uit onze eigen events-database lezen.
    // Een mislukte poging mag een volgende controle niet twee uur blokkeren.
    window.localStorage.setItem(attemptKey, String(Date.now()))
    const controller = new AbortController()
    const timeout = window.setTimeout(() => controller.abort(), 12000)
    try {
      const response = await fetch('/api/calendar?background=1', {
        headers: { Authorization: `Bearer ${accessToken}` },
        cache: 'no-store',
        signal: controller.signal
      })
      if (!response.ok) return
      const payload = await response.json()
      window.localStorage.setItem(successKey, String(Date.now()))
      if (Number(payload.synced || 0) > 0) await refreshEventsOnly()
    } catch (_) {
      // FOYS mag de app nooit blokkeren. Na 10 minuten mag automatisch opnieuw geprobeerd worden.
    } finally {
      window.clearTimeout(timeout)
    }
  }

  async function refreshCompetitions() {
    const result=await ensureData('competitions',session?.user?.id,true)
    if(result?.error){setMessage('Competitie opgeslagen, maar de lijst kon niet worden vernieuwd.');return false}return true
  }
  async function refreshAttendance() {
    const userId=session?.user?.id;if(!userId)return false
    const result=await Promise.all(['attendance','gameAttendance'].map(key=>ensureData(key,userId,true)))
    if(result.some(r=>r?.error)){setMessage('Aanwezigheid vernieuwen mislukt.');return false}
    return true
  }
  async function refreshAppData() {
    const userId=session?.user?.id
    if(!userId)return false
    const run=async()=>{
      const keys=new Set([...loadedDataRef.current,...loadingDataRef.current.keys(),'attendance','gameAttendance','competitions'])
      const hadFullEvents=fullEventsLoadedRef.current
      await loadUserData(userId,session.access_token)
      if(hadFullEvents){fullEventsLoadedRef.current=false;await loadFullEvents()}
      const results=await Promise.all([...keys].map(key=>ensureData(key,userId,true)))
      if(results.some(r=>r?.error)){setMessage('Wijziging opgeslagen, maar gegevens vernieuwen mislukt. Vernieuw de app.');return false}
      return true
    }
    const next=refreshQueueRef.current.catch(()=>{}).then(run)
    refreshQueueRef.current=next
    try{return await next}catch(e){setMessage('Gegevens vernieuwen mislukt: '+(e.message||'Onbekende fout'));return false}
  }

  function navigate(tab) {
    setActiveTab(tab)
    requestAnimationFrame(() => window.scrollTo({ top: 0, left: 0, behavior: 'auto' }))
  }

  async function loadCalendar(accessToken = session?.access_token) {
    if (!accessToken) return false
    setCalendarState({ loading: true, error: '' })
    try {
      const response = await fetch('/api/calendar', { headers: { Authorization: `Bearer ${accessToken}` }, cache: 'no-store' })
      const payload = await response.json()
      if (!response.ok) throw new Error(payload.error || 'FOYS kon niet worden gesynchroniseerd.')
      setCalendarState({ loading: false, error: '' })
      return true
    } catch (error) {
      setCalendarState({ loading: false, error: error.message })
      return false
    }
  }

  const visibleTrainingEvents = useMemo(() => trainingEvents.filter(event => {
    if (event.audienceMode !== 'selected') return true
    if (profile?.role === 'admin' || event.guestProfileIds?.includes(session?.user?.id)) return true
    const eventTeamIds = new Set((event.teamIds || [event.teamId]).map(Number))
    return teams.some(team => eventTeamIds.has(Number(team.id))&&(team.specialist_only?specialistAssigned(team,event):team.member_role==='coach'||team.member_role==='staff'))
  }), [trainingEvents, profile?.role, session?.user?.id, teams])
  // Persoonlijke agenda (Home + Agenda): alleen activiteiten van eigen teams.
  // Coach/Stats/Team krijgen nog steeds de volledige lijsten en filteren zelf per team.
  const allEvents = useMemo(() => [...calendarEvents, ...visibleTrainingEvents]
    .filter(event => isOwnEvent(event, teams, session?.user?.id)&&(!teams.some(t=>t.specialist_only)||event.guestProfileIds?.includes(session?.user?.id)||teams.some(t=>eventTeamMatches(event,[t]).length&&visibleToTeam(t,event))))
    .sort((a,b) => new Date(a.start)-new Date(b.start)), [calendarEvents, visibleTrainingEvents, teams, session?.user?.id])
  const ownAttendance = useMemo(() => Object.fromEntries(attendance.filter(row => row.profile_id === session?.user?.id).map(row => [String(row.event_id), row])), [attendance, session?.user?.id])
  const ownGameAttendance = useMemo(() => Object.fromEntries(gameAttendance.filter(row => row.profile_id === session?.user?.id).map(row => [String(row.event_key), row])), [gameAttendance, session?.user?.id])

  function attendanceTeamIdForGame(event) {
    const availableTeamIds=new Set(teams.map(team=>Number(team.id)).filter(Number.isFinite))
    const explicitIds=(event?.teamIds?.length ? event.teamIds : (event?.teamId != null ? [event.teamId] : []))
      .map(Number).filter(id=>Number.isFinite(id)&&availableTeamIds.has(id))
    if (explicitIds.length===1) return explicitIds[0]
    if (explicitIds.length>1) return null
    const matched=eventTeamMatches(event,teams).map(Number).filter(Number.isFinite)
    if (matched.length===1) return matched[0]
    return null
  }

  async function setAttendanceStatus(event, status) {
    if (new Date(event.end || event.start).getTime() < Date.now()) {
      setMessage('Deze activiteit is afgelopen. Alleen een coach kan de aanwezigheid nog aanpassen.')
      return
    }
    if (status === 'absent') { setAbsenceReason(''); setAbsenceEvent(event); return }
    setAttendanceBusy(true); setMessage('')
    let error=null
    if(event.type==='game'){
      const teamId=attendanceTeamIdForGame(event)
      if(!teamId){setAttendanceBusy(false);setMessage('Aanwezigheid opslaan mislukt: team kon niet worden bepaald.');return}
      const result=await supabase.from('game_attendance').upsert({event_key:eventTransportKey(event),team_id:teamId,profile_id:session.user.id,event_title:event.title||'Wedstrijd',event_start:event.start,status,note:null,updated_at:new Date().toISOString()},{onConflict:'event_key,profile_id'})
      error=result.error
    }else{
      const result=await supabase.from('attendance').upsert({ event_id: event.id, profile_id: session.user.id, status, note: null, updated_at: new Date().toISOString() }, { onConflict: 'event_id,profile_id' })
      error=result.error
    }
    setAttendanceBusy(false)
    if (error) setMessage(`Aanwezigheid opslaan mislukt: ${error.message}`)
    else await refreshAttendance()
  }

  async function confirmAbsence() {
    if (!absenceReason.trim()) return setMessage('Geef een reden voor je afmelding.')
    if (new Date(absenceEvent?.end || absenceEvent?.start).getTime() < Date.now()) {
      setAbsenceEvent(null); setAbsenceReason('')
      return setMessage('Deze activiteit is afgelopen. Alleen een coach kan de aanwezigheid nog aanpassen.')
    }
    setAttendanceBusy(true); setMessage('')
    let error=null
    if(absenceEvent?.type==='game'){
      const teamId=attendanceTeamIdForGame(absenceEvent)
      if(!teamId){setAttendanceBusy(false);return setMessage('Afmelden mislukt: team kon niet worden bepaald.')}
      const result=await supabase.from('game_attendance').upsert({event_key:eventTransportKey(absenceEvent),team_id:teamId,profile_id:session.user.id,event_title:absenceEvent.title||'Wedstrijd',event_start:absenceEvent.start,status:'absent',note:absenceReason.trim(),updated_at:new Date().toISOString()},{onConflict:'event_key,profile_id'})
      error=result.error
    }else{
      const result=await supabase.from('attendance').upsert({ event_id: absenceEvent.id, profile_id: session.user.id, status: 'absent', note: absenceReason.trim(), updated_at: new Date().toISOString() }, { onConflict: 'event_id,profile_id' })
      error=result.error
    }
    setAttendanceBusy(false)
    if (error) setMessage(`Afmelden mislukt: ${error.message}`)
    else { setAbsenceEvent(null); setAbsenceReason(''); await refreshAttendance() }
  }

  if (!authReady) return <main className="center"><div className="loader">Mijn OG laden…</div></main>
  if (recoveryMode) return <PasswordRecovery onDone={() => setRecoveryMode(false)} />
  if (inviteMode && session) return <InviteSetup onDone={() => { if (typeof window !== 'undefined') window.history.replaceState({}, '', window.location.pathname); setInviteMode(false) }} />
  if (!session) return <Login onMessage={setMessage} message={message} />

  const title = appTitle(teams, headerTeam, profile?.role === 'admin')

  return (
    <main className="app-shell og-shell">
      <header className="topbar og-topbar">
        <div className="brand-lockup"><img className="brand-logo" src="/og-logo.png" alt="Onze Gezellen" /><span className="brand-name">{title}</span></div>
        <button className="icon-button notification-bell" aria-label="Meldingen" title="Meldingen" onClick={() => setNotificationsOpen(true)}><Icon name="bell" />{teamMessages.length>0 && <span className="bell-dot" />}</button>
      </header>
      <section className={`content og-content og-tab-${activeTab.toLowerCase()}`}>
        {message && <div className="notice">{message}</div>}
        {loading && <div className="subtle-loading">Gegevens bijwerken…</div>}
        <StaffInvitations session={session} events={trainingEvents} onChanged={refreshAppData} />
        {activeTab === 'Home' && <Dashboard session={session} profile={profile} teams={teams} events={allEvents} messages={teamMessages} playerRequests={playerRequests} playerCandidates={playerRequestCandidates} pushSubscriptions={pushSubscriptions} onRefresh={refreshAppData} transportEvents={transportEvents} transportResponses={transportResponses} calendarConnection={calendarConnection} calendarState={calendarState} ownAttendance={ownAttendance} ownGameAttendance={ownGameAttendance} onAttendance={setAttendanceStatus} attendanceBusy={attendanceBusy} onAgenda={() => navigate('Agenda')} onTeam={team => { setHeaderTeam(team); navigate('Team') }} onMore={() => navigate('Meer')} />}
        {activeTab === 'Agenda' && <Agenda events={allEvents} connection={calendarConnection} competitions={competitions} gameHighlights={gameHighlights} gameStats={playerGameStats} gameAttendance={gameAttendance} ownGameAttendance={ownGameAttendance} playerRequests={playerRequests} playerCandidates={playerRequestCandidates} transportEvents={transportEvents} transportResponses={transportResponses} clubLocations={clubLocations} state={calendarState} profile={profile} teams={teams} attendance={attendance} visibleProfiles={visibleProfiles} memberships={allMemberships} ownAttendance={ownAttendance} onAttendance={setAttendanceStatus} attendanceBusy={attendanceBusy} onRefresh={refreshAppData} onRefreshAttendance={refreshAttendance} onRefreshCompetitions={refreshCompetitions} onGoMore={() => navigate('Meer')} />}
        {activeTab === 'Stats' && <Stats clubSeasons={clubSeasons} seasonTeams={ownSeasonTeams} profile={profile} teams={teams} competitions={competitions} attendance={attendance} gameAttendance={gameAttendance} trainingEvents={visibleTrainingEvents} calendarEvents={calendarEvents} gameStats={playerGameStats} measurements={playerMeasurements} pitchingStats={playerPitchingStats} playerCards={playerCards} playerCardMetrics={playerCardMetrics} memberships={allMemberships} onPrepareProfile={()=>Promise.all(['memberships','cards','cardMetrics','pitchingStats'].map(key=>ensureData(key)))} onSaved={refreshAppData} />}
        {activeTab === 'Beheer' && hasOperations && <CoachDashboard delegated onSelectedTeamChange={setHeaderTeam} clubSeasons={clubSeasons} session={session} competitions={competitions} profile={profile} teams={teams.filter(t=>t.member_role!=='coach')} gameStats={playerGameStats} measurements={playerMeasurements} pitchingStats={playerPitchingStats} playerCards={playerCards} playerCardMetrics={playerCardMetrics} trainingEvents={trainingEvents} calendarEvents={calendarEvents} attendance={attendance} gameAttendance={gameAttendance} ownGameAttendance={ownGameAttendance} profiles={visibleProfiles} memberships={allMemberships} messages={teamMessages} playerRequests={playerRequests} playerCandidates={playerRequestCandidates} pushSubscriptions={pushSubscriptions} ownAttendance={ownAttendance} onAttendance={setAttendanceStatus} attendanceBusy={attendanceBusy} clubLocations={clubLocations} transportEvents={transportEvents} transportResponses={transportResponses} onRefresh={refreshAppData} onRefreshAttendance={refreshAttendance} onRefreshCompetitions={refreshCompetitions} onMessage={setMessage} swingAccess={swingAccess} />}
        {activeTab === 'Coach' && isCoachUser && <CoachDashboard onSelectedTeamChange={setHeaderTeam} clubSeasons={clubSeasons} session={session} competitions={competitions} profile={profile} teams={teams} gameStats={playerGameStats} measurements={playerMeasurements} pitchingStats={playerPitchingStats} playerCards={playerCards} playerCardMetrics={playerCardMetrics} trainingEvents={trainingEvents} calendarEvents={calendarEvents} attendance={attendance} gameAttendance={gameAttendance} ownGameAttendance={ownGameAttendance} profiles={visibleProfiles} memberships={allMemberships} messages={teamMessages} playerRequests={playerRequests} playerCandidates={playerRequestCandidates} pushSubscriptions={pushSubscriptions} ownAttendance={ownAttendance} onAttendance={setAttendanceStatus} attendanceBusy={attendanceBusy} clubLocations={clubLocations} transportEvents={transportEvents} transportResponses={transportResponses} onRefresh={refreshAppData} onRefreshAttendance={refreshAttendance} onRefreshCompetitions={refreshCompetitions} onMessage={setMessage} swingAccess={swingAccess} />}
        {activeTab === 'Team' && <Team onSelectedTeamChange={setHeaderTeam} clubSeasons={clubSeasons} session={session} competitions={competitions} profile={profile} teams={teams} profiles={visibleProfiles} memberships={allMemberships} gameStats={playerGameStats} measurements={playerMeasurements} pitchingStats={playerPitchingStats} playerCards={playerCards} playerCardMetrics={playerCardMetrics} attendance={attendance} gameAttendance={gameAttendance} trainingEvents={trainingEvents} calendarEvents={calendarEvents} onSaved={refreshAppData} onMessage={setMessage} />}
        {activeTab === 'Meer' && <More session={session} competitions={competitions} profile={profile} teams={teams} calendar={calendarConnection} attendance={attendance} gameAttendance={gameAttendance} trainingEvents={trainingEvents} calendarEvents={calendarEvents} memberships={allMemberships} gameStats={playerGameStats} measurements={playerMeasurements} pitchingStats={playerPitchingStats} playerCards={playerCards} playerCardMetrics={playerCardMetrics} onSaved={refreshAppData} onMessage={setMessage} />}
      </section>
      <nav className="bottom-nav og-nav" style={{'--nav-columns':navTabs.length}} aria-label="Hoofdnavigatie"><span className="og-nav-heading">Mijn OG</span>{navTabs.map(tab => <button type="button" key={tab} className={activeTab === tab ? 'nav-item active' : 'nav-item'} aria-current={activeTab===tab?'page':undefined} onClick={() => navigate(tab)}><Icon name={iconNameForTab(tab)} /><small>{tab==='Meer'?'Profiel':tab}</small></button>)}{profile?.role==='admin'&&<a href="/boxscore" className="nav-item og-desktop-only"><Icon name="stats"/><small>Scouting</small></a>}</nav>
      {notificationsOpen && <NotificationInbox messages={teamMessages} teams={teams} onClose={() => setNotificationsOpen(false)} />}
      {absenceEvent && <AbsenceModal event={absenceEvent} reason={absenceReason} setReason={setAbsenceReason} busy={attendanceBusy} onCancel={() => { setAbsenceEvent(null); setAbsenceReason(''); setMessage('') }} onConfirm={confirmAbsence} />}
    </main>
  )
}
