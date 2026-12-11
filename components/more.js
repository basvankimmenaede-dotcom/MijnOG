'use client'

import { DialogFocus } from './dialog-focus'

import { useEffect, useState } from 'react'
import { normalizeFoysFeedUrl } from '../lib/events'
import { formatMessageDate, formatShortDate, formatTimeRange, messageIcon } from '../lib/format'
import { compressImage } from '../lib/images'
import { cleanPosition, cleanPositions, staffRoleLabel } from '../lib/people'
import { urlBase64ToUint8Array } from '../lib/push-client'
import { supabase } from '../lib/supabase'
import { AdminPanel } from './admin'
import { ImageCropModal } from './images'
import { EmptyState, Icon, ProfileAvatar, PushOnboarding, ScreenHeader, SettingsModal, SettingsRow } from './ui'

export function More({ session, profile, teams, competitions = [], calendar, attendance = [], gameAttendance = [], trainingEvents = [], calendarEvents = [], memberships = [], gameStats = [], measurements = [], pitchingStats = [], playerCards = [], playerCardMetrics = [], onSaved, onMessage }) {
  const [icsUrl, setIcsUrl] = useState(calendar?.ics_url ?? '')
  const [firstName, setFirstName] = useState(profile?.first_name ?? '')
  const [lastName, setLastName] = useState(profile?.last_name ?? '')
  const [calendarBusy, setCalendarBusy] = useState(false)
  const [profileBusy, setProfileBusy] = useState(false)
  const [passwordBusy, setPasswordBusy] = useState(false)
  const [settingsView, setSettingsView] = useState(null)
  const [avatarBusy, setAvatarBusy] = useState(false)
  const [avatarCropFile, setAvatarCropFile] = useState(null)
  const [taskInvitations,setTaskInvitations]=useState([])
  const [taskBusy,setTaskBusy]=useState(false)

  useEffect(() => setIcsUrl(calendar?.ics_url ?? ''), [calendar])
  useEffect(() => { setFirstName(profile?.first_name ?? ''); setLastName(profile?.last_name ?? '') }, [profile])
  useEffect(()=>{if(settingsView==='tasks')supabase.from('member_task_invitations').select('*,teams(id,name)').eq('profile_id',session.user.id).order('created_at',{ascending:false}).then(({data})=>setTaskInvitations(data||[]))},[settingsView])

  const displayName = [profile?.first_name, profile?.last_name].filter(Boolean).join(' ').trim() || 'Naam nog niet ingesteld'
  const teamLine = teams.length ? `${teams.map(team => team.name).join(' · ')}${profile?.jersey_number ? ` · #${profile.jersey_number}` : ''}` : (profile?.jersey_number ? `#${profile.jersey_number}` : 'Nog geen team gekoppeld')

  async function saveProfile() {
    setProfileBusy(true)
    onMessage('')
    const { error } = await supabase.from('profiles').update({ first_name: firstName.trim(), last_name: lastName.trim() }).eq('id', session.user.id)
    setProfileBusy(false)
    if (error) onMessage(`Profiel opslaan mislukt: ${error.message}`)
    else { onMessage('Profiel opgeslagen ✓'); setSettingsView(null); onSaved() }
  }

  function cancelProfileEdit() {
    setFirstName(profile?.first_name ?? '')
    setLastName(profile?.last_name ?? '')
    setSettingsView(null)
  }

  async function sendPasswordReset() {
    setPasswordBusy(true)
    onMessage('')
    const { error } = await supabase.auth.resetPasswordForEmail(session.user.email, {
      redirectTo: `${process.env.NEXT_PUBLIC_APP_URL || 'https://mijn-og-v2.vercel.app'}/`
    })
    setPasswordBusy(false)
    if (error) onMessage(`Resetmail versturen mislukt: ${error.message}`)
    else onMessage('Resetmail verstuurd. Controleer je e-mail.')
  }

  async function saveCalendar() {
    const url = normalizeFoysFeedUrl(icsUrl)
    if (!url) {
      onMessage('Dit lijkt geen geldige FOYS-link.')
      return
    }
    setCalendarBusy(true)
    onMessage('')
    try {
      const { error } = await supabase.from('calendar_connections').upsert({
        profile_id: session.user.id,
        provider: 'foys',
        ics_url: url,
        is_active: true,
        updated_at: new Date().toISOString()
      }, { onConflict: 'profile_id,provider' })
      if (error) throw error

      // v3.2.17: opslaan van een FOYS-link start direct de centrale import.
      // De gebruiker hoeft dus niet meer apart op 'Wedstrijden nu synchroniseren' te drukken.
      if (!session?.access_token) throw new Error('FOYS-link is opgeslagen, maar de sessie kon de synchronisatie niet starten.')
      const response = await fetch('/api/calendar', {
        headers: { Authorization: `Bearer ${session.access_token}` },
        cache: 'no-store'
      })
      const payload = await response.json()
      if (!response.ok) throw new Error(payload.error || 'FOYS-link is opgeslagen, maar synchroniseren is mislukt.')

      const failed = Number(payload.feedsFailed || 0)
      const firstFeedError = payload.feedErrors?.[0]?.error
      onMessage(`FOYS gekoppeld en gesynchroniseerd ✓ ${payload.synced || 0} wedstrijd${Number(payload.synced || 0) === 1 ? '' : 'en'} verwerkt${payload.skipped ? ` · ${payload.skipped} niet gekoppeld` : ''}${failed ? ` · ${failed} feed${failed===1?'':'s'} mislukt${firstFeedError ? ` (${firstFeedError})` : ''}` : ''}.`)
      setSettingsView(null)
      onSaved()
    } catch (error) {
      onMessage(`FOYS koppelen/synchroniseren mislukt: ${error.message}`)
    } finally {
      setCalendarBusy(false)
    }
  }

  async function syncCalendarNow() {
    if (!session?.access_token) return
    setCalendarBusy(true)
    onMessage('')
    try {
      const response = await fetch('/api/calendar', {
        headers: { Authorization: `Bearer ${session.access_token}` },
        cache: 'no-store'
      })
      const payload = await response.json()
      if (!response.ok) throw new Error(payload.error || 'FOYS kon niet worden gesynchroniseerd.')
      const failed = Number(payload.feedsFailed || 0)
      const firstFeedError = payload.feedErrors?.[0]?.error
      onMessage(`FOYS databron bijgewerkt: ${payload.synced || 0} wedstrijd${Number(payload.synced || 0) === 1 ? '' : 'en'} verwerkt · ${payload.feeds || 0} feed${Number(payload.feeds || 0) === 1 ? '' : 's'} gecontroleerd${payload.skipped ? ` · ${payload.skipped} niet gekoppeld` : ''}${failed ? ` · ${failed} feed${failed===1?'':'s'} mislukt${firstFeedError ? ` (${firstFeedError})` : ''}` : ''}.`)
      await onSaved()
    } catch (error) {
      onMessage(`FOYS synchroniseren mislukt: ${error.message}`)
    } finally {
      setCalendarBusy(false)
    }
  }

  async function removeCalendar() {
    if (!calendar) return
    setCalendarBusy(true)
    onMessage('')
    const { error } = await supabase.from('calendar_connections').delete().eq('id', calendar.id).eq('profile_id', session.user.id)
    setCalendarBusy(false)
    if (error) onMessage(`Koppeling verwijderen mislukt: ${error.message}`)
    else { setIcsUrl(''); setSettingsView(null); onMessage('KNBSB-agenda ontkoppeld.'); onSaved() }
  }

  async function uploadOwnAvatar(file) {
    if (!file) return
    setAvatarBusy(true)
    onMessage('')
    try {
      const blob = file.type === 'image/webp' ? file : await compressImage(file, { maxWidth: 512, maxHeight: 512, maxBytes: 100 * 1024, square: true })
      const path = `${session.user.id}/profile.webp`
      const { error: uploadError } = await supabase.storage.from('avatars').upload(path, blob, { contentType: 'image/webp', upsert: true })
      if (uploadError) throw uploadError
      const { data } = supabase.storage.from('avatars').getPublicUrl(path)
      const url = `${data.publicUrl}?v=${Date.now()}`
      const { error } = await supabase.rpc('set_profile_avatar', { target_profile_id: session.user.id, new_url: url })
      if (error) throw error
      onMessage('Profielfoto opgeslagen ✓')
      await onSaved()
    } catch (error) { onMessage(`Profielfoto uploaden mislukt: ${error.message}`) }
    setAvatarBusy(false)
  }

  async function signOut() { await supabase.auth.signOut() }
  async function respondTask(invitation,status){setTaskBusy(true);const {error}=await supabase.rpc('respond_member_task_invitation',{invitation_id:invitation.id,new_status:status});if(error)onMessage(error.message);else{setTaskInvitations(rows=>rows.map(row=>row.id===invitation.id?{...row,status}:row));onMessage(status==='accepted'?'Taak geaccepteerd ✓':'Taak afgewezen.')}setTaskBusy(false)}

  return (<>
    {avatarCropFile && <ImageCropModal file={avatarCropFile} shape="circle" onClose={() => setAvatarCropFile(null)} onSave={async blob => { setAvatarCropFile(null); await uploadOwnAvatar(blob) }} />}
    <section>
      <ScreenHeader title="Profiel" />

      <article className="profile-card profile-card-with-photo">
        <div className="profile-avatar-control">
          <ProfileAvatar person={profile} size="profile" />
          <label className="avatar-change-button" title="Profielfoto aanpassen"><Icon name="camera" /><input type="file" accept="image/*" disabled={avatarBusy} onChange={e => { const file=e.target.files?.[0]; if(file) setAvatarCropFile(file); e.target.value='' }} /></label>
        </div>
        <div className="profile-copy"><h2>{displayName}</h2><p>{teamLine}</p><div className="profile-inline-actions"><button type="button" className="profile-action-button primary-profile-action" onClick={() => setSettingsView('personal')}><Icon name="edit" /> Gegevens aanpassen</button></div></div>
      </article>

      <PushOnboarding session={session} onOpen={()=>setSettingsView('notifications')} />

      <div className="settings-list">
        <SettingsRow icon="person" title="Persoonlijke gegevens" subtitle={session.user.email} onClick={() => setSettingsView('personal')} />
        <SettingsRow icon="lock" title="Wachtwoord" subtitle="Wachtwoord wijzigen via resetmail" onClick={() => setSettingsView('password')} />
        <SettingsRow icon="bell" title="Meldingen" subtitle="Pushmeldingen instellen" onClick={() => setSettingsView('notifications')} />
        <SettingsRow icon="people" title="Taken & functies" subtitle="Bekijk club- en teamuitnodigingen" status={taskInvitations.some(row=>row.status==='invited')?'Nieuw':null} onClick={() => setSettingsView('tasks')} />
        <SettingsRow icon="link" title="Koppelingen" subtitle={calendar ? 'FOYS databron gekoppeld' : 'FOYS databron toevoegen'} status={calendar ? 'Databron actief' : null} onClick={() => setSettingsView('calendar')} />
        <SettingsRow icon="info" title="Over Mijn OG" subtitle="Versie 3.3.0" onClick={() => setSettingsView('about')} />
      </div>

      {profile?.role === 'admin' && <AdminPanel session={session} onMessage={onMessage} onChanged={onSaved} />}

      <button className="logout-button" onClick={signOut}><Icon name="logout" /> Uitloggen</button>
    </section>

    {settingsView && <SettingsModal title={settingsView === 'personal' ? 'Persoonlijke gegevens' : settingsView === 'password' ? 'Wachtwoord' : settingsView === 'notifications' ? 'Meldingen' : settingsView === 'calendar' ? 'Koppelingen' : settingsView==='tasks'?'Taken & functies':'Over Mijn OG'} onClose={() => { if (settingsView === 'personal') { setFirstName(profile?.first_name ?? ''); setLastName(profile?.last_name ?? '') } setSettingsView(null) }}>
      {settingsView === 'personal' && <div className="form-stack">
        <p className="settings-modal-intro">Pas hier je naam aan. Je e-mailadres blijft gekoppeld aan je account.</p>
        <label>Voornaam<input value={firstName} onChange={e => setFirstName(e.target.value)} autoComplete="given-name" /></label>
        <label>Achternaam<input value={lastName} onChange={e => setLastName(e.target.value)} autoComplete="family-name" /></label>
        <div className="profile-sport-readonly"><div><span>Rugnummer</span><strong>{profile?.jersey_number||'Niet ingesteld'}</strong></div><div><span>Primaire positie</span><strong>{cleanPosition(profile?.primary_position)||'Niet ingesteld'}</strong></div><div><span>Andere posities</span><strong>{cleanPositions(profile?.secondary_positions||[]).join(', ')||'Niet ingesteld'}</strong></div><div><span>Gooit</span><strong>{profile?.throws_hand==='L'?'Links':profile?.throws_hand==='R'?'Rechts':'Niet ingesteld'}</strong></div><div><span>Slaat</span><strong>{profile?.bats_side==='S'?'Switch':profile?.bats_side==='L'?'Links':profile?.bats_side==='R'?'Rechts':'Niet ingesteld'}</strong></div></div>
        <p className="profile-sport-note">Rugnummer, posities, gooien en slaan worden door je coach beheerd.</p>
        <label>E-mailadres<input value={session.user.email || ''} disabled /></label>
        <button className="primary" onClick={saveProfile} disabled={profileBusy}>{profileBusy ? 'Opslaan…' : 'Opslaan'}</button>
        <button className="secondary" onClick={cancelProfileEdit}>Annuleren</button>
      </div>}

      {settingsView === 'password' && <div className="settings-modal-stack">
        <p className="settings-modal-intro">We sturen een beveiligde resetlink naar <strong>{session.user.email}</strong>. Via die link kies je een nieuw wachtwoord.</p>
        <button className="primary" onClick={sendPasswordReset} disabled={passwordBusy}>{passwordBusy ? 'Versturen…' : 'Stuur resetmail'}</button>
      </div>}

      {settingsView === 'notifications' && <PushSettings session={session} profile={profile} onMessage={onMessage} />}

      {settingsView==='tasks'&&<div className="task-invitation-list">{taskInvitations.map(invitation=><article className={`task-invitation-card ${invitation.status}`} key={invitation.id}><div><span>{invitation.teams?.name||'Hele club'}</span><strong>{staffRoleLabel(invitation.task_role)}</strong>{invitation.note&&<small>{invitation.note}</small>}</div>{invitation.status==='invited'?<div className="task-invitation-actions"><button className="secondary" disabled={taskBusy} onClick={()=>respondTask(invitation,'declined')}>Afwijzen</button><button className="primary" disabled={taskBusy} onClick={()=>respondTask(invitation,'accepted')}>Accepteren</button></div>:<span className={`task-status ${invitation.status}`}>{invitation.status==='accepted'?'Geaccepteerd':'Afgewezen'}</span>}</article>)}{!taskInvitations.length&&<div className="admin-empty">Je hebt nog geen taakuitnodigingen.</div>}</div>}

      {settingsView === 'calendar' && <div className="form-stack">
        <p className="settings-modal-intro">FOYS gebruiken we uitsluitend als databron. Een gekoppelde feed levert wedstrijdinformatie aan onze eigen database; alle leden zien daarna dezelfde Mijn OG-kalender. Een persoonlijke koppeling is dus niet nodig om wedstrijden te kunnen zien.</p>
        <label>FOYS ICS-link<textarea rows="4" value={icsUrl} onChange={e => setIcsUrl(e.target.value)} placeholder="Plak hier je persoonlijke FOYS ICS-link" /></label>
        <button className="primary" onClick={saveCalendar} disabled={calendarBusy}>{calendarBusy ? 'Bezig…' : calendar ? 'Koppeling bijwerken' : 'Agenda koppelen'}</button>
        {calendar && <button className="secondary orange-outline" onClick={syncCalendarNow} disabled={calendarBusy}>Wedstrijden nu synchroniseren</button>}
        {calendar && <button className="disconnect-calendar-button" onClick={removeCalendar} disabled={calendarBusy}><Icon name="trash" /> Koppeling verwijderen</button>}
      </div>}

      {settingsView === 'about' && <div className="about-settings">
        <img src="/og-logo.png" alt="Onze Gezellen" />
        <p className="eyebrow orange">MIJN OG</p>
        <h3>Versie 3.3.0</h3>
        <p>De persoonlijke clubomgeving voor teams, trainingen, aanwezigheid, agenda en meldingen.</p>
        <div className="about-version-row"><span>Pushmeldingen</span><strong>Actief</strong></div>
        <div className="about-version-row"><span>FOYS databron</span><strong>{calendar ? 'Dit account levert een feed' : 'Geen persoonlijke feed'}</strong></div>
      </div>}
    </SettingsModal>}
  </>)
}

