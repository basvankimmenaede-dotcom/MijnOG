export const OPERATIONAL_RIGHTS=[['training','Trainingen'],['game','Wedstrijden'],['meet','Verzameltijden'],['attendance','Aanwezigheid'],['messages','Teamberichten'],['transport','Vervoer'],['invallers','Invallers'],['volunteers','Vrijwilligers'],['lineup','Line-ups'],['stats','Statistieken en metingen'],['player_profiles','Spelerskaarten en coaching'],['swing','Swing Analyzer (met toegang tot Analyzer)']]
export function defaultRights(member){
 if(member?.member_role==='coach')return OPERATIONAL_RIGHTS.map(([key])=>key)
 if(member?.member_role==='staff'&&member?.team_function==='team_manager')return OPERATIONAL_RIGHTS.slice(0,8).map(([key])=>key)
 return []
}
export function effectiveRights(member){return member?.og_permissions??defaultRights(member)}
export function hasTeamRight(member,right){return effectiveRights(member).includes(right)&&!(member?.specialist_only&&['training','attendance'].includes(right))}
export function specialistAssigned(member,event){
 if(event?.type!=='training'||!event?.start)return false
 if((member?.specialist_event_ids||[]).map(String).includes(String(event.id)))return true
 const day=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Amsterdam',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(event.start))
 const weekday=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].indexOf(new Intl.DateTimeFormat('en-US',{timeZone:'Europe/Amsterdam',weekday:'short'}).format(new Date(event.start)))
 return (!member?.specialist_from||day>=member.specialist_from)&&(!member?.specialist_until||day<=member.specialist_until)&&(member?.specialist_weekdays||[]).includes(weekday)
}
export function hasEventRight(member,event,right){return hasTeamRight(member,right)||Boolean(member?.specialist_only&&['training','attendance'].includes(right)&&effectiveRights(member).includes(right)&&specialistAssigned(member,event))}
export function canManageEvent(teams,event,right,isAdmin=false){if(isAdmin)return true;const ids=[...new Set([event?.teamId,...(event?.teamIds||[])].filter(x=>x!=null).map(String))];return ids.length>0&&ids.every(id=>hasEventRight(teams.find(t=>String(t.id)===id),event,right))}
export function visibleToTeam(member,event){return !member?.specialist_only||specialistAssigned(member,event)||(event?.type==='game'&&['game','meet','transport','invallers','lineup','stats'].some(r=>hasTeamRight(member,r)))}
