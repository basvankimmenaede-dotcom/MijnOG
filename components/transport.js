'use client'

import { useEffect, useState } from 'react'
import { eventTeamMatches, eventTransportKey, getTransportSummary, inferTransportTeam } from '../lib/events'
import { formatTravelMinutes, googleMapsRouteUrl } from '../lib/format'
import { personName } from '../lib/people'
import { supabase } from '../lib/supabase'
import { Icon } from './ui'

export function TransportInlineStatus({ transportEvent, responses }) {
  const summary = getTransportSummary(transportEvent, responses)
  return <div className={`transport-inline ${summary.shortage > 0 ? 'shortage' : 'ok'}`}><Icon name="car"/><strong>{summary.shortage > 0 ? `${summary.shortage} PLEKKEN NODIG` : (summary.passengers || summary.seats ? 'VERVOER GEREGELD' : 'VERVOER')}</strong></div>
}

export function LocationTravelCard({ location, fallbackDestination }) {
  if (!location && !fallbackDestination) return null
  return <div className="location-travel-card"><div><Icon name="pin"/><span><strong>{location?.name || 'Locatie'}</strong><small>{location?.address || fallbackDestination}</small>{location?.travel_minutes != null && <small>± {formatTravelMinutes(location.travel_minutes)} vanaf Onze Gezellen</small>}</span></div><a className="mini-action" href={googleMapsRouteUrl(location, fallbackDestination)} target="_blank" rel="noreferrer">Route</a></div>
}

