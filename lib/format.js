export function normalizeMatchText(value) {
  return String(value || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,' ').replace(/\s+/g,' ').trim()
}

export function messageIcon(kind){ return kind==='rain'?'cloud':kind==='gear'?'trophy':kind==='cancel'?'close':kind==='change'?'clock':'bell' }

export function formatMessageDate(value){ if(!value)return ''; return new Date(value).toLocaleString('nl-NL',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'}) }

export function formatTravelMinutes(minutes) {
  const n = Number(minutes)
  if (!Number.isFinite(n)) return ''
  if (n < 60) return `${n} min`
  const hours = Math.floor(n/60)
  const mins = n%60
  return `${hours} uur${mins ? ` ${mins} min` : ''}`
}

export function googleMapsRouteUrl(location, fallbackDestination='') {
  if (location?.maps_url) return location.maps_url
  const origin = encodeURIComponent('Onze Gezellen, Van der Aartweg 16, Haarlem')
  const destination = encodeURIComponent(location?.address || fallbackDestination || '')
  return `https://www.google.com/maps/dir/?api=1&origin=${origin}&destination=${destination}&travelmode=driving`
}

export function iconNameForTab(tab) {
  return { Home: 'home', Agenda: 'calendar', Stats: 'stats', Coach: 'clipboard', Beheer:'clipboard', Team: 'team', Meer: 'more' }[tab]
}

export function capitalize(value = '') { return value ? value.charAt(0).toUpperCase() + value.slice(1) : '' }

export function formatSeasonRange(season) {
  if (!season?.starts_on && !season?.ends_on) return 'Geen datums ingesteld'
  const fmt = value => value ? new Date(`${value}T12:00:00`).toLocaleDateString('nl-NL', { day: 'numeric', month: 'short', year: 'numeric' }).replace('.', '') : null
  if (season.starts_on && season.ends_on) return `${fmt(season.starts_on)} – ${fmt(season.ends_on)}`
  return fmt(season.starts_on || season.ends_on)
}

export function formatLongDate(value) {
  return capitalize(new Date(value).toLocaleDateString('nl-NL', { weekday: 'long', day: 'numeric', month: 'long' }))
}

export function formatShortDate(value) {
  return capitalize(new Date(value).toLocaleDateString('nl-NL', { weekday: 'long', day: 'numeric', month: 'short' }).replace('.', ''))
}

export function formatTimeRange(start, end) {
  const startText = new Date(start).toLocaleTimeString('nl-NL', { hour: '2-digit', minute: '2-digit' })
  if (!end) return startText
  const endText = new Date(end).toLocaleTimeString('nl-NL', { hour: '2-digit', minute: '2-digit' })
  return `${startText} – ${endText}`
}

export function formatClock(value) { return value ? new Date(value).toLocaleTimeString('nl-NL', { hour:'2-digit', minute:'2-digit' }) : '' }

export function toDateInput(value) { if (!value) return ''; const d=new Date(value); const y=d.getFullYear(); const m=String(d.getMonth()+1).padStart(2,'0'); const day=String(d.getDate()).padStart(2,'0'); return `${y}-${m}-${day}` }

export function toTimeInput(value) { if (!value) return ''; const d=new Date(value); return `${String(d.getHours()).padStart(2,'0')}:${String(d.getMinutes()).padStart(2,'0')}` }

export function combineDateTime(date,time) { return new Date(`${date}T${time}:00`).toISOString() }
