'use client'

import { DialogFocus } from './dialog-focus'

import { useEffect, useState } from 'react'
import { capitalize, formatSeasonRange, formatTravelMinutes } from '../lib/format'
import { cleanPosition, cleanPositions, initials, personMatchesSearch, personName, playerSportLine, staffRoleLabel, compareTeamMembers } from '../lib/people'
import { supabase } from '../lib/supabase'
import { Icon, PersonSearch, ProfileAvatar, SectionTitle, SettingsModal } from './ui'
import { CompetitionManager } from './competition-manager'

export function AdminPanel({ session, onMessage, onChanged }) {
  const [open, setOpen] = useState(false)
  const [view, setView] = useState('menu')
  const [seasons, setSeasons] = useState([])
  const [teams, setTeams] = useState([])
  const [profiles, setProfiles] = useState([])
  const [memberships, setMemberships] = useState([])
  const [adminPushSubscriptions, setAdminPushSubscriptions] = useState([])
  const [loading, setLoading] = useState(false)
  const [busy, setBusy] = useState(false)
  const [showSeasonForm, setShowSeasonForm] = useState(false)
  const [showSeasonCopy,setShowSeasonCopy]=useState(false)
  const [seasonCopy,setSeasonCopy]=useState({source_id:'',target_id:'',copy_members:true})
  const [seasonCopyFeedback,setSeasonCopyFeedback]=useState('')
  const [showTeamForm, setShowTeamForm] = useState(false)
  const [seasonForm, setSeasonForm] = useState({ name: '', starts_on: '', ends_on: '' })
  const [teamForm, setTeamForm] = useState({ name: '', sport: 'softbal', season_id: '', foys_match_text: '' })
  const [editingTeamId, setEditingTeamId] = useState(null)
  const [selectedSeasonId, setSelectedSeasonId] = useState('')
  const [selectedTeamId, setSelectedTeamId] = useState('')
  const [memberSearch, setMemberSearch] = useState('')
  const [inviteForm, setInviteForm] = useState({ first_name:'',last_name:'',account_type:'username',username:'',password:'',password_confirm:'',email:'',team_id:'',member_role:'player' })
  const [inviteSent, setInviteSent] = useState(false)
  const [showPlaceholderForm, setShowPlaceholderForm] = useState(false)
  const [placeholderForm, setPlaceholderForm] = useState({ first_name:'', last_name:'', jersey_number:'', primary_position:'', secondary_positions:'', throws_hand:'R', bats_side:'R' })
  const [placeholderFeedback, setPlaceholderFeedback] = useState('')
  const [linkPlayer, setLinkPlayer] = useState(null)
  const [linkEmail, setLinkEmail] = useState('')
  const [linkFeedback, setLinkFeedback] = useState('')
  const [locations, setLocations] = useState([])
  const [showLocationForm, setShowLocationForm] = useState(false)
  const [editingLocationId, setEditingLocationId] = useState(null)
  const [locationForm, setLocationForm] = useState({ name:'', address:'', maps_url:'', travel_minutes:'', match_text:'' })
  const [clubStaffRows, setClubStaffRows] = useState([])
  const [staffForm, setStaffForm] = useState({ profile_id:'', staff_role:'video_performance', label:'', scope:'club', team_id:'' })
  const [usernamePerson, setUsernamePerson] = useState(null)
  const [usernameValue, setUsernameValue] = useState('')
  const [usernameFeedback, setUsernameFeedback] = useState('')
  const [directoryMembers, setDirectoryMembers] = useState([])
  const [directorySearch, setDirectorySearch] = useState('')
  const [staffSearch, setStaffSearch] = useState('')
  const [directoryLoading, setDirectoryLoading] = useState(false)
  const [directoryFeedback, setDirectoryFeedback] = useState('')
  const [editingDirectoryMember, setEditingDirectoryMember] = useState(null)
  const [directoryForm, setDirectoryForm] = useState({first_name:'',last_name:'',jersey_number:'',primary_position:'',secondary_positions:'',date_of_birth:'',username:'',email:''})
  const [passwordPerson, setPasswordPerson] = useState(null)
  const [passwordForm, setPasswordForm] = useState({password:'',confirm:''})
  const [passwordFeedback, setPasswordFeedback] = useState('')

  useEffect(() => {
    if (open) loadAdminData()
  }, [open])

  async function loadAdminData() {
    setLoading(true)
    const [seasonResult, teamResult, profileResult, memberResult, locationResult, pushResult, staffResult] = await Promise.all([
      supabase.from('seasons').select('*').order('starts_on', { ascending: false }),
      supabase.from('teams').select('id,name,sport,is_active,season_id,foys_match_text,seasons(name,is_active)').order('name'),
      supabase.from('profiles').select('id,first_name,last_name,username,jersey_number,role,avatar_url,primary_position,secondary_positions,throws_hand,bats_side,is_placeholder').order('first_name'),
      supabase.from('team_members').select('id,team_id,profile_id,member_role,team_function'),
      supabase.from('club_locations').select('*').order('name'),
      supabase.from('push_subscriptions').select('profile_id,enabled').eq('enabled', true),
      supabase.from('member_task_invitations').select('*,teams(id,name)').order('created_at',{ascending:false})
    ])
    if (seasonResult.error) onMessage(`Seizoenen laden mislukt: ${seasonResult.error.message}`)
    else {
      const rows = seasonResult.data ?? []
      setSeasons(rows)
      if (!selectedSeasonId && rows.length) {
        const active = rows.find(row => row.is_active) || rows[0]
        setSelectedSeasonId(String(active.id))
      }
    }
    if (teamResult.error) onMessage(`Teams laden mislukt: ${teamResult.error.message}`)
    else setTeams(teamResult.data ?? [])
    if (profileResult.error) onMessage(`Leden laden mislukt: ${profileResult.error.message}`)
    else setProfiles(profileResult.data ?? [])
    if (memberResult.error) onMessage(`Teamtoewijzingen laden mislukt: ${memberResult.error.message}`)
    else setMemberships(memberResult.data ?? [])
    if (locationResult.error) onMessage(`Locaties laden mislukt: ${locationResult.error.message}`)
    else setLocations(locationResult.data ?? [])
    if (pushResult.error) onMessage(`Pushstatus laden mislukt: ${pushResult.error.message}`)
    else setAdminPushSubscriptions(pushResult.data ?? [])
    if (!staffResult.error) setClubStaffRows(staffResult.data ?? [])
    setLoading(false)
  }

  function closeAdmin() {
    if(busy)return
    setOpen(false)
    setView('menu')
    setShowSeasonForm(false)
    setShowTeamForm(false)
    setEditingTeamId(null)
    setMemberSearch('')
    setInviteSent(false)
  }

  function goTo(nextView) {
    setView(nextView)
    setShowSeasonForm(false)
    setShowTeamForm(false)
    setEditingTeamId(null)
    setMemberSearch('')
    setInviteSent(false)
    setShowLocationForm(false)
    setEditingLocationId(null)
    setDirectoryFeedback('')
    if (nextView === 'directory') loadDirectoryMembers()
    if (nextView === 'members' && !selectedTeamId) {
      const candidate = teams.find(team => String(team.season_id) === String(selectedSeasonId) && team.is_active)
      if (candidate) setSelectedTeamId(String(candidate.id))
    }
  }

  async function loadDirectoryMembers() {
    setDirectoryLoading(true)
    try {
      const response=await fetch('/api/admin/members',{headers:{Authorization:`Bearer ${session.access_token}`}})
      const payload=await response.json()
      if(!response.ok) throw new Error(payload.error||'Ledenlijst laden mislukt.')
      setDirectoryMembers(payload.members||[])
    } catch(error) { setDirectoryFeedback(error.message) }
    setDirectoryLoading(false)
  }

  function openDirectoryEditor(person) {
    setEditingDirectoryMember(person)
    setDirectoryFeedback('')
    setDirectoryForm({
      first_name:person.first_name||'',last_name:person.last_name||'',jersey_number:person.jersey_number||'',
      primary_position:person.primary_position||'',secondary_positions:(person.secondary_positions||[]).join(', '),
      date_of_birth:person.date_of_birth||'',username:person.username||'',email:person.email||''
    })
  }

  async function saveDirectoryMember(e) {
    e.preventDefault(); if(!editingDirectoryMember)return
    setBusy(true);setDirectoryFeedback('')
    const {error}=await supabase.rpc('update_member_directory',{
      target_profile_id:editingDirectoryMember.id,new_first_name:directoryForm.first_name,new_last_name:directoryForm.last_name,
      new_jersey_number:directoryForm.jersey_number,new_primary_position:cleanPosition(directoryForm.primary_position),
      new_secondary_positions:cleanPositions(directoryForm.secondary_positions.split(',')),
      new_date_of_birth:directoryForm.date_of_birth||null,new_username:directoryForm.username
    })
    if(error){setBusy(false);return setDirectoryFeedback(error.message)}
    const originalEmail=String(editingDirectoryMember.email||'').trim().toLowerCase()
    const nextEmail=String(directoryForm.email||'').trim().toLowerCase()
    if(!editingDirectoryMember.is_placeholder && nextEmail!==originalEmail){
      if(!nextEmail){setBusy(false);return setDirectoryFeedback('Vul een geldig e-mailadres in.')}
      try{
        const response=await fetch('/api/admin/update-email',{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${session.access_token}`},body:JSON.stringify({profile_id:editingDirectoryMember.id,email:nextEmail})})
        const payload=await response.json()
        if(!response.ok)throw new Error(payload.error||'E-mailadres wijzigen mislukt.')
      }catch(emailError){setBusy(false);return setDirectoryFeedback(emailError.message)}
    }
    setBusy(false)
    setEditingDirectoryMember(null);setDirectoryFeedback('Lidgegevens opgeslagen ✓')
    await Promise.all([loadDirectoryMembers(),loadAdminData()]);onChanged?.()
  }

  async function sendMemberReset(person) {
    if(!person.email)return
    if(!window.confirm(`Wachtwoord-resetmail sturen naar ${person.email}?`))return
    setBusy(true);setDirectoryFeedback('')
    try {
      const response=await fetch('/api/admin/reset-email',{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${session.access_token}`},body:JSON.stringify({profile_id:person.id})})
      const payload=await response.json()
      if(!response.ok)throw new Error(payload.error||'Resetmail versturen mislukt.')
      setDirectoryFeedback(`Resetmail verstuurd naar ${payload.email} ✓`)
    } catch(error) { setDirectoryFeedback(error.message) }
    setBusy(false)
  }

  function openPasswordEditor(person){
    setPasswordPerson(person);setPasswordForm({password:'',confirm:''});setPasswordFeedback('')
  }

  async function changeMemberPassword(e){
    e.preventDefault();if(!passwordPerson)return
    setPasswordFeedback('')
    if(passwordForm.password.length<8)return setPasswordFeedback('Gebruik minimaal 8 tekens.')
    if(passwordForm.password!==passwordForm.confirm)return setPasswordFeedback('De wachtwoorden zijn niet gelijk.')
    setBusy(true)
    try{
      const response=await fetch('/api/admin/change-password',{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${session.access_token}`},body:JSON.stringify({profile_id:passwordPerson.id,password:passwordForm.password})})
      const payload=await response.json()
      if(!response.ok)throw new Error(payload.error||'Wachtwoord wijzigen mislukt.')
      const changedName=personName(passwordPerson)
      setPasswordPerson(null);setPasswordForm({password:'',confirm:''})
      setDirectoryFeedback(`Wachtwoord van ${changedName} gewijzigd ✓`)
    }catch(error){setPasswordFeedback(error.message)}
    setBusy(false)
  }

  async function addClubStaff(e) {
    e.preventDefault(); if(!staffForm.profile_id)return
    if(staffForm.scope==='team'&&!staffForm.team_id)return onMessage('Kies eerst een team.')
    const teamId=staffForm.scope==='team'?Number(staffForm.team_id):null,existing=clubStaffRows.find(row=>row.profile_id===staffForm.profile_id&&row.task_role===staffForm.staff_role&&Number(row.team_id||0)===Number(teamId||0));setBusy(true);const payload={profile_id:staffForm.profile_id,task_role:staffForm.staff_role,team_id:teamId,note:staffForm.label.trim()||null,status:'invited',invited_by:session.user.id,responded_at:null};const {error}=existing?await supabase.from('member_task_invitations').update(payload).eq('id',existing.id):await supabase.from('member_task_invitations').insert(payload);setBusy(false)
    if(error)return onMessage(`Taakuitnodiging versturen mislukt: ${error.message}`)
    setStaffForm({profile_id:'',staff_role:'video_performance',label:'',scope:'club',team_id:''});onMessage('Taakuitnodiging verstuurd ✓');await loadAdminData()
  }
  async function saveUsername(e){e.preventDefault();if(!usernamePerson)return;setBusy(true);setUsernameFeedback('');const {error}=await supabase.rpc('set_profile_username',{target_profile_id:usernamePerson.id,new_username:usernameValue.trim()||null});setBusy(false);if(error)return setUsernameFeedback(error.message);setUsernameFeedback('Gebruikersnaam opgeslagen ✓');await loadAdminData();setTimeout(()=>{setUsernamePerson(null);setUsernameFeedback('')},500)}
  async function toggleClubStaff(row){if(!window.confirm('Deze taakuitnodiging verwijderen?'))return;setBusy(true);const {error}=await supabase.from('member_task_invitations').delete().eq('id',row.id);setBusy(false);if(error)onMessage(error.message);else await loadAdminData()}

  async function addSeason(e) {
    e.preventDefault()
    if (!seasonForm.name.trim()) return
    setBusy(true); onMessage('')
    const { error } = await supabase.from('seasons').insert({
      name: seasonForm.name.trim(),
      starts_on: seasonForm.starts_on || null,
      ends_on: seasonForm.ends_on || null,
      is_active: seasons.length === 0
    })
    setBusy(false)
    if (error) return onMessage(`Seizoen toevoegen mislukt: ${error.message}`)
    setSeasonForm({ name: '', starts_on: '', ends_on: '' })
    setShowSeasonForm(false)
    onMessage('Seizoen toegevoegd ✓')
    await loadAdminData()
  }

  async function activateSeason(id) {
    setBusy(true); onMessage('')
    const current = seasons.find(s => s.is_active)
    if (current && current.id !== id) {
      const { error } = await supabase.from('seasons').update({ is_active: false }).eq('id', current.id)
      if (error) { setBusy(false); return onMessage(`Actief seizoen wijzigen mislukt: ${error.message}`) }
    }
    const { error } = await supabase.from('seasons').update({ is_active: true }).eq('id', id)
    setBusy(false)
    if (error) onMessage(`Actief seizoen wijzigen mislukt: ${error.message}`)
    else {
      setSelectedSeasonId(String(id))
      onMessage('Actief seizoen gewijzigd ✓')
      await loadAdminData()
      onChanged?.()
    }
  }

  async function copySeasonTeams(e){
    e.preventDefault();if(!seasonCopy.source_id||!seasonCopy.target_id)return
    if(seasonCopy.source_id===seasonCopy.target_id)return setSeasonCopyFeedback('Kies twee verschillende seizoenen.')
    setBusy(true);setSeasonCopyFeedback('')
    const {data,error}=await supabase.rpc('copy_season_teams',{source_season_id:Number(seasonCopy.source_id),target_season_id:Number(seasonCopy.target_id),include_members:seasonCopy.copy_members})
    setBusy(false);if(error)return setSeasonCopyFeedback(error.message)
    setSeasonCopyFeedback(`${data?.teams_created||0} teams aangemaakt · ${data?.members_copied||0} teamkoppelingen gekopieerd ✓`)
    await loadAdminData();onChanged?.()
  }

  async function saveTeam(e) {
    e.preventDefault()
    if (!teamForm.name.trim() || !teamForm.season_id) return
    setBusy(true); onMessage('')
    const payload = {
      name: teamForm.name.trim(),
      sport: teamForm.sport,
      season_id: Number(teamForm.season_id),
      foys_match_text: teamForm.foys_match_text.trim() || null,
      is_active: true
    }
    const { error } = editingTeamId
      ? await supabase.from('teams').update(payload).eq('id', editingTeamId)
      : await supabase.from('teams').insert(payload)
    setBusy(false)
    if (error) return onMessage(`Team opslaan mislukt: ${error.message}`)
    setTeamForm({ name: '', sport: 'softbal', season_id: '', foys_match_text: '' })
    setEditingTeamId(null)
    setShowTeamForm(false)
    onMessage(editingTeamId ? 'Team bijgewerkt ✓' : 'Team toegevoegd ✓')
    await loadAdminData()
    onChanged?.()
  }

  function editTeam(team) {
    setEditingTeamId(team.id)
    setTeamForm({
      name: team.name || '',
      sport: team.sport || 'softbal',
      season_id: String(team.season_id || selectedSeasonId || ''),
      foys_match_text: team.foys_match_text || ''
    })
    setShowTeamForm(true)
    // The edit form is rendered above the team list. When a team lower in the
    // list (for example U21) is edited, bring that form into view so the tap
    // always gives immediate visible feedback on mobile.
    setTimeout(() => {
      document.getElementById('team-edit-form')?.scrollIntoView({ behavior:'smooth', block:'start' })
    }, 0)
  }

  async function toggleTeam(team) {
    setBusy(true); onMessage('')
    const { error } = await supabase.from('teams').update({ is_active: !team.is_active }).eq('id', team.id)
    setBusy(false)
    if (error) onMessage(`Team wijzigen mislukt: ${error.message}`)
    else {
      await loadAdminData()
      onChanged?.()
    }
  }

  async function addMember(profileId, role = 'player') {
    if (!selectedTeamId) return
    setBusy(true); onMessage('')
    const { error } = await supabase.from('team_members').insert({
      team_id: Number(selectedTeamId), profile_id: profileId, member_role: role, team_function: role === 'coach' ? 'head_coach' : role === 'staff' ? 'team_manager' : null
    })
    setBusy(false)
    if (error) onMessage(`Lid toevoegen mislukt: ${error.message}`)
    else {
      onMessage(`Lid toegevoegd als ${role === 'coach' ? 'coach' : role === 'staff' ? 'teamstaf' : 'speler'} ✓`)
      await loadAdminData()
      onChanged?.()
    }
  }

  async function changeMemberRole(membershipId, role) {
    setBusy(true); onMessage('')
    const patch = { member_role: role }
    if (role === 'player') patch.team_function = null
    if (role === 'coach') patch.team_function = 'head_coach'
    if (role === 'staff') patch.team_function = 'team_manager'
    const { error } = await supabase.from('team_members').update(patch).eq('id', membershipId)
    setBusy(false)
    if (error) onMessage(`Teamrol wijzigen mislukt: ${error.message}`)
    else {
      await loadAdminData()
      onChanged?.()
    }
  }

  async function changeTeamFunction(membershipId, teamFunction) {
    setBusy(true); onMessage('')
    const { error } = await supabase.from('team_members').update({ team_function: teamFunction || null }).eq('id', membershipId)
    setBusy(false)
    if (error) onMessage(`Functie wijzigen mislukt: ${error.message}`)
    else { await loadAdminData(); onChanged?.() }
  }

  async function removeMember(membership) {
    const person = profiles.find(profile => profile.id === membership.profile_id)
    const name = personName(person)
    if (!window.confirm(`${name} uit dit team verwijderen?`)) return
    setBusy(true); onMessage('')
    const { error } = await supabase.from('team_members').delete().eq('id', membership.id)
    setBusy(false)
    if (error) onMessage(`Lid verwijderen mislukt: ${error.message}`)
    else {
      onMessage('Lid uit team verwijderd.')
      await loadAdminData()
      onChanged?.()
    }
  }

  async function createPlaceholderPlayer(e) {
    e.preventDefault()
    if (!selectedTeamId || !placeholderForm.first_name.trim() || !placeholderForm.last_name.trim()) return
    setBusy(true); setPlaceholderFeedback('')
    try {
      const response = await fetch('/api/admin/player', {
        method:'POST',
        headers:{ 'Content-Type':'application/json', Authorization:`Bearer ${session.access_token}` },
        body:JSON.stringify({
          ...placeholderForm,
          primary_position:cleanPosition(placeholderForm.primary_position),
          team_id:Number(selectedTeamId),
          secondary_positions:cleanPositions(placeholderForm.secondary_positions.split(','))
        })
      })
      const payload=await response.json()
      if (!response.ok) throw new Error(payload.error || 'Speler aanmaken mislukt.')
      setPlaceholderForm({ first_name:'', last_name:'', jersey_number:'', primary_position:'', secondary_positions:'', throws_hand:'R', bats_side:'R' })
      setShowPlaceholderForm(false)
      setPlaceholderFeedback('Speelster toegevoegd zonder Mijn OG-account ✓')
      await loadAdminData(); onChanged?.()
    } catch(error) { setPlaceholderFeedback(error.message) }
    setBusy(false)
  }

  async function linkPlaceholderAccount(e) {
    e.preventDefault()
    if (!linkPlayer?.id || !linkEmail.trim()) return
    setBusy(true); setLinkFeedback('')
    try {
      const response = await fetch('/api/admin/link-player', {
        method:'POST',
        headers:{ 'Content-Type':'application/json', Authorization:`Bearer ${session.access_token}` },
        body:JSON.stringify({ profile_id:linkPlayer.id, email:linkEmail.trim() })
      })
      const payload=await response.json().catch(()=>({}))
      if(!response.ok) throw new Error(payload.error || 'Account koppelen mislukt.')
      setLinkFeedback('E-mailadres gekoppeld. De speelster ontvangt een mail om haar wachtwoord in te stellen ✓')
      await loadAdminData(); onChanged?.()
      setTimeout(()=>{ setLinkPlayer(null); setLinkEmail(''); setLinkFeedback('') }, 900)
    } catch(error) {
      setLinkFeedback(error.message)
    }
    setBusy(false)
  }

  async function sendInvite(e) {
    e.preventDefault()
    if (!inviteForm.team_id) return
    if(inviteForm.account_type==='username' && inviteForm.password!==inviteForm.password_confirm)return onMessage('De wachtwoorden zijn niet gelijk.')
    setBusy(true); setInviteSent(false); onMessage('')
    try {
      const response = await fetch('/api/admin/invite', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
        body: JSON.stringify({
          email: inviteForm.email.trim(),
          account_type:inviteForm.account_type,
          username:inviteForm.username.trim(),
          password:inviteForm.password,
          first_name: inviteForm.first_name.trim(),
          last_name: inviteForm.last_name.trim(),
          team_id: Number(inviteForm.team_id),
          member_role: inviteForm.member_role
        })
      })
      const payload = await response.json()
      if (!response.ok) throw new Error(payload.error || 'Uitnodiging versturen mislukt.')
      setInviteSent(true)
      setInviteForm({first_name:'',last_name:'',account_type:inviteForm.account_type,username:'',password:'',password_confirm:'',email:'',team_id:inviteForm.team_id,member_role:'player'})
      onMessage(payload.username_only?'Account aangemaakt ✓':'Uitnodiging verstuurd ✓')
      await loadAdminData()
      onChanged?.()
    } catch (error) { onMessage(error.message) }
    setBusy(false)
  }

  function editLocation(location) {
    setEditingLocationId(location.id)
    setLocationForm({ name:location.name||'', address:location.address||'', maps_url:location.maps_url||'', travel_minutes:location.travel_minutes ?? '', match_text:location.match_text||'' })
    setShowLocationForm(true)
  }

  function newLocation() {
    setEditingLocationId(null)
    setLocationForm({ name:'', address:'', maps_url:'', travel_minutes:'', match_text:'' })
    setShowLocationForm(true)
  }

  async function saveLocation(e) {
    e.preventDefault()
    if (!locationForm.name.trim() || !locationForm.address.trim()) return
    setBusy(true); onMessage('')
    const payload = { name:locationForm.name.trim(), address:locationForm.address.trim(), maps_url:locationForm.maps_url.trim() || null, travel_minutes:locationForm.travel_minutes === '' ? null : Number(locationForm.travel_minutes), match_text:locationForm.match_text.trim() || null, is_active:true, updated_at:new Date().toISOString() }
    const { error } = editingLocationId ? await supabase.from('club_locations').update(payload).eq('id', editingLocationId) : await supabase.from('club_locations').insert(payload)
    setBusy(false)
    if (error) return onMessage(`Locatie opslaan mislukt: ${error.message}`)
    setShowLocationForm(false); setEditingLocationId(null); onMessage('Locatie opgeslagen ✓'); await loadAdminData(); onChanged?.()
  }

  async function toggleLocation(location) {
    setBusy(true); onMessage('')
    const { error } = await supabase.from('club_locations').update({ is_active:!location.is_active, updated_at:new Date().toISOString() }).eq('id', location.id)
    setBusy(false)
    if (error) onMessage(`Locatie wijzigen mislukt: ${error.message}`)
    else { await loadAdminData(); onChanged?.() }
  }

  const seasonTeams = teams.filter(team => !selectedSeasonId || String(team.season_id) === String(selectedSeasonId))
  const selectedTeam = teams.find(team => String(team.id) === String(selectedTeamId))
  const rosterProfiles=new Map(profiles.map(person=>[person.id,person]))
  const currentMemberships = memberships.filter(row => String(row.team_id) === String(selectedTeamId)).sort((a,b)=>compareTeamMembers({...a,person:rosterProfiles.get(a.profile_id)},{...b,person:rosterProfiles.get(b.profile_id)}))
  const currentProfileIds = new Set(currentMemberships.map(row => row.profile_id))
  const adminPushEnabledIds = new Set(adminPushSubscriptions.filter(row => row.enabled !== false).map(row => row.profile_id))
  const search = memberSearch.trim().toLowerCase()
  const availableProfiles = profiles.filter(profile => {
    if (currentProfileIds.has(profile.id)) return false
    if (search.length < 3) return true
    return personMatchesSearch(profile,memberSearch)
  })
  const directoryQuery=directorySearch.trim().toLowerCase()
  const visibleDirectoryMembers=directoryMembers.filter(person=>personMatchesSearch(person,directorySearch))
  const visibleStaffProfiles=profiles.filter(person=>personMatchesSearch(person,staffSearch))
  const visibleClubStaffRows=clubStaffRows.filter(row=>{const person=profiles.find(p=>p.id===row.profile_id);return personMatchesSearch(person,staffSearch,`${staffRoleLabel(row.task_role)} ${row.teams?.name||''} ${row.note||''}`)})
  const memberAge=value=>{if(!value)return null;const birth=new Date(`${value}T12:00:00`);if(Number.isNaN(birth.getTime()))return null;const now=new Date();let age=now.getFullYear()-birth.getFullYear();if(now.getMonth()<birth.getMonth()||(now.getMonth()===birth.getMonth()&&now.getDate()<birth.getDate()))age--;return age}

  return (
    <>
      <button className="admin-launcher" onClick={() => setOpen(true)}>
        <span className="settings-icon"><Icon name="settings" /></span>
        <span className="settings-copy"><strong>Clubbeheer</strong><small>Leden, teams, taken, functies en locaties</small></span>
        <span className="admin-badge">Admin</span>
        <Icon name="chevron" />
      </button>

      {open && (
        <div className="admin-modal-backdrop" role="presentation" onMouseDown={e => { if (e.target === e.currentTarget) closeAdmin() }}>
          <section className="club-admin-modal" role="dialog" aria-modal="true" aria-label="Clubbeheer"><DialogFocus onClose={closeAdmin}/>
            <header className="sheet-header">
              {view !== 'menu' ? <button className="sheet-icon-button" onClick={() => setView('menu')} aria-label="Terug"><Icon name="back" /></button> : <span className="sheet-icon-spacer" />}
              <div><p className="eyebrow orange">BEHEERDER</p><h2>{view === 'menu' ? 'Clubbeheer' : view === 'seasons' ? 'Seizoenen' : view === 'teams' ? 'Teams' : view === 'members' ? 'Team toewijzen' : view === 'directory' ? 'Ledenlijst' : view === 'competitions' ? 'Competities & toernooien' : view === 'locations' ? 'Locaties' : view === 'staff' ? 'Taken & functies' : view === 'roles' ? 'Rollen & rechten' : 'Lid uitnodigen'}</h2></div>
              <button className="sheet-icon-button" onClick={closeAdmin} disabled={busy} aria-label="Sluiten"><Icon name="close" /></button>
            </header>

            {loading ? <div className="subtle-loading">Beheer laden…</div> : (
              <div className="og-admin-layout"><nav className="og-admin-nav" aria-label="Clubbeheer onderdelen">{[['menu','Overzicht','home'],['directory','Ledenlijst','person'],['teams','Teams','team'],['seasons','Seizoenen','calendar'],['competitions','Competities','trophy'],['locations','Locaties','pin'],['staff','Taken & functies','person'],['roles','Rollen & rechten','people']].map(([key,label,icon])=><button type="button" key={key} aria-current={view===key?'page':undefined} disabled={busy} onClick={()=>goTo(key)}><Icon name={icon}/>{label}</button>)}</nav><div className="sheet-body">
                {view === 'menu' && (
                  <div className="admin-menu-list">
                    <AdminMenuItem icon="person" title="Ledenlijst" subtitle="Iedereen één keer aanmaken en beheren" onClick={() => goTo('directory')} />
                    <AdminMenuItem icon="team" title="Teams" subtitle={`${teams.filter(t => t.is_active).length} actieve teams · spelers en staf toewijzen`} onClick={() => goTo('teams')} />
                    <AdminMenuItem icon="people" title="Rollen & rechten" subtitle="Coaching, teammanager, fysio, mental coach en meer" onClick={() => goTo('roles')} />
                    <AdminMenuItem icon="person" title="Taken & functies" subtitle="Nodig leden uit voor een club- of teamtaak" onClick={() => goTo('staff')} />
                    <AdminMenuItem icon="calendar" title="Seizoenen" subtitle={`${seasons.length} seizoen${seasons.length === 1 ? '' : 'en'} · ${seasons.find(s => s.is_active)?.name || 'geen actief seizoen'}`} onClick={() => goTo('seasons')} />
                    <AdminMenuItem icon="trophy" title="Competities & toernooien" subtitle="Seizoenen, teams en handmatige competities" onClick={() => goTo('competitions')} />
                    <AdminMenuItem icon="pin" title="Locaties" subtitle="Clubadressen, Maps en reistijd" onClick={() => goTo('locations')} />
                  </div>
                )}

                {view==='competitions'&&<CompetitionManager teams={teams} session={session} onChanged={onChanged}/>}
                {view === 'seasons' && (
                  <div className="admin-block">
                    <SectionTitle title="Alle seizoenen" action={showSeasonForm ? 'Sluiten' : '+ Nieuw'} onAction={() => setShowSeasonForm(v => !v)} />
                    {showSeasonForm && <form className="sheet-form form-stack" onSubmit={addSeason}>
                      <label>Naam<input placeholder="2027" value={seasonForm.name} onChange={e => setSeasonForm({...seasonForm, name:e.target.value})} required /></label>
                      <div className="admin-form-grid"><label>Startdatum<input type="date" value={seasonForm.starts_on} onChange={e => setSeasonForm({...seasonForm, starts_on:e.target.value})} /></label><label>Einddatum<input type="date" value={seasonForm.ends_on} onChange={e => setSeasonForm({...seasonForm, ends_on:e.target.value})} /></label></div>
                      <button className="primary" disabled={busy}>{busy ? 'Opslaan…' : 'Seizoen toevoegen'}</button>
                    </form>}
                    <button className="secondary orange-outline season-copy-open" type="button" onClick={()=>{setShowSeasonCopy(value=>!value);setSeasonCopyFeedback('');if(!seasonCopy.source_id&&seasons.length)setSeasonCopy({...seasonCopy,source_id:String(seasons[1]?.id||seasons[0]?.id||''),target_id:String(seasons[0]?.id||'')})}}>{showSeasonCopy?'Kopiëren sluiten':'Teams kopiëren naar ander seizoen'}</button>
                    {showSeasonCopy&&<form className="sheet-form form-stack season-copy-form" onSubmit={copySeasonTeams}><div><p className="eyebrow orange">TEAMSTRUCTUUR OVERNEMEN</p><h3>Teams kopiëren</h3><p className="muted">Bestaande teams in het doelseizoen worden niet dubbel aangemaakt.</p></div><div className="admin-form-grid"><label>Van seizoen<select value={seasonCopy.source_id} onChange={e=>setSeasonCopy({...seasonCopy,source_id:e.target.value})} required><option value="">Kies bron</option>{seasons.map(season=><option key={season.id} value={season.id}>{season.name}</option>)}</select></label><label>Naar seizoen<select value={seasonCopy.target_id} onChange={e=>setSeasonCopy({...seasonCopy,target_id:e.target.value})} required><option value="">Kies doel</option>{seasons.map(season=><option key={season.id} value={season.id}>{season.name}</option>)}</select></label></div><label className="check-line"><input type="checkbox" checked={seasonCopy.copy_members} onChange={e=>setSeasonCopy({...seasonCopy,copy_members:e.target.checked})}/><span>Speelsters, coaches en Staff met hun functies meenemen</span></label>{seasonCopyFeedback&&<div className="push-feedback">{seasonCopyFeedback}</div>}<button className="primary" disabled={busy}>{busy?'Kopiëren…':'Teams kopiëren'}</button></form>}
                    <div className="admin-list">
                      {seasons.map(season => <article className="admin-row" key={season.id}><div><strong>{season.name}</strong><small>{formatSeasonRange(season)}</small></div>{season.is_active ? <span className="active-badge">Actief</span> : <button className="mini-action" disabled={busy} onClick={() => activateSeason(season.id)}>Actief maken</button>}</article>)}
                      {!seasons.length && <div className="admin-empty">Nog geen seizoenen.</div>}
                    </div>
                  </div>
                )}

                {view === 'teams' && (
                  <div className="admin-block">
                    <div className="admin-filter-row">
                      <label>Seizoen<select value={selectedSeasonId} onChange={e => setSelectedSeasonId(e.target.value)}>{seasons.map(s => <option value={s.id} key={s.id}>{s.name}{s.is_active ? ' · actief' : ''}</option>)}</select></label>
                    </div>
                    <SectionTitle title="Teams" action={showTeamForm ? 'Sluiten' : '+ Team'} onAction={() => {
                      if (showTeamForm) {
                        setShowTeamForm(false); setEditingTeamId(null); setTeamForm({ name:'', sport:'softbal', season_id:'', foys_match_text:'' })
                      } else {
                        setEditingTeamId(null); setTeamForm({ name:'', sport:'softbal', season_id:selectedSeasonId, foys_match_text:'' }); setShowTeamForm(true)
                      }
                    }} />
                    {showTeamForm && <form id="team-edit-form" className="sheet-form form-stack team-edit-form" onSubmit={saveTeam}>
                      <label>Teamnaam<input placeholder="Honkbal U21" value={teamForm.name} onChange={e => setTeamForm({...teamForm, name:e.target.value})} required /></label>
                      <div className="admin-form-grid"><label>Sport<select value={teamForm.sport} onChange={e => setTeamForm({...teamForm, sport:e.target.value})}><option value="softbal">Softbal</option><option value="honkbal">Honkbal</option></select></label><label>Seizoen<select value={teamForm.season_id || selectedSeasonId} onChange={e => setTeamForm({...teamForm, season_id:e.target.value})} required>{seasons.map(s => <option value={s.id} key={s.id}>{s.name}</option>)}</select></label></div>
                      <label>FOYS herkenning<input value={teamForm.foys_match_text} onChange={e => setTeamForm({...teamForm, foys_match_text:e.target.value})} placeholder="Bijv. U21, HSB 1" /><small className="field-help">Gebruik tekst die letterlijk in de FOYS-wedstrijdnaam voorkomt. Meerdere varianten mag je scheiden met een komma.</small></label>
                      <button className="primary" disabled={busy}>{busy ? 'Opslaan…' : editingTeamId ? 'Team opslaan' : 'Team toevoegen'}</button>
                    </form>}
                    <div className="admin-list">
                      {seasonTeams.map(team => <article className={`admin-row team-admin-row${team.is_active ? '' : ' inactive'}`} key={team.id}><div><strong>{team.name}</strong><small>{capitalize(team.sport)} · {team.is_active ? 'Actief' : 'Gearchiveerd'}</small><small>FOYS: {team.foys_match_text || 'nog niet ingesteld'}</small></div><div className="admin-row-actions"><button className="mini-action" disabled={busy} onClick={() => { setSelectedTeamId(String(team.id)); setView('members'); setMemberSearch(''); setShowTeamForm(false); setEditingTeamId(null) }}>Leden & staf</button><button className="mini-action" disabled={busy} onClick={() => editTeam(team)}>Aanpassen</button><button className="mini-action" disabled={busy} onClick={() => toggleTeam(team)}>{team.is_active ? 'Archiveren' : 'Activeren'}</button></div></article>)}
                      {!seasonTeams.length && <div className="admin-empty">Geen teams in dit seizoen.</div>}
                    </div>
                  </div>
                )}

                {view === 'staff' && (
                  <div className="admin-block">
                    <form className="sheet-form form-stack" onSubmit={addClubStaff}>
                      <div><p className="eyebrow orange">TAAKUITNODIGING</p><h3>Nodig een lid uit</h3><p className="muted">Iedereen is clublid. Hier wijs je alleen een concrete functie toe.</p></div><PersonSearch value={staffSearch} onChange={setStaffSearch} placeholder="Zoek lid" /><label>Lid<select value={staffForm.profile_id} onChange={e=>setStaffForm({...staffForm,profile_id:e.target.value})} required><option value="">Kies clublid</option>{visibleStaffProfiles.map(person=><option key={person.id} value={person.id}>{personName(person)}</option>)}</select></label>
                      <div className="admin-form-grid"><label>Taak<select value={staffForm.staff_role} onChange={e=>setStaffForm({...staffForm,staff_role:e.target.value})}>{['head_coach','assistant_coach','pitching_trainer','catching_trainer','team_manager','physio','mental_coach','strength_conditioning','video_performance','scorer','other'].map(role=><option key={role} value={role}>{staffRoleLabel(role)}</option>)}</select></label><label>Niveau<select value={staffForm.scope} onChange={e=>setStaffForm({...staffForm,scope:e.target.value,team_id:e.target.value==='club'?'':staffForm.team_id})}><option value="club">Hele club</option><option value="team">Specifiek team</option></select></label></div>{staffForm.scope==='team'&&<label>Team<select value={staffForm.team_id} onChange={e=>setStaffForm({...staffForm,team_id:e.target.value})} required><option value="">Kies team</option>{teams.filter(team=>team.is_active).map(team=><option key={team.id} value={team.id}>{team.name}</option>)}</select></label>}<label>Toelichting<input value={staffForm.label} onChange={e=>setStaffForm({...staffForm,label:e.target.value})} placeholder="Optionele uitleg bij de taak"/></label>
                      <button className="primary" disabled={busy}>Uitnodiging versturen</button>
                    </form>
                    <div className="admin-list">{visibleClubStaffRows.map(row=>{const person=profiles.find(p=>p.id===row.profile_id);return <article className="admin-row" key={row.id}><div><strong>{personName(person)}</strong><small>{staffRoleLabel(row.task_role)} · {row.teams?.name||'Hele club'}{row.note?` · ${row.note}`:''}</small></div><span className={`task-status ${row.status}`}>{row.status==='accepted'?'Geaccepteerd':row.status==='declined'?'Afgewezen':'Wacht op reactie'}</span><button className="mini-action" onClick={()=>toggleClubStaff(row)}>Verwijderen</button></article>})}{!clubStaffRows.length&&<div className="admin-empty">Nog geen taakuitnodigingen.</div>}</div>
                  </div>
                )}

                {view === 'roles' && (
                  <div className="admin-block">
                    <div className="invite-intro"><p className="eyebrow orange">STRUCTUUR</p><h3>Functie is niet hetzelfde als toegang</h3><p className="muted">Een teamfunctie bepaalt wat iemand binnen het team doet. Apprechten bepalen welke onderdelen van Mijn OG die persoon mag openen of beheren.</p></div>
                    <div className="admin-list">
                      <article className="admin-row"><div><strong>Coaching</strong><small>Hoofdcoach · Assistent-coach · Pitching coach · Catching coach</small></div><span className="active-badge">Coachrechten</span></article>
                      <article className="admin-row"><div><strong>Teammanager</strong><small>Teamagenda, aanwezigheid en organisatie</small></div><span className="active-badge">Teamtoegang</span></article>
                      <article className="admin-row"><div><strong>Fysiotherapeut</strong><small>Teamagenda · later eigen begeleiding/medisch dossier</small></div><span className="active-badge">Beperkt</span></article>
                      <article className="admin-row"><div><strong>Mental coach</strong><small>Teamagenda · later afspraken en coaching op spelerskaart</small></div><span className="active-badge">Vertrouwelijk</span></article>
                      <article className="admin-row"><div><strong>Overige teamstaf</strong><small>Strength & Conditioning · Video / Performance · Scorer</small></div><span className="active-badge">Instelbaar</span></article>
                    </div>
                    <div className="notice"><strong>Privacy spelerskaart</strong><br/>Begeleidingsitems worden later per item zichtbaar voor speelster + toegewezen mental coach, met coaching alleen wanneer dat expliciet is toegestaan.</div>
                  </div>
                )}

                {view === 'locations' && (
                  <div className="admin-block">
                    <div className="admin-toolbar"><div><p className="eyebrow orange">CLUBLOCATIES</p><h3>Locaties & reistijd</h3></div><button className="mini-action" onClick={newLocation}>+ Locatie</button></div>
                    <p className="muted">Reistijd is een indicatie vanaf Onze Gezellen in Haarlem. De Maps-knop opent een actuele route.</p>
                    {showLocationForm && <form className="sheet-form form-stack location-form" onSubmit={saveLocation}><label>Club / locatie<input value={locationForm.name} onChange={e => setLocationForm({...locationForm,name:e.target.value})} placeholder="Bijv. Amsterdam Pirates" required /></label><label>Adres<input value={locationForm.address} onChange={e => setLocationForm({...locationForm,address:e.target.value})} placeholder="Straat, plaats" required /></label><div className="admin-form-grid"><label>Reistijd vanaf OG (min)<input type="number" min="0" value={locationForm.travel_minutes} onChange={e => setLocationForm({...locationForm,travel_minutes:e.target.value})} placeholder="28" /></label><label>Herkenning FOYS<input value={locationForm.match_text} onChange={e => setLocationForm({...locationForm,match_text:e.target.value})} placeholder="Sparks of straatnaam" /></label></div><label>Eigen Google Maps-link (optioneel)<input type="url" value={locationForm.maps_url} onChange={e => setLocationForm({...locationForm,maps_url:e.target.value})} placeholder="https://maps.google.com/..." /></label><div className="modal-actions"><button type="button" className="secondary" onClick={() => setShowLocationForm(false)}>Annuleren</button><button className="primary" disabled={busy}>{busy?'Opslaan…':'Opslaan'}</button></div></form>}
                    <div className="admin-list">{locations.map(location => <article className={`admin-row location-admin-row${location.is_active?'':' inactive'}`} key={location.id}><div><strong>{location.name}</strong><small>{location.address}{location.travel_minutes != null ? ` · ±${formatTravelMinutes(location.travel_minutes)}` : ''}</small>{location.match_text && <small>Herkenning: {location.match_text}</small>}</div><div className="admin-row-actions"><button className="mini-action" onClick={() => editLocation(location)}>Aanpassen</button><button className="mini-action" onClick={() => toggleLocation(location)}>{location.is_active?'Archiveren':'Activeren'}</button></div></article>)}{!locations.length && <div className="admin-empty">Nog geen clublocaties toegevoegd.</div>}</div>
                  </div>
                )}

                {view === 'invite' && (
                  <div className="admin-block">
                    <div className="invite-intro"><p className="eyebrow orange">NIEUW ACCOUNT</p><h3>Clublid aanmaken</h3><p className="muted">Maak direct een account met gebruikersnaam en wachtwoord, of verstuur een uitnodiging per e-mail.</p></div>
                    <form className="sheet-form form-stack" onSubmit={sendInvite}>
                      <div className="admin-form-grid"><label>Voornaam<input value={inviteForm.first_name} onChange={e => setInviteForm({...inviteForm, first_name:e.target.value})} required /></label><label>Achternaam<input value={inviteForm.last_name} onChange={e => setInviteForm({...inviteForm, last_name:e.target.value})} required /></label></div>
                      <label>Account aanmaken met<select value={inviteForm.account_type} onChange={e=>setInviteForm({...inviteForm,account_type:e.target.value})}><option value="username">Gebruikersnaam + wachtwoord</option><option value="email">E-mailadres + uitnodiging</option></select></label>
                      {inviteForm.account_type==='username'?<><label>Gebruikersnaam<input value={inviteForm.username} onChange={e=>setInviteForm({...inviteForm,username:e.target.value.toLowerCase().replace(/\s+/g,'')})} minLength="3" maxLength="30" pattern="[a-z0-9._-]+" autoCapitalize="none" autoCorrect="off" required/><small className="field-help">3–30 tekens: letters, cijfers, punt, streepje of underscore.</small></label><div className="admin-form-grid"><label>Wachtwoord<input type="password" value={inviteForm.password} onChange={e=>setInviteForm({...inviteForm,password:e.target.value})} minLength="8" maxLength="72" autoComplete="new-password" required/></label><label>Herhaal wachtwoord<input type="password" value={inviteForm.password_confirm} onChange={e=>setInviteForm({...inviteForm,password_confirm:e.target.value})} minLength="8" maxLength="72" autoComplete="new-password" required/></label></div><small className="field-help">Zonder e-mailadres is wachtwoordherstel per mail nog niet mogelijk.</small></>:<label>E-mailadres<input type="email" value={inviteForm.email} onChange={e => setInviteForm({...inviteForm, email:e.target.value})} autoComplete="off" required /></label>}
                      <div className="admin-form-grid">
                        <label>Team<select value={inviteForm.team_id} onChange={e => setInviteForm({...inviteForm, team_id:e.target.value})} required><option value="">Kies team</option>{teams.filter(t => t.is_active).map(team => <option key={team.id} value={team.id}>{team.name}{team.seasons?.name ? ` · ${team.seasons.name}` : ''}</option>)}</select></label>
                        <label>Rol<select value={inviteForm.member_role} onChange={e => setInviteForm({...inviteForm, member_role:e.target.value})}><option value="player">Speler</option><option value="coach">Coach</option><option value="staff">Teamstaf</option></select></label>
                      </div>
                      <button className="primary" disabled={busy}>{busy?(inviteForm.account_type==='username'?'Aanmaken…':'Uitnodigen…'):(inviteForm.account_type==='username'?'Account aanmaken':'Uitnodiging versturen')}</button>
                      {inviteSent && <div className="notice success">{inviteForm.account_type==='username'?'Account aangemaakt. De gebruiker kan direct inloggen.':'Uitnodiging verstuurd. Het account verschijnt automatisch in de teamindeling.'}</div>}
                    </form>
                  </div>
                )}

                {view === 'directory' && (
                  <div className="admin-block member-directory">
                    <div className="admin-toolbar"><div><p className="eyebrow orange">CENTRAAL</p><h3>Alle clubleden</h3></div><button className="mini-action" type="button" onClick={()=>goTo('invite')}>+ Nieuw lid</button></div>
                    <p className="muted">Maak een persoon hier één keer aan. Team, functie en rechten wijs je daarna apart toe.</p>
                    <PersonSearch value={directorySearch} onChange={setDirectorySearch} placeholder="Zoek lid, functie of team" />
                    <p className="muted directory-count">{visibleDirectoryMembers.length} van {directoryMembers.length} leden</p>
                    {directoryFeedback&&<div className="push-feedback" role="status">{directoryFeedback}</div>}
                    {directoryLoading?<div className="subtle-loading">Ledenlijst laden…</div>:<div className="member-directory-list">
                      {visibleDirectoryMembers.map(person=>{const age=memberAge(person.date_of_birth);const positions=cleanPositions([person.primary_position,...(person.secondary_positions||[])]).join(', ');return <article className="directory-member-card" key={person.id}>
                        <div className="directory-member-head"><span className="member-avatar">{initials(person)}</span><div><strong>{personName(person)}</strong><small>{age!=null?`${age} jaar`:'Leeftijd niet ingevuld'}{person.jersey_number?` · #${person.jersey_number}`:''}</small></div></div>
                        <dl className="directory-member-data"><div><dt>Posities</dt><dd>{positions||'Niet ingevuld'}</dd></div><div><dt>Gebruikersnaam</dt><dd>{person.username?`@${person.username}`:'Niet ingesteld'}</dd></div><div className="directory-email"><dt>E-mailadres</dt><dd>{person.email||'Geen e-mailadres'}</dd></div></dl>
                        <div className="directory-member-actions"><button className="mini-action" type="button" onClick={()=>openDirectoryEditor(person)}>Bewerken</button><button className="mini-action" type="button" disabled={busy||person.is_placeholder} onClick={()=>openPasswordEditor(person)}>{person.is_placeholder?'Geen account':'Wachtwoord wijzigen'}</button><button className="mini-action reset" type="button" disabled={busy||!person.email} onClick={()=>sendMemberReset(person)}>{person.email?'Resetmail sturen':'Geen resetmail'}</button></div>
                      </article>})}
                      {!visibleDirectoryMembers.length&&<div className="admin-empty">Geen leden gevonden.</div>}
                    </div>}
                  </div>
                )}

                {view === 'members' && (
                  <div className="admin-block team-members-admin">
                    <div className="admin-form-grid">
                      <label>Seizoen<select value={selectedSeasonId} onChange={e => { const id=e.target.value; setSelectedSeasonId(id); const first=teams.find(t => String(t.season_id)===String(id) && t.is_active); setSelectedTeamId(first ? String(first.id) : '') }}>{seasons.map(s => <option value={s.id} key={s.id}>{s.name}{s.is_active ? ' · actief' : ''}</option>)}</select></label>
                      <label>Team<select value={selectedTeamId} onChange={e => setSelectedTeamId(e.target.value)}><option value="">Kies team</option>{seasonTeams.filter(team => team.is_active).map(team => <option value={team.id} key={team.id}>{team.name}</option>)}</select></label>
                    </div>

                    {!selectedTeam ? <div className="admin-empty spacious">Kies eerst een team om de teamindeling te beheren.</div> : <>
                      <div className="team-member-summary"><div><p className="eyebrow orange">TEAMTOEWIJZING</p><h3>{selectedTeam.name}</h3></div><span>{currentMemberships.length} leden</span></div>

                      <div className="player-add-toolbar">
                        <button className="primary compact" type="button" onClick={() => setShowPlaceholderForm(v=>!v)}>+ Speler toevoegen</button>
                      </div>
                      {showPlaceholderForm && <form className="sheet-form form-stack placeholder-player-form" onSubmit={createPlaceholderPlayer}>
                        <div className="placeholder-heading"><div><p className="eyebrow orange">NIEUWE SPEELSTER</p><h3>Zonder Mijn OG-account</h3></div><span className="placeholder-badge">Voorlopig profiel</span></div>
                        <div className="admin-form-grid"><label>Voornaam<input value={placeholderForm.first_name} onChange={e=>setPlaceholderForm({...placeholderForm,first_name:e.target.value})} required /></label><label>Achternaam<input value={placeholderForm.last_name} onChange={e=>setPlaceholderForm({...placeholderForm,last_name:e.target.value})} required /></label></div>
                        <div className="admin-form-grid"><label>Rugnummer<input value={placeholderForm.jersey_number} onChange={e=>setPlaceholderForm({...placeholderForm,jersey_number:e.target.value})} placeholder="12" /></label><label>Primaire positie<input value={placeholderForm.primary_position} onChange={e=>setPlaceholderForm({...placeholderForm,primary_position:e.target.value})} placeholder="SS" /></label></div>
                        <label>Secundaire posities<input value={placeholderForm.secondary_positions} onChange={e=>setPlaceholderForm({...placeholderForm,secondary_positions:e.target.value})} placeholder="2B, 3B" /><small className="field-help">Meerdere posities scheiden met een komma.</small></label>
                        <div className="admin-form-grid"><label>Gooit<select value={placeholderForm.throws_hand} onChange={e=>setPlaceholderForm({...placeholderForm,throws_hand:e.target.value})}><option value="R">Rechts</option><option value="L">Links</option></select></label><label>Slaat<select value={placeholderForm.bats_side} onChange={e=>setPlaceholderForm({...placeholderForm,bats_side:e.target.value})}><option value="R">Rechts</option><option value="L">Links</option><option value="S">Switch</option></select></label></div>
                        <button className="primary" disabled={busy}>{busy?'Aanmaken…':'Speelster aanmaken'}</button>
                        <small className="field-help">Er is geen e-mailadres nodig. Je kunt dit profiel later aan een echt Mijn OG-account koppelen.</small>
                      </form>}
                      {placeholderFeedback && <div className="push-feedback" role="status">{placeholderFeedback}</div>}

                      <SectionTitle title="Spelers & teamstaf" />
                      <div className="member-list">
                        {currentMemberships.map(membership => {
                          const person = profiles.find(profile => profile.id === membership.profile_id)
                          return <article className="member-row" key={membership.id}>
                            <span className="member-avatar">{initials(person)}</span>
                            <div className="member-copy"><strong>{personName(person)}</strong><small>{person?.jersey_number ? `#${person.jersey_number} · ` : ''}{membership.member_role==='player' ? (person?.is_placeholder ? 'Nog geen Mijn OG-account' : 'Speelster') : staffRoleLabel(membership.team_function || (membership.member_role==='coach'?'head_coach':'team_manager'))}</small>{membership.member_role==='coach' && <span className={`admin-coach-push ${adminPushEnabledIds.has(person?.id)?'active':'inactive'}`}>{adminPushEnabledIds.has(person?.id)?'Meldingen actief':'Meldingen nog niet ingeschakeld'}</span>}{person?.is_placeholder ? <button type="button" className="link-account-inline" onClick={()=>{setLinkPlayer(person);setLinkEmail('');setLinkFeedback('')}}>Account koppelen</button> : <button type="button" className="link-account-inline" onClick={()=>{setUsernamePerson(person);setUsernameValue(person.username||'');setUsernameFeedback('')}}>{person?.username?`@${person.username}`:'Gebruikersnaam instellen'}</button>}</div>
                            <div className="member-role-controls"><select aria-label={`Type van ${personName(person)}`} value={membership.member_role} onChange={e => changeMemberRole(membership.id, e.target.value)} disabled={busy}><option value="player">Speler</option><option value="coach">Coaching</option><option value="staff">Teamstaf</option></select>{membership.member_role !== 'player' && <select aria-label={`Functie van ${personName(person)}`} value={membership.team_function || (membership.member_role==='coach'?'head_coach':'team_manager')} onChange={e=>changeTeamFunction(membership.id,e.target.value)} disabled={busy}>{membership.member_role==='coach'?<><option value="head_coach">Hoofdcoach</option><option value="assistant_coach">Assistent-coach</option><option value="pitching_trainer">Pitching coach</option><option value="catching_trainer">Catching coach</option></>:<><option value="team_manager">Teammanager</option><option value="physio">Fysiotherapeut</option><option value="mental_coach">Mental coach</option><option value="strength_conditioning">Strength & Conditioning</option><option value="video_performance">Video / Performance</option><option value="scorer">Scorer</option><option value="volunteer">Vrijwilliger</option><option value="other">Overig</option></>}</select>}</div>
                            <button className="remove-member" onClick={() => removeMember(membership)} disabled={busy} aria-label={`${personName(person)} verwijderen`}><Icon name="trash" /></button>
                          </article>
                        })}
                        {!currentMemberships.length && <div className="admin-empty">Nog niemand aan dit team gekoppeld.</div>}
                      </div>

                      <SectionTitle title="Persoon aan team koppelen" />
                      <PersonSearch value={memberSearch} onChange={setMemberSearch} placeholder="Zoek persoon" />
                      <div className="available-member-list">
                        {availableProfiles.slice(0, 30).map(person => <article className="available-member-row" key={person.id}>
                          <span className="member-avatar small">{initials(person)}</span>
                          <div className="member-copy"><strong>{personName(person)}</strong><small>{person.jersey_number ? `#${person.jersey_number}` : 'Geen rugnummer'}</small></div>
                          <div className="add-member-actions"><button className="mini-action" disabled={busy} onClick={() => addMember(person.id, 'player')}>+ Speler</button><button className="mini-action coach" disabled={busy} onClick={() => addMember(person.id, 'coach')}>+ Coach</button><button className="mini-action" disabled={busy} onClick={() => addMember(person.id, 'staff')}>+ Teamstaf</button></div>
                        </article>)}
                        {!availableProfiles.length && <div className="admin-empty">Geen beschikbare leden gevonden.</div>}
                      </div>
                    </>}
                  </div>
                )}
              </div></div>
            )}
          </section>
        </div>
      )}
      {linkPlayer && <SettingsModal title="Account koppelen" onClose={()=>{setLinkPlayer(null);setLinkEmail('');setLinkFeedback('')}}>
        <form className="form-stack link-player-form" onSubmit={linkPlaceholderAccount}>
          <div className="link-player-identity"><ProfileAvatar person={linkPlayer} size="small"/><div><strong>{personName(linkPlayer)}</strong><small>{playerSportLine(linkPlayer)}</small></div></div>
          <p className="settings-modal-intro">Koppel een echt e-mailadres aan dit bestaande spelersprofiel. Team, rugnummer, historie en andere gegevens blijven behouden.</p>
          <label>E-mailadres<input type="email" autoComplete="email" value={linkEmail} onChange={e=>setLinkEmail(e.target.value)} placeholder="naam@email.nl" required /></label>
          {linkFeedback && <div className="push-feedback" role="status">{linkFeedback}</div>}
          <button className="primary" disabled={busy}>{busy?'Koppelen…':'E-mailadres koppelen'}</button>
        </form>
      </SettingsModal>}
      {usernamePerson && <SettingsModal title="Gebruikersnaam aanpassen" onClose={()=>{setUsernamePerson(null);setUsernameFeedback('')}}><form className="form-stack" onSubmit={saveUsername}><p className="settings-modal-intro">Stel de gebruikersnaam in voor <strong>{personName(usernamePerson)}</strong>. Inloggen met het e-mailadres blijft ook mogelijk.</p><label>Gebruikersnaam<input value={usernameValue} onChange={e=>setUsernameValue(e.target.value.toLowerCase().replace(/\s+/g,''))} placeholder="bijv. bas13" autoCapitalize="none" autoCorrect="off" minLength="3" maxLength="30" pattern="[a-z0-9._-]+"/><small className="field-help">3–30 tekens: letters, cijfers, punt, streepje of underscore.</small></label>{usernameFeedback&&<div className="push-feedback">{usernameFeedback}</div>}<button className="primary" disabled={busy}>{busy?'Opslaan…':'Gebruikersnaam opslaan'}</button></form></SettingsModal>}
      {editingDirectoryMember&&<SettingsModal title="Lid aanpassen" onClose={()=>setEditingDirectoryMember(null)}><form className="form-stack directory-edit-form" onSubmit={saveDirectoryMember}>
        <div className="admin-form-grid"><label>Voornaam<input value={directoryForm.first_name} onChange={e=>setDirectoryForm({...directoryForm,first_name:e.target.value})} required/></label><label>Achternaam<input value={directoryForm.last_name} onChange={e=>setDirectoryForm({...directoryForm,last_name:e.target.value})} required/></label></div>
        <div className="admin-form-grid"><label>Geboortedatum<input type="date" value={directoryForm.date_of_birth} onChange={e=>setDirectoryForm({...directoryForm,date_of_birth:e.target.value})}/></label><label>Rugnummer<input value={directoryForm.jersey_number} onChange={e=>setDirectoryForm({...directoryForm,jersey_number:e.target.value})}/></label></div>
        <div className="admin-form-grid"><label>Primaire positie<input value={directoryForm.primary_position} onChange={e=>setDirectoryForm({...directoryForm,primary_position:e.target.value})} placeholder="Bijv. SS"/></label><label>Andere posities<input value={directoryForm.secondary_positions} onChange={e=>setDirectoryForm({...directoryForm,secondary_positions:e.target.value})} placeholder="2B, 3B"/></label></div>
        <label>Gebruikersnaam<input value={directoryForm.username} onChange={e=>setDirectoryForm({...directoryForm,username:e.target.value.toLowerCase().replace(/\s+/g,'')})} minLength="3" maxLength="30" pattern="[a-z0-9._-]+"/></label>
        <label>E-mailadres<input type="email" value={directoryForm.email} onChange={e=>setDirectoryForm({...directoryForm,email:e.target.value})} disabled={editingDirectoryMember.is_placeholder} placeholder="naam@email.nl"/><small className="field-help">{editingDirectoryMember.is_placeholder?'Deze persoon heeft nog geen gekoppeld account. Gebruik eerst Account koppelen.':'Wijzigen past ook het inlog-e-mailadres van dit lid aan.'}</small></label>
        {directoryFeedback&&<div className="push-feedback">{directoryFeedback}</div>}<button className="primary" disabled={busy}>{busy?'Opslaan…':'Lidgegevens opslaan'}</button>
      </form></SettingsModal>}
      {passwordPerson&&<SettingsModal title="Wachtwoord wijzigen" onClose={()=>{setPasswordPerson(null);setPasswordForm({password:'',confirm:''});setPasswordFeedback('')}}><form className="form-stack password-admin-form" onSubmit={changeMemberPassword}>
        <p className="settings-modal-intro">Stel een nieuw wachtwoord in voor <strong>{personName(passwordPerson)}</strong>. Het huidige wachtwoord is privé en kan ook door een beheerder niet worden bekeken.</p>
        <label>Nieuw wachtwoord<input type="password" value={passwordForm.password} onChange={e=>setPasswordForm({...passwordForm,password:e.target.value})} autoComplete="new-password" minLength="8" maxLength="72" required/><small className="field-help">Minimaal 8 tekens.</small></label>
        <label>Herhaal nieuw wachtwoord<input type="password" value={passwordForm.confirm} onChange={e=>setPasswordForm({...passwordForm,confirm:e.target.value})} autoComplete="new-password" minLength="8" maxLength="72" required/></label>
        {passwordFeedback&&<div className="push-feedback" role="alert">{passwordFeedback}</div>}
        <button className="primary" disabled={busy}>{busy?'Wijzigen…':'Nieuw wachtwoord opslaan'}</button>
      </form></SettingsModal>}
    </>
  )
}

export function AdminMenuItem({ icon, title, subtitle, onClick }) {
  return <button className="admin-menu-item" onClick={onClick}><span className="admin-menu-icon"><Icon name={icon} /></span><span><strong>{title}</strong><small>{subtitle}</small></span><Icon name="chevron" /></button>
}