export function PushSettings({ session, profile, onMessage }) {
  const [supported, setSupported] = useState(true)
  const [permission, setPermission] = useState('default')
  const [enabled, setEnabled] = useState(false)
  const [busy, setBusy] = useState(false)
  const [testing, setTesting] = useState(false)
  const [pushFeedback, setPushFeedback] = useState('')
  const [installed, setInstalled] = useState(true)
  const [preferences,setPreferences]=useState({activities:true,team_messages:true,substitute_requests:true,maybe_reminders:true,staff_requests:true})
  const [preferenceBusy,setPreferenceBusy]=useState('')

  useEffect(() => {
    if (typeof window === 'undefined') return
    const canPush = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
    setSupported(canPush)
    setPermission(canPush ? Notification.permission : 'unsupported')
    const standalone = window.matchMedia?.('(display-mode: standalone)').matches || window.navigator.standalone === true
    const isiOS = /iphone|ipad|ipod/i.test(window.navigator.userAgent)
    setInstalled(!isiOS || standalone)
    if (!canPush) return
    navigator.serviceWorker.register('/sw.js').then(async registration => {
      const subscription = await registration.pushManager.getSubscription()
      setEnabled(Boolean(subscription))
    }).catch(() => setSupported(false))
  }, [])

  useEffect(()=>{
    if(!session?.user?.id)return
    supabase.from('notification_preferences').select('activities,team_messages,substitute_requests,maybe_reminders,staff_requests').eq('profile_id',session.user.id).maybeSingle().then(({data,error})=>{
      if(data)setPreferences(data)
      else if(error&&!/does not exist|schema cache/i.test(error.message||''))setPushFeedback(`Voorkeuren laden mislukt: ${error.message}`)
    })
  },[session?.user?.id])

  async function togglePreference(key){
    const next={...preferences,[key]:!preferences[key]}
    setPreferenceBusy(key);setPushFeedback('')
    const {error}=await supabase.from('notification_preferences').upsert({profile_id:session.user.id,...next,updated_at:new Date().toISOString()},{onConflict:'profile_id'})
    setPreferenceBusy('')
    if(error)return setPushFeedback(`Voorkeur opslaan mislukt: ${error.message}`)
    setPreferences(next)
  }

  async function enablePush() {
    if (!supported) return
    if (!installed) {
      onMessage('Voeg Mijn OG op iPhone eerst toe aan je beginscherm en open de app daarna vanaf het icoon.')
      return
    }
    const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY
    if (!publicKey) {
      onMessage('De publieke push-sleutel ontbreekt in Vercel.')
      return
    }
    setBusy(true); onMessage('')
    try {
      const result = await Notification.requestPermission()
      setPermission(result)
      if (result !== 'granted') throw new Error('Meldingstoestemming is niet gegeven.')
      const registration = await navigator.serviceWorker.register('/sw.js')
      await navigator.serviceWorker.ready
      let subscription = await registration.pushManager.getSubscription()
      if (!subscription) {
        subscription = await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(publicKey) })
      }
      const json = subscription.toJSON()
      const { error } = await supabase.from('push_subscriptions').upsert({
        profile_id: session.user.id,
        endpoint: subscription.endpoint,
        p256dh: json.keys?.p256dh,
        auth: json.keys?.auth,
        user_agent: navigator.userAgent,
        enabled: true,
        updated_at: new Date().toISOString()
      }, { onConflict: 'endpoint' })
      if (error) throw error
      setEnabled(true)
      onMessage('Pushmeldingen zijn ingeschakeld.')
    } catch (error) {
      onMessage(`Pushmeldingen inschakelen mislukt: ${error.message}`)
    } finally { setBusy(false) }
  }

  async function disablePush() {
    setBusy(true); onMessage('')
    try {
      const registration = await navigator.serviceWorker.getRegistration('/sw.js') || await navigator.serviceWorker.ready
      const subscription = await registration.pushManager.getSubscription()
      if (subscription) {
        await supabase.from('push_subscriptions').delete().eq('profile_id', session.user.id).eq('endpoint', subscription.endpoint)
        await subscription.unsubscribe()
      } else {
        await supabase.from('push_subscriptions').delete().eq('profile_id', session.user.id)
      }
      setEnabled(false)
      onMessage('Pushmeldingen zijn uitgeschakeld.')
    } catch (error) { onMessage(`Uitschakelen mislukt: ${error.message}`) }
    finally { setBusy(false) }
  }

  async function sendTest() {
    setTesting(true); setPushFeedback('Serverpush wordt verstuurd…'); onMessage('')
    try {
      const response = await fetch('/api/push/test', { method: 'POST', headers: { Authorization: `Bearer ${session.access_token}` } })
      const payload = await response.json()
      if (!response.ok) throw new Error(payload.error || 'Testmelding kon niet worden verstuurd.')
      const text = payload.sent ? 'Testmelding verstuurd.' : 'Geen actieve pushinschrijving gevonden.'
      setPushFeedback(text)
    } catch (error) { const text = `Testmelding mislukt: ${error.message}`; setPushFeedback(text); onMessage(text) }
    finally { setTesting(false) }
  }


  const preferenceRows=[
    ['activities','Activiteiten','Wijzigingen en herinneringen voor trainingen en wedstrijden.'],
    ['team_messages','Teamberichten','Nieuwe berichten van coaches en clubbeheer.'],
    ['substitute_requests','Invallersverzoeken','Verzoeken en uitnodigingen om mee te spelen.'],
    ['maybe_reminders','Status Misschien','Herinnering om je aanwezigheid definitief door te geven.'],
    ['staff_requests','Vrijwilligersverzoeken','Uitnodigingen voor begeleiding, scoring of andere taken.']
  ]
  return <section className="notification-panel settings-popup-content">
    <p className="settings-modal-intro">Beheer welke pushmeldingen je ontvangt.</p>
    {!supported ? <div className="push-callout"><strong>Niet ondersteund</strong><p>Deze browser ondersteunt web-push niet.</p></div> : !installed ? <div className="push-callout"><strong>Installeer Mijn OG eerst</strong><p>Open Safari → Deel → Zet op beginscherm. Open Mijn OG daarna via het nieuwe icoon.</p></div> : <>
      <div className="push-status"><span className={`push-status-mark ${enabled ? 'on' : ''}`}><Icon name="bell" /></span><div><strong>{enabled ? 'Actief' : permission==='denied' ? 'Geblokkeerd' : 'Uitgeschakeld'}</strong><small>{enabled?'Je ontvangt belangrijke teamupdates.':permission==='denied'?'Sta meldingen opnieuw toe via de instellingen van je browser of telefoon.':'Zet meldingen aan om niets te missen.'}</small></div></div>
      <div className="push-actions">
        {!enabled ? <button type="button" className="primary" onClick={enablePush} disabled={busy}>{busy ? 'Inschakelen…' : 'Meldingen inschakelen'}</button> : <button type="button" className="secondary" onClick={disablePush} disabled={busy}>{busy ? 'Uitschakelen…' : 'Meldingen uitschakelen'}</button>}
        {enabled && profile?.role === 'admin' && <button type="button" className="secondary" onClick={sendTest} disabled={testing}>{testing ? 'Versturen…' : 'Stuur testmelding naar mij'}</button>}
      </div>
      {pushFeedback && <div className="push-feedback" role="status" aria-live="polite">{pushFeedback}</div>}
      <div className="notification-preferences"><div className="notification-preferences-head"><strong>Meldingstypen</strong><small>Je keuzes gelden op al je apparaten.</small></div>{preferenceRows.map(([key,title,description])=><div className="notification-preference-row" key={key}><span><strong>{title}</strong><small>{description}</small></span><button type="button" className={`preference-switch ${preferences[key]?'on':''}`} role="switch" aria-checked={preferences[key]} aria-label={`${title} ${preferences[key]?'uitschakelen':'inschakelen'}`} disabled={preferenceBusy===key} onClick={()=>togglePreference(key)}><i/></button></div>)}</div>
    </>}
  </section>
}

