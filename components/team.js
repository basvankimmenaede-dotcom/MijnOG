'use client'

import { DialogFocus } from './dialog-focus'

import { useEffect, useState } from 'react'
import { sortOgTeams } from '../lib/events'
import { capitalize } from '../lib/format'
import { compressImage } from '../lib/images'
import { cleanPosition, cleanPositions, personName, staffRoleLabel, teamDisplayName, translateRole } from '../lib/people'
import { supabase } from '../lib/supabase'
import { ImageCropModal } from './images'
import { PlayerProfileModal } from './player-profile'
import { EmptyState, Icon, ProfileAvatar, ScreenHeader, SectionTitle } from './ui'

export function Team({ session, profile, teams, clubSeasons=[], competitions = [], profiles, memberships, gameStats = [], measurements = [], pitchingStats = [], playerCards = [], playerCardMetrics = [], attendance = [], gameAttendance = [], trainingEvents = [], calendarEvents = [], onSaved, onMessage }) {
  const [selectedTeam, setSelectedTeam] = useState(null)
  const [directoryTeams, setDirectoryTeams] = useState([])
  const [cropRequest, setCropRequest] = useState(null)
  const [busy, setBusy] = useState(false)
  const [playerProfile, setPlayerProfile] = useState(null)
  const [publicTeamDirectory, setPublicTeamDirectory] = useState([])

  useEffect(() => {
    Promise.all([
      supabase.from('teams').select('id,name,sport,season_id,is_active,team_photo_url,seasons(name,is_active)').eq('is_active',true).order('sport').order('name'),
      supabase.rpc('get_public_team_directory')
    ]).then(([teamResult, directoryResult]) => {
      if (teamResult.error) onMessage(`Teams laden mislukt: ${teamResult.error.message}`)
      else setDirectoryTeams(sortOgTeams((teamResult.data||[]).filter(team => team.seasons?.is_active !== false)))
      if (directoryResult.error) onMessage(`Teamleden laden mislukt: ${directoryResult.error.message}`)
      else setPublicTeamDirectory(directoryResult.data || [])
    })
  }, [])

  const ownTeamIds = new Set(teams.map(team => Number(team.id)))
  const sortedOwnTeams = sortOgTeams(teams)
  const otherTeams = directoryTeams.filter(team => !ownTeamIds.has(Number(team.id)))

  const publicProfiles = publicTeamDirectory.map(row => ({
    id: row.profile_id,
    first_name: row.first_name,
    last_name: row.last_name,
    jersey_number: row.jersey_number,
    avatar_url: row.avatar_url,
    primary_position: cleanPosition(row.primary_position),
    secondary_positions: cleanPositions(row.secondary_positions || [])
  }))
  const profileMap = new Map(publicProfiles.map(person => [person.id, person]))
  profiles.forEach(person => profileMap.set(person.id, { ...(profileMap.get(person.id) || {}), ...person }))
  const teamProfileDirectory = [...profileMap.values()]

  const membershipMap = new Map()
  publicTeamDirectory.forEach(row => membershipMap.set(`public-${row.membership_id}`, {
    id: row.membership_id,
    team_id: row.team_id,
    profile_id: row.profile_id,
    member_role: row.member_role,
    team_function: row.team_function
  }))
  memberships.forEach(row => {
    const duplicateKey = [...membershipMap.entries()].find(([,existing]) =>
      Number(existing.team_id) === Number(row.team_id) &&
      existing.profile_id === row.profile_id &&
      existing.member_role === row.member_role
    )?.[0]
    if (duplicateKey) membershipMap.delete(duplicateKey)
    membershipMap.set(`full-${row.id}`, row)
  })
  const teamMembershipDirectory = [...membershipMap.values()]

  const membersForTeam = teamId => teamMembershipDirectory
    .filter(row => Number(row.team_id) === Number(teamId))
    .map(row => ({ ...row, person: teamProfileDirectory.find(person => person.id === row.profile_id) }))
    .filter(row => row.person)

  async function uploadTeamPhoto(team, file) {
    if (!file) return
    setBusy(true); onMessage('')
    try {
      const blob = file.type === 'image/webp' ? file : await compressImage(file, { maxWidth: 1400, maxHeight: 900, maxBytes: 300 * 1024, square: false })
      const path = `${team.id}/team.webp`
      const { error: uploadError } = await supabase.storage.from('team-images').upload(path, blob, { contentType: 'image/webp', upsert: true })
      if (uploadError) throw uploadError
      const { data } = supabase.storage.from('team-images').getPublicUrl(path)
      const url = `${data.publicUrl}?v=${Date.now()}`
      const { error } = await supabase.rpc('set_team_photo', { target_team_id: Number(team.id), new_url: url })
      if (error) throw error
      onMessage('Teamfoto opgeslagen ✓')
      setSelectedTeam(current => current ? { ...current, team_photo_url: url } : current)
      await onSaved()
    } catch (error) { onMessage(`Teamfoto uploaden mislukt: ${error.message}`) }
    setBusy(false)
  }

  async function uploadMemberAvatar(person, file) {
    if (!file || profile?.role !== 'admin') return
    setBusy(true); onMessage('')
    try {
      const blob = file.type === 'image/webp' ? file : await compressImage(file, { maxWidth: 512, maxHeight: 512, maxBytes: 100 * 1024, square: true })
      const path = `${person.id}/profile.webp`
      const { error: uploadError } = await supabase.storage.from('avatars').upload(path, blob, { contentType: 'image/webp', upsert: true })
      if (uploadError) throw uploadError
      const { data } = supabase.storage.from('avatars').getPublicUrl(path)
      const url = `${data.publicUrl}?v=${Date.now()}`
      const { error } = await supabase.rpc('set_profile_avatar', { target_profile_id: person.id, new_url: url })
      if (error) throw error
      onMessage(`Profielfoto van ${personName(person)} opgeslagen ✓`)
      await onSaved()
    } catch (error) { onMessage(`Profielfoto uploaden mislukt: ${error.message}`) }
    setBusy(false)
  }

  return <section className="og-team-page">
    <ScreenHeader title="Team" />
    <SectionTitle title={teams.length === 1 ? 'Mijn team' : 'Mijn teams'} />
    {sortedOwnTeams.length ? <div className="team-grid">{sortedOwnTeams.map(team => <button className="team-card clickable-team" key={team.id} onClick={() => setSelectedTeam(team)}>
      <TeamThumb team={team} />
      <div><h2>{team.name}</h2><p>{capitalize(team.sport)} · {translateRole(team.member_role)}</p><small>Bekijk team</small></div>
      <Icon name="chevron" />
    </button>)}</div> : <EmptyState icon="team" title="Nog geen team gekoppeld" text="Een beheerder kan jouw account aan het juiste team koppelen." />}
    <SectionTitle title="Andere OG-teams" />
    {otherTeams.length ? <div className="team-grid other-team-grid">{otherTeams.map(team => <button className="team-card clickable-team" key={team.id} onClick={() => setSelectedTeam(team)}>
      <TeamThumb team={team} />
      <div><h2>{team.name}</h2><p>{capitalize(team.sport)}</p><small>Bekijk team</small></div>
      <Icon name="chevron" />
    </button>)}</div> : <p className="muted coach-empty-line">Geen andere actieve OG-teams gevonden.</p>}
    {cropRequest && <ImageCropModal file={cropRequest.file} shape={cropRequest.kind==='avatar'?'circle':'wide'} onClose={() => setCropRequest(null)} onSave={async blob => { const request=cropRequest; setCropRequest(null); if(request.kind==='avatar') await uploadMemberAvatar(request.person,blob); else await uploadTeamPhoto(request.team,blob) }} />}
    {selectedTeam && <TeamModal team={selectedTeam} currentProfile={profile} currentMembership={teams.find(t => Number(t.id)===Number(selectedTeam.id))} members={membersForTeam(selectedTeam.id)} busy={busy} onTeamPhoto={(team,file) => setCropRequest({ kind:'team', team, file })} onAvatar={(person,file) => setCropRequest({ kind:'avatar', person, file })} onPerson={person => setPlayerProfile({ person, team:selectedTeam })} onClose={() => setSelectedTeam(null)} />}
    {playerProfile && <PlayerProfileModal clubSeasons={clubSeasons} person={playerProfile.person} competitions={competitions} teams={directoryTeams} team={playerProfile.team} viewerProfile={profile} viewerMembership={teams.find(t=>Number(t.id)===Number(playerProfile.team.id))} attendance={attendance} gameAttendance={gameAttendance} trainingEvents={trainingEvents} calendarEvents={calendarEvents} gameStats={gameStats} measurements={measurements} pitchingStats={pitchingStats} playerCards={playerCards} playerCardMetrics={playerCardMetrics} memberships={memberships} onChanged={onSaved} onClose={()=>setPlayerProfile(null)} />}
  </section>
}