export function TransportModal({ event, profile, teams, profiles, memberships, transportEvent, responses, onChanged, onClose }) {
  const key = eventTransportKey(event)
  const inferredTeam = inferTransportTeam(event, teams)
  const [config, setConfig] = useState(transportEvent)
  const [setupError, setSetupError] = useState('')
  const [busy, setBusy] = useState(false)
  const ownResponse = responses.find(row => row.event_key === key && row.profile_id === profile.id)
  const [mode, setMode] = useState(ownResponse?.mode || '')
  const [seats, setSeats] = useState(ownResponse?.seats_available || 3)
  const [note, setNote] = useState(ownResponse?.note || '')

  useEffect(() => {
    let cancelled = false
    async function ensureTransportEvent() {
      if (config || !inferredTeam?.id) return
      const payload = { event_key:key, title:event.title, starts_at:event.start, team_id:Number(inferredTeam.id), location_id:null, created_by:profile.id, updated_at:new Date().toISOString() }
      const { data, error } = await supabase.from('transport_events').upsert(payload, { onConflict:'event_key' }).select('*').single()
      if (cancelled) return
      if (error) setSetupError('Vervoer kon niet automatisch worden geopend. Voer eerst de v2.7.3 Supabase-update uit.')
      else { setConfig(data); await onChanged?.() }
    }
    ensureTransportEvent()
    return () => { cancelled = true }
  }, [config, inferredTeam?.id, key])

  // Wedstrijden gebruiken de FOYS/team-match als bron van waarheid. Een oude
  // transport_events.team_id mag nooit spelers van een ander team meenemen.
  const matchedTeamIds = event.type === 'game' ? eventTeamMatches(event, teams) : []
  const matchedTeam = matchedTeamIds.length === 1 ? teams.find(team => Number(team.id) === Number(matchedTeamIds[0])) : null
  const teamId = matchedTeam?.id || config?.team_id || inferredTeam?.id
  const teamMemberships = teamId ? memberships.filter(row => String(row.team_id) === String(teamId)) : []
  const eligibleIds = new Set(teamMemberships.filter(row => row.member_role === 'player').map(row => row.profile_id))
  const eventResponses = responses.filter(row => row.event_key === key && eligibleIds.has(row.profile_id))
  const summary = getTransportSummary(config, eventResponses)
  const responseIds = new Set(eventResponses.map(row => row.profile_id))
  const noResponseIds = [...eligibleIds].filter(id => !responseIds.has(id))

  useEffect(() => {
    if (!config?.id || !matchedTeam?.id || Number(config.team_id) === Number(matchedTeam.id)) return
    let cancelled = false
    async function repairTransportTeam() {
      const { data, error } = await supabase.from('transport_events').update({ team_id:Number(matchedTeam.id), updated_at:new Date().toISOString() }).eq('id',config.id).select('*').single()
      if (!cancelled && !error && data) { setConfig(data); await onChanged?.() }
    }
    repairTransportTeam()
    return () => { cancelled = true }
  }, [config?.id, config?.team_id, matchedTeam?.id])

  async function saveResponse(nextMode=mode) {
    if (!config || !nextMode || !eligibleIds.has(profile.id)) return
    setBusy(true)
    const payload = { event_key:key, profile_id:profile.id, mode:nextMode, seats_available:nextMode === 'driver' ? Number(seats || 0) : 0, note:note.trim() || null, updated_at:new Date().toISOString() }
    const { error } = await supabase.from('transport_responses').upsert(payload, { onConflict:'event_key,profile_id' })
    setBusy(false)
    if (!error) { setMode(nextMode); await onChanged?.() }
  }

  const hasTransportData=summary.passengers>0||summary.seats>0
  return <div className="transport-modal-layer" onMouseDown={e => { if(e.target===e.currentTarget) onClose() }}><section className="transport-modal" role="dialog" aria-modal="true"><header className="detail-modal-header"><div><p className="eyebrow orange">VERVOER</p><h2>{event.title}</h2></div><button className="sheet-icon-button" onClick={onClose}><Icon name="close"/></button></header><div className="transport-modal-body">{event.location && <LocationTravelCard location={null} fallbackDestination={event.location}/>} {setupError ? <div className="transport-alert shortage"><strong>{setupError}</strong></div> : !config ? <div className="admin-empty spacious">Vervoer laden…</div> : <><div className={`transport-alert ${summary.shortage > 0 ? 'shortage' : 'ok'}`}><strong>{summary.shortage>0?`${summary.shortage} ${summary.shortage===1?'plaats':'plaatsen'} tekort`:hasTransportData?'Vervoer geregeld':'Nog geen aanmeldingen'}</strong><span>{summary.passengers} meerijder{summary.passengers===1?'':'s'} · {summary.seats} beschikbare {summary.seats===1?'plaats':'plaatsen'}{summary.surplus>0?` · ${summary.surplus} vrij`:''}</span></div><div className="transport-choice"><h3>Vervoerskeuze</h3><button className={mode==='driver'?'active':''} onClick={() => setMode('driver')}><Icon name="car"/> Bestuurder</button><button className={mode==='passenger'?'active':''} onClick={() => saveResponse('passenger')}>Meerijden</button><button className={mode==='self'?'active':''} onClick={() => saveResponse('self')}>Zelf rijden</button></div>{mode==='driver' && <div className="driver-form"><label>Aantal plaatsen<div className="seat-stepper"><button type="button" onClick={() => setSeats(Math.max(0,Number(seats)-1))} aria-label="Plaats minder">−</button><strong>{seats}</strong><button type="button" onClick={() => setSeats(Math.min(20,Number(seats)+1))} aria-label="Plaats meer">+</button></div></label><label>Toelichting<input value={note} onChange={e => setNote(e.target.value)} placeholder="Bijvoorbeeld vertreklocatie" /></label><button className="primary" onClick={() => saveResponse('driver')} disabled={busy}>{busy?'Opslaan…':'Opslaan'}</button></div>}<TransportPeopleOverview responses={eventResponses} profiles={profiles} noResponseIds={noResponseIds} showNoResponse={true}/></>}</div></section></div>
}

export function TransportPeopleOverview({ responses, profiles, noResponseIds, showNoResponse }) {
  const map = Object.fromEntries(profiles.map(p => [p.id,p]))
  const groups = { driver:[], passenger:[], self:[] }
  responses.forEach(row => groups[row.mode]?.push(row))
  return <div className="transport-people"><div><h3>Bestuurders</h3>{groups.driver.length ? groups.driver.map(row => <p key={row.profile_id}>{personName(map[row.profile_id])} · {row.seats_available} plekken{row.note ? ` · ${row.note}` : ''}</p>) : <p className="muted">Nog geen bestuurders.</p>}</div><div><h3>Meerijders</h3>{groups.passenger.length ? groups.passenger.map(row => <p key={row.profile_id}>{personName(map[row.profile_id])}</p>) : <p className="muted">Nog niemand.</p>}</div><div><h3>Eigen vervoer</h3>{groups.self.length ? groups.self.map(row => <p key={row.profile_id}>{personName(map[row.profile_id])}</p>) : <p className="muted">Nog niemand.</p>}</div>{showNoResponse && <div><h3>Nog geen reactie</h3>{noResponseIds.length ? noResponseIds.map(id => <p key={id}>{personName(map[id])}</p>) : <p className="muted">Iedereen heeft gereageerd.</p>}</div>}</div>
}
