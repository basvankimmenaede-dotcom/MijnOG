// Password changes use the existing Auth UUID; never create/delete accounts or alter team roles.
const answer=(status,error)=>({status,body:{error}})
const usernamePattern=/^[a-z0-9._-]{3,30}$/
const internalPlayerEmail=/^placeholder-[a-f0-9-]+@players\.mijn-og\.invalid$/i
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i
const authOptions={auth:{persistSession:false,autoRefreshToken:false}}

export async function handleAdminPassword(request,createClient,env){
  const url=env.NEXT_PUBLIC_SUPABASE_URL
  const key=env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY||env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  const serviceKey=env.SUPABASE_SERVICE_ROLE_KEY
  if(!url||!key||!serviceKey)return answer(500,'Serverconfiguratie ontbreekt.')

  const header=request.headers.get('authorization')||''
  const token=header.startsWith('Bearer ')?header.slice(7):''
  if(!token)return answer(401,'Niet ingelogd.')
  const client=createClient(url,key,authOptions)
  const {data:userData,error:userError}=await client.auth.getUser(token)
  if(userError||!userData?.user)return answer(401,'Sessie is niet geldig.')

  const service=createClient(url,serviceKey,authOptions)
  const {data:admin,error:adminError}=await service.from('profiles').select('role').eq('id',userData.user.id).maybeSingle()
  if(adminError||admin?.role!=='admin')return answer(403,'Alleen een clubbeheerder kan wachtwoorden wijzigen.')

  let body
  try{body=await request.json()}catch{return answer(400,'Ongeldige aanvraag.')}
  const profileId=typeof body?.profile_id==='string'?body.profile_id.trim():''
  const password=typeof body?.password==='string'?body.password:''
  const activate=body?.activate_placeholder===true
  if(!uuid.test(profileId))return answer(400,'Kies eerst een gekoppeld account.')
  if(password.length<8)return answer(400,'Gebruik minimaal 8 tekens.')
  if(new TextEncoder().encode(password).length>72)return answer(400,'Gebruik maximaal 72 bytes voor het wachtwoord (bij speciale tekens minder dan 72 tekens).')

  const {data:profile,error:profileError}=await service.from('profiles').select('id,username,is_placeholder,role').eq('id',profileId).maybeSingle()
  if(profileError)return answer(500,'Profiel controleren mislukt.')
  if(!profile)return answer(404,'Lid niet gevonden.')
  if(profile.is_placeholder){
    if(!usernamePattern.test(profile.username||''))return answer(400,'Stel eerst een geldige gebruikersnaam in voor dit lid.')
    if(!activate||body.expected_username!==profile.username)return answer(409,'De accountgegevens zijn gewijzigd. Vernieuw de ledenlijst en open Wachtwoord instellen opnieuw.')
    if(profile.role!=='player')return answer(409,'Dit voorlopige profiel moet eerst door een beheerder worden gecontroleerd.')
  }else if(activate){
    return answer(409,'Dit account is inmiddels geactiveerd. Vernieuw de ledenlijst en kies Wachtwoord wijzigen.')
  }

  const {data:account,error:accountError}=await service.auth.admin.getUserById(profile.id)
  if(accountError||account?.user?.id!==profile.id)return answer(409,'Dit lid heeft geen verifieerbaar gekoppeld inlogaccount. Er is niets aangemaakt of gewijzigd.')
  if(profile.is_placeholder&&!internalPlayerEmail.test(account.user.email||''))return answer(409,'Het gekoppelde e-mailadres is geen intern spelersadres. Controleer de bestaande accountkoppeling voordat je dit profiel activeert.')

  // Only metadata describing the login type is changed. Auth UUID, email, roles and all memberships stay intact.
  const attributes=profile.is_placeholder?
    {password,user_metadata:{placeholder_player:false,placeholder_email:true,username_only:true}}:{password}
  const {error:updateError}=await service.auth.admin.updateUserById(profile.id,attributes)
  if(updateError)return answer(400,'Het wachtwoord kon niet worden ingesteld. Controleer de wachtwoordvereisten en probeer opnieuw.')

  if(profile.is_placeholder){
    // Auth is updated first; only mark the profile active once the password update succeeded.
    // On partial failure the same existing Auth ID can be retried safely, never a new account.
    const {data:updated,error:statusError}=await service.from('profiles').update({is_placeholder:false})
      .eq('id',profile.id).eq('is_placeholder',true).eq('username',profile.username).eq('role','player').select('id').maybeSingle()
    if(statusError||!updated)return answer(409,'Het wachtwoord is ingesteld, maar de profielstatus kon niet worden bevestigd. Vernieuw de ledenlijst; stel het wachtwoord zo nodig opnieuw in.')
  }

  return {status:200,body:{ok:true,activated:profile.is_placeholder===true}}
}