export function TeamThumb({ team }) {
  return team?.team_photo_url ? <img className="team-thumb-image" src={team.team_photo_url} alt={`Teamfoto ${team.name}`} /> : <span className="soft-icon large"><Icon name="team" /></span>
}

export function TeamPlayerMeta({ person }) {
  const number=person?.jersey_number ? `#${person.jersey_number}` : 'Geen rugnummer'
  const position=cleanPosition(person?.primary_position) || 'Geen positie'
  return <span className="player-number-position"><span className="jersey-number">{number}</span><span aria-hidden="true"> · </span><span className="player-position-code">{position}</span></span>
}

export function TeamModal({ team, currentProfile, currentMembership, members, busy, onTeamPhoto, onAvatar, onPerson, onClose }) {
  const players = members.filter(row => row.member_role === 'player')
  const coachOrder={head_coach:0,assistant_coach:1,pitching_trainer:2,catching_trainer:3}
  const coaches = members.filter(row => row.member_role === 'coach').sort((a,b)=>(coachOrder[a.team_function]??10)-(coachOrder[b.team_function]??10)||personName(a.person).localeCompare(personName(b.person),'nl'))
  const staff = members.filter(row => row.member_role === 'staff').sort((a,b)=>personName(a.person).localeCompare(personName(b.person),'nl'))
  const canEditTeamPhoto = currentProfile?.role === 'admin' || currentMembership?.member_role === 'coach'
  return <div className="modal-backdrop" onMouseDown={e => { if (e.target===e.currentTarget) onClose() }}>
    <section className="team-modal" role="dialog" aria-modal="true" aria-label={team.name}><DialogFocus onClose={onClose}/>
      <header className="team-modal-hero">
        {team.team_photo_url ? <img src={team.team_photo_url} alt={`Teamfoto ${team.name}`} /> : <div className="team-photo-placeholder"><Icon name="team" /><span>Nog geen teamfoto</span></div>}
        <button className="sheet-icon-button team-close" onClick={onClose}><Icon name="close" /></button>
        {canEditTeamPhoto && <label className="photo-upload-button team-photo-button">{busy ? 'Uploaden…' : 'Teamfoto aanpassen'}<input type="file" accept="image/*" disabled={busy} onChange={e => { const file=e.target.files?.[0]; if(file) onTeamPhoto(team,file); e.target.value='' }} /></label>}
      </header>
      <div className="team-modal-body">
        <div className="team-modal-title"><p className="eyebrow orange">{capitalize(team.sport)}</p><h2>{team.name}</h2></div>
        <TeamPeopleSection title="Coaches" rows={coaches} admin={currentProfile?.role==='admin'} busy={busy} onAvatar={onAvatar} />
        <TeamPeopleSection title="Speelsters" rows={players} admin={currentProfile?.role==='admin'} busy={busy} onAvatar={onAvatar} onPerson={onPerson} canOpenPerson={person => currentProfile?.role==='admin' || currentMembership?.member_role==='coach' || currentProfile?.id===person?.id} />
        <TeamPeopleSection title="Staff" rows={staff} admin={currentProfile?.role==='admin'} busy={busy} onAvatar={onAvatar} />
      </div>
    </section>
  </div>
}

