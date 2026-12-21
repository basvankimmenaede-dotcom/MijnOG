import {createClient} from '@supabase/supabase-js'
import {handleAdminPassword} from '../../../../lib/admin-password.mjs'

export async function POST(request){
  try{
    const result=await handleAdminPassword(request,createClient,process.env)
    return Response.json(result.body,{status:result.status,headers:{'Cache-Control':'no-store'}})
  }catch{
    return Response.json({error:'Wachtwoord wijzigen mislukt.'},{status:500,headers:{'Cache-Control':'no-store'}})
  }
}
