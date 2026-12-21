import {comparePeopleByLastName} from './people.js'
import {specialistAssigned} from './og-rights.mjs'

export const attendanceGroupDefinitions=[
  {key:'present',label:'Aanwezig',symbol:'✓'},
  {key:'absent',label:'Afwezig',symbol:'×'},
  {key:'maybe',label:'Misschien',symbol:'?'},
  {key:'none',label:'Nog reageren',symbol:'–'}
]

// The server already masks private notes and injury status. Never use raw
// attendance.note as a fallback in the public roster.
export function groupAttendanceRoster(rows=[],preview=false){
  const groups={present:[],absent:[],maybe:[],none:[]}
  const seen=new Set()
  for(const raw of [...rows].sort(comparePeopleByLastName)){
    if(!raw?.profile_id||seen.has(raw.profile_id))continue
    seen.add(raw.profile_id)
    const status=preview&&raw.status==='injured'?'absent':raw.status
    const key=status==='present'||status==='late'?'present':status==='absent'||status==='injured'?'absent':status==='maybe'?'maybe':'none'
    groups[key].push({profile_id:raw.profile_id,first_name:raw.first_name,last_name:raw.last_name,status,absence_reason:preview?null:raw.absence_reason||null})
  }
  return groups
}
export function rosterRevision(rows=[]){
  return rows.map(r=>[r.profile_id,r.event_id??r.event_key,r.status,r.updated_at].join(':')).sort().join('|')
}

// Teamstaf and coaches participate in general activities, and in selected
// activities if they were explicitly invited or already responded. Specialists
// only participate in their configured sessions. Keep player-stat rosters separate.
export function attendanceParticipantIds(event,memberships=[],teamId,respondedIds=[]){
  const responded=new Set(respondedIds.map(String))
  const ids=new Set((event?.guestProfileIds||[]).map(String))
  const selected=event?.audienceMode==='selected'
  for(const m of memberships){
    if(Number(m.team_id)!==Number(teamId)||!m.profile_id)continue
    if(m.specialist_only){
      if(specialistAssigned(m,event))ids.add(String(m.profile_id))
      continue
    }
    if(!['player','coach','staff'].includes(m.member_role))continue
    if(!selected||(['coach','staff'].includes(m.member_role)&&responded.has(String(m.profile_id))))ids.add(String(m.profile_id))
  }
  return [...ids]
}
