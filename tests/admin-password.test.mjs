import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {handleAdminPassword} from '../lib/admin-password.mjs'
const id='11111111-1111-4111-8111-111111111111'
const adminId='22222222-2222-4222-8222-222222222222'
const env={NEXT_PUBLIC_SUPABASE_URL:'https://test.invalid',NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:'test-public',SUPABASE_SERVICE_ROLE_KEY:'test-service'}
const password='synthetic-test-password'
function fixture({role='admin',validSession=true,profile={id,role:'player',is_placeholder:true,username:'test.player'},account={id,email:'placeholder-11111111-1111-4111-8111-111111111111@players.mijn-og.invalid'},authError=false,statusError=false}={}){
  const calls=[]
  const service={
    from(table){
      calls.push(['table',table])
      const state={filters:[],update:null}
      return {
        select(){return this},
        eq(k,v){state.filters.push([k,v]);return this},
        update(value){state.update=value;calls.push(['profile-update',value]);return this},
        async maybeSingle(){
          if(state.update){calls.push(['profile-update-filters',state.filters]);return statusError?{data:null,error:{message:'failure'}}:{data:{id},error:null}}
          if(state.filters[0][1]===adminId)return {data:{role},error:null}
          return {data:profile,error:null}
        }
      }
    },
    auth:{admin:{
      async getUserById(target){calls.push(['get-user',target]);return {data:{user:account},error:null}},
      async updateUserById(target,attributes){calls.push(['auth-update',target,attributes]);return {error:authError?{message:'failure'}:null}}
    }}
  }
  const createClient=(_url,key)=>key===env.SUPABASE_SERVICE_ROLE_KEY?service:{auth:{getUser:async()=>validSession?{data:{user:{id:adminId}}}:{error:{message:'invalid'}}}}
  return {calls,createClient}
}
const request=(body={},token='Bearer valid')=>new Request('https://test.invalid/api/admin/change-password',{method:'POST',headers:{authorization:token,'content-type':'application/json'},body:JSON.stringify({profile_id:id,password,activate_placeholder:true,expected_username:'test.player',...body})})
const invoke=(fx,body={},token)=>handleAdminPassword(request(body,token),fx.createClient,env)
const writes=fx=>fx.calls.filter(x=>x[0]==='auth-update'||x[0]==='profile-update')

test('a placeholder with username activates its exact existing Auth UUID; changes only status and login metadata',async()=>{
  const fx=fixture(),r=await invoke(fx)
  assert.deepEqual(r,{status:200,body:{ok:true,activated:true}})
  assert.deepEqual(writes(fx),[
    ['auth-update',id,{password,user_metadata:{placeholder_player:false,placeholder_email:true,username_only:true}}],
    ['profile-update',{is_placeholder:false}]
  ])
  assert.deepEqual(fx.calls.find(x=>x[0]==='profile-update-filters')[1],[['id',id],['is_placeholder',true],['username','test.player'],['role','player']])
  assert.ok(fx.calls.filter(c=>c[0]==='table').every(c=>c[1]==='profiles'))
})
test('current active account can change password even without a username; no metadata or profile mutation',async()=>{
  const fx=fixture({profile:{id,role:'player',is_placeholder:false,username:null}}),r=await invoke(fx,{activate_placeholder:false,expected_username:null})
  assert.equal(r.status,200);assert.equal(r.body.activated,false)
  assert.deepEqual(writes(fx),[['auth-update',id,{password}]])
})
test('no username, stale username, unexpected activation or wrong profile role are rejected before writes',async()=>{
  for(const [fx,body] of [
    [fixture({profile:{id,role:'player',is_placeholder:true,username:null}}),{}],
    [fixture(),{expected_username:'old.username'}],
    [fixture(),{activate_placeholder:false}],
    [fixture({profile:{id,role:'admin',is_placeholder:true,username:'test.player'}}),{}],
    [fixture({profile:{id,role:'player',is_placeholder:false,username:'test.player'}}),{}]
  ]){assert.ok((await invoke(fx,body)).status>=400);assert.deepEqual(writes(fx),[])}
})
test('missing or mismatched Auth account and unexpected placeholder email fail closed',async()=>{
  for(const account of [null,{id:adminId,email:'placeholder-11111111-1111-4111-8111-111111111111@players.mijn-og.invalid'},{id,email:'example@example.invalid'}]){
    const fx=fixture({account}),r=await invoke(fx);assert.equal(r.status,409);assert.deepEqual(writes(fx),[])
  }
})
test('unauthenticated users, coaches and ordinary players cannot call the privileged operation',async()=>{
  for(const [fx,token,expected] of [[fixture(),' ',401],[fixture({validSession:false}),undefined,401],[fixture({role:'coach'}),undefined,403],[fixture({role:'player'}),undefined,403]]){
    const r=await invoke(fx,{},token);assert.equal(r.status,expected);assert.deepEqual(writes(fx),[])
    assert.ok(!fx.calls.some(c=>c[0]==='get-user'))
  }
})
test('Auth update error leaves placeholder unchanged; partial profile failure is clearly reported',async()=>{
  const failed=fixture({authError:true});assert.equal((await invoke(failed)).status,400)
  assert.equal(writes(failed).length,1)
  const partial=fixture({statusError:true});const r=await invoke(partial);assert.equal(r.status,409);assert.match(r.body.error,/wachtwoord is ingesteld/)
})
test('invalid IDs and too-short or too-long UTF-8 passwords never reach Auth',async()=>{
  for(const body of [{profile_id:'invalid'},{password:'123'},{password:'é'.repeat(37)}]){
    const fx=fixture();assert.equal((await invoke(fx,body)).status,400);assert.deepEqual(writes(fx),[])
  }
})
test('the directory distinguishes activation from reset and reloads account state',()=>{
  const s=readFileSync(new URL('../components/admin.js',import.meta.url),'utf8')
  assert.match(s,/person\.username\?'Wachtwoord instellen':'Gebruikersnaam instellen'/)
  assert.match(s,/activate_placeholder:passwordPerson\.is_placeholder===true/)
  assert.match(s,/await Promise\.all\(\[loadDirectoryMembers\(\),loadAdminData\(\)\]\)/)
  assert.doesNotMatch(s,/disabled=\{busy\|\|person\.is_placeholder\}/)
})