export function TeamPeopleSection({ title, rows, admin, busy, onAvatar, onPerson, canOpenPerson }) {
  const displayRows = title === 'Speelsters' ? [...rows].sort((a,b) => {
    const an = Number.parseInt(a.person?.jersey_number,10)
    const bn = Number.parseInt(b.person?.jersey_number,10)
    const av = Number.isFinite(an) ? an : Number.MAX_SAFE_INTEGER
    const bv = Number.isFinite(bn) ? bn : Number.MAX_SAFE_INTEGER
    return av - bv || personName(a.person).localeCompare(personName(b.person),'nl')
  }) : rows
  return <section className="team-people-section"><div className="team-people-heading"><h3>{title}</h3><span>{displayRows.length}</span></div>
    {displayRows.length ? <div className="og-team-roster">{displayRows.map(row => { const openable=onPerson && canOpenPerson?.(row.person); return <article className={`og-team-member ${openable?'profile-openable':''}`} key={row.id} onClick={()=>openable&&onPerson(row.person)} role={openable?'button':undefined} tabIndex={openable?0:undefined} onKeyDown={e=>{if(openable&&e.target===e.currentTarget&&(e.key==='Enter'||e.key===' ')){e.preventDefault();onPerson(row.person)}}}>
      <div className="team-person-avatar-wrap"><ProfileAvatar person={row.person} size="small" />{admin && <label className="avatar-admin-edit" title="Profielfoto aanpassen" onClick={e=>e.stopPropagation()}><Icon name="edit" /><input type="file" accept="image/*" disabled={busy} onChange={e => { const file=e.target.files?.[0]; if(file) onAvatar(row.person,file); e.target.value='' }} /></label>}</div>
      <strong>{row.member_role==='player' ? teamDisplayName(row.person) : personName(row.person)}</strong>
      <small>{row.member_role==='player' ? <TeamPlayerMeta person={row.person}/> : staffRoleLabel(row.team_function || (row.member_role==='coach'?'head_coach':'team_manager'))}</small>
      {openable&&<Icon name="chevron"/>}
    </article>})}</div> : <div className="admin-empty">Nog geen {title.toLowerCase()} gekoppeld.</div>}
  </section>
}