export function NotificationInbox({ messages = [], teams = [], onClose }) {
  const teamMap = Object.fromEntries(teams.map(t => [String(t.id), t.name]))
  return <div className="settings-modal-backdrop" onMouseDown={e => { if(e.target===e.currentTarget) onClose() }}><section className="settings-modal notification-inbox" role="dialog" aria-modal="true" aria-label="Meldingen"><DialogFocus onClose={onClose}/><header className="settings-modal-header"><h2>Meldingen</h2><button className="sheet-icon-button" onClick={onClose} aria-label="Sluiten"><Icon name="close"/></button></header><div className="settings-modal-body">{messages.length ? <div className="inbox-list">{messages.map(msg => <article key={msg.id}><span className="news-icon"><Icon name={messageIcon(msg.kind)}/></span><div><strong>{msg.title}</strong><p>{msg.body}</p><small>{teamMap[String(msg.team_id)] || 'Mijn OG'} · {formatMessageDate(msg.created_at)}</small></div></article>)}</div> : <EmptyState icon="bell" title="Geen meldingen" text="Nieuwe teamberichten verschijnen hier." />}</div></section></div>
}

export function TeamMessageComposer({ session, teams, onSaved, onMessage }) {
  const eligible = teams.filter(t => t.member_role === 'coach')
  const [open,setOpen]=useState(false), [busy,setBusy]=useState(false), [feedback,setFeedback]=useState('')
  const [form,setForm]=useState({team_id:String((eligible[0]||teams[0])?.id||''),kind:'general',title:'',body:'',push:true})
  if (!teams.length) return null
  async function send(){
    if(!form.team_id || !form.title.trim() || !form.body.trim()) return onMessage('Vul team, titel en bericht in.')
    setBusy(true)
    const {error}=await supabase.from('team_messages').insert({team_id:Number(form.team_id),kind:form.kind,title:form.title.trim(),body:form.body.trim(),created_by:session.user.id,push_sent:false})
    if(error){setBusy(false);return onMessage(error.message)}
    if(form.push){ try { await fetch('/api/push/team-message',{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${session.access_token}`},body:JSON.stringify({teamId:Number(form.team_id),title:form.title.trim(),body:form.body.trim()})}) } catch {} }
    setBusy(false);setOpen(false);setForm(v=>({...v,title:'',body:''}));await onSaved()
  }
  return <><button className="settings-row" onClick={()=>setOpen(true)}><span className="settings-icon"><Icon name="bell"/></span><span className="settings-copy"><strong>Teambericht plaatsen</strong><small>Regen, spullen, wijzigingen of annulering</small></span><Icon name="chevron"/></button>{open&&<SettingsModal title="Nieuw teambericht" onClose={()=>setOpen(false)}><div className="form-stack"><label>Aan<select value={form.team_id} onChange={e=>setForm({...form,team_id:e.target.value})}>{teams.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}</select></label><label>Soort<select value={form.kind} onChange={e=>setForm({...form,kind:e.target.value})}><option value="rain">Regen / locatie</option><option value="gear">Speciale spullen</option><option value="change">Wijziging</option><option value="cancel">Annulering</option><option value="general">Algemeen</option></select></label><label>Titel<input value={form.title} onChange={e=>setForm({...form,title:e.target.value})}/></label><label>Bericht<textarea rows="4" value={form.body} onChange={e=>setForm({...form,body:e.target.value})}/></label><label className="repeat-toggle"><span><strong>Stuur als pushmelding</strong><small>Spelers ontvangen dit direct op hun telefoon</small></span><input type="checkbox" checked={form.push} onChange={e=>setForm({...form,push:e.target.checked})}/></label><button className="primary" disabled={busy} onClick={send}>{busy?'Versturen…':'Bericht plaatsen'}</button></div></SettingsModal>}</>
}

export function TrainingOverview({ events = [], attendance = [], profiles = [], memberships = [], onClose }) {
  const upcoming = events.slice().sort((a,b)=>new Date(a.start)-new Date(b.start)).slice(0,20)
  return <div className="settings-modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)onClose()}}><section className="settings-modal training-overview-modal" role="dialog" aria-modal="true" aria-label="Centraal trainingsoverzicht"><DialogFocus onClose={onClose}/><header className="settings-modal-header"><h2>Centraal trainingsoverzicht</h2><button className="sheet-icon-button" onClick={onClose} aria-label="Sluiten"><Icon name="close"/></button></header><div className="settings-modal-body"><p className="settings-modal-intro">Alle komende trainingen en direct hoeveel spelers aanwezig zijn.</p><div className="overview-list">{upcoming.map(ev=>{const rows=attendance.filter(a=>String(a.event_id)===String(ev.id));const yes=rows.filter(a=>a.status==='present'||a.status==='late').length;const late=rows.filter(a=>a.status==='late').length;const maybe=rows.filter(a=>a.status==='maybe').length;const memberIds=new Set(memberships.filter(m=>(ev.teamIds||[ev.teamId]).map(String).includes(String(m.team_id))).map(m=>m.profile_id));return <article key={ev.id}><div><strong>{ev.title}</strong><span>{formatShortDate(ev.start)} · {formatTimeRange(ev.start,ev.end)}</span><small>{(ev.teams||[]).map(t=>t.name).join(' · ') || ev.location || 'Training'}</small></div><div className="overview-counts"><strong>{yes}/{memberIds.size || '–'}</strong><span>aanwezig</span>{late>0&&<small>{late} te laat</small>}{maybe>0&&<small>{maybe} misschien</small>}</div></article>})}{!upcoming.length&&<p className="muted">Geen trainingen gevonden.</p>}</div></div></section></div>
}
