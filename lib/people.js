export const LINEUP_FIELD_POSITIONS = ['LF','CF','RF','SS','2B','3B','P','1B','C']

export function normalizePlayerPositions(person) {
  const values = []
  if (person?.primary_position) values.push(String(person.primary_position).toUpperCase())
  const secondary = Array.isArray(person?.secondary_positions) ? person.secondary_positions : String(person?.secondary_positions || '').split(/[,;/|]+/)
  secondary.forEach(value => { const clean=String(value||'').trim().toUpperCase(); if(clean) values.push(clean) })
  return values
}

export function staffRoleLabel(role) {
  return ({trainer:'Coach',head_coach:'Hoofdcoach',assistant_coach:'Assistent-coach',pitching_trainer:'Pitching coach',catching_trainer:'Catching coach',scorer:'Scorer',team_manager:'Teammanager',physio:'Fysiotherapeut',mental_coach:'Mental coach',strength_conditioning:'Strength & Conditioning',video_performance:'Video / Performance',volunteer:'Vrijwilliger',begeleider:'Begeleider',other:'Overig'})[role] || role || 'Vrijwilliger'
}

export function comparePlayersByJersey(a,b) {
  const an=Number.parseInt(a?.jersey_number,10), bn=Number.parseInt(b?.jersey_number,10)
  const av=Number.isFinite(an)?an:Number.MAX_SAFE_INTEGER, bv=Number.isFinite(bn)?bn:Number.MAX_SAFE_INTEGER
  return av-bv || personName(a).localeCompare(personName(b),'nl')
}

export function teamDisplayName(person) {
  if (!person) return 'Onbekend'
  const first=(person.first_name || '').trim()
  const last=(person.last_name || '').trim()
  if (!last) return first || 'Onbekend'
  return `${first ? `${first.charAt(0).toUpperCase()}. ` : ''}${last}`
}

export function personMatchesSearch(person, rawQuery, extra='') {
  const query=(rawQuery||'').trim().toLowerCase()
  if(query.length<3)return true
  if(!person)return false
  const haystack=[personName(person),person.username,person.email,person.jersey_number,person.primary_position,...(person.secondary_positions||[]),extra].filter(Boolean).join(' ').toLowerCase()
  return haystack.includes(query)
}

export function translateRole(role) {
  return { player: 'speler', coach: 'coach', staff: 'staff', admin: 'beheerder' }[role] || role || 'lid'
}

export function cleanPosition(value) {
  const raw=String(value || '').normalize('NFKC').toUpperCase().trim()
  // Positievelden horen alleen uit letters/cijfers te bestaan (CF, SS, 2B, etc.).
  // Door alles daarbuiten te verwijderen verdwijnen ook $, €, £ en andere vreemde prefix/suffix tekens definitief uit de UI.
  return raw.replace(/[^A-Z0-9]/g, '')
}

export function cleanPositions(values = []) {
  return values.map(cleanPosition).filter(Boolean)
}

export function playerSportLine(person) {
  if (!person) return 'Spelersgegevens nog niet ingesteld'
  const positions=cleanPositions([person.primary_position,...(person.secondary_positions||[])]).join(' / ')
  const bits=[]
  if(positions) bits.push(positions)
  if(person.throws_hand) bits.push(`gooit ${person.throws_hand==='L'?'L':'R'}`)
  if(person.bats_side) bits.push(`slaat ${person.bats_side==='S'?'S':person.bats_side==='L'?'L':'R'}`)
  return bits.join(' · ') || 'Spelersgegevens nog niet ingesteld'
}

export function personName(profile) {
  if (!profile) return 'Onbekend lid'
  return [profile.first_name, profile.last_name].filter(Boolean).join(' ').trim() || 'Naam nog niet ingesteld'
}

export function initials(profile) {
  const parts = [profile?.first_name, profile?.last_name].filter(Boolean)
  if (!parts.length) return 'OG'
  return parts.map(part => part[0]).join('').slice(0, 2).toUpperCase()
}

const rosterCollator=new Intl.Collator('nl-NL',{sensitivity:'base',numeric:true})
export function comparePeopleByLastName(a,b){
  const surname=p=>String(p?.last_name||'').trim()
  const first=p=>String(p?.first_name||'').trim()
  return Number(!surname(a))-Number(!surname(b))
    ||rosterCollator.compare(surname(a),surname(b))
    ||rosterCollator.compare(first(a),first(b))
    ||rosterCollator.compare(String(a?.id||''),String(b?.id||''))
}
export function teamMemberOrder(row){
  if(row.member_role==='coach'){
    const role=row.team_function||'head_coach'
    return role==='head_coach'?0:role==='assistant_coach'?1:2
  }
  return row.member_role==='staff'?3:row.member_role==='player'?4:5
}
export function compareTeamMembers(a,b){
  return teamMemberOrder(a)-teamMemberOrder(b)||comparePeopleByLastName(a.person,b.person)
}

// Temporary visibility gate for the detailed profile opened from Team.
// A player keeps the regular roster and their separate personal Stats screen.
export function canOpenTeamPlayerProfile(viewer, teamMembership){
  return Boolean(viewer?.id && (viewer.role==='admin'||teamMembership?.member_role==='coach'))
}
