import { createClient } from '@supabase/supabase-js'
import { validCompetition, validId, fetchSource, finalGames, summarizeGame, readablePlays, BoxscoreError } from '../../../../lib/boxscore-import.mjs'

import { compactGame } from '../../../../lib/boxscore-competition.mjs'
import { playerStealTiming, pitchOrdinals } from '../../../../lib/boxscore-steal-timing.mjs'
import { playerStealFrequency } from '../../../../lib/boxscore-steal-frequency.mjs'

export const runtime = 'nodejs'
export const maxDuration = 40
export const dynamic = 'force-dynamic'
const meta = 'competition,game_id,game_date,phase,home_team,away_team,home_runs,away_runs,players,event_count,pitch_count,imported_at'
const reply = (data,status=200) => Response.json(data,{status,headers:{'Cache-Control':'no-store'}})
function checked(result) {
  if (result.error) {
    const code = result.error.code || ''
    if (['PGRST205','PGRST202','42P01','42883'].includes(code))
      throw new BoxscoreError('Boxscore-database nog niet ingesteld. Voer database/boxscore_setup.sql uit in het MijnOG Supabase-project.',503)
    throw new BoxscoreError('Databasefout ('+String(code || 'onbekend')+').',500)
  }
  return result.data
}
async function admin(request) {
  const token = (request.headers.get('authorization')||'').match(/^Bearer (.+)$/)?.[1]
  if (!token) throw new BoxscoreError('Log eerst in op MijnOG.',401)
  const url=process.env.NEXT_PUBLIC_SUPABASE_URL, key=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, secret=process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key || !secret) throw new BoxscoreError('Serverconfiguratie ontbreekt.',500)
  const auth={persistSession:false,autoRefreshToken:false}
  const {data,error}=await createClient(url,key,{auth}).auth.getUser(token)
  if(error||!data?.user) throw new BoxscoreError('Sessie niet geldig.',401)
  const db=createClient(url,secret,{auth})
  const profile=checked(await db.from('profiles').select('role').eq('id',data.user.id).maybeSingle())
  if(profile?.role!=='admin') throw new BoxscoreError('Alleen clubbeheerders hebben toegang.',403)
  return db
}
async function claim(db) {
  if (!checked(await db.rpc('boxscore_claim_fetch'))) throw new BoxscoreError('Wacht minimaal vijf seconden tussen Boxscore-verzoeken. Hervat daarna handmatig.',429)
}
async function schedule(db,competition) {
  return checked(await db.from('boxscore_schedules').select('payload,refreshed_at').eq('competition',competition).maybeSingle())
}
function failure(e) { return reply({error:e instanceof BoxscoreError?e.message:'Boxscore-actie mislukt.'},e instanceof BoxscoreError?e.status:500) }

export async function GET(request) {
  try {
    const db=await admin(request)
    const q=new URL(request.url).searchParams
    const competition=q.get('competition')
    if(!validCompetition(competition)) throw new BoxscoreError('Ongeldig seizoen.',400)
    // Compact, paginated official boxscore statistics; admin-only and read-only.
    // Keep requests small, and don't return raw player objects or play-by-play.
    if(q.has('analysis')) {
      const offset=Number(q.get('offset')||0), size=20
      if(q.get('analysis')!=='competition'||q.has('player')||q.has('game')||!Number.isInteger(offset)||offset<0||offset>10000||offset%size!==0) throw new BoxscoreError('Ongeldige analysepagina.',400)
      const rows=checked(await db.from('boxscore_games')
        .select('game_id,game_date,phase,home_team,away_team,home_runs,away_runs,box_score:raw->boxScore,game_data:raw->gameData')
        .eq('competition',competition).order('game_id').range(offset,offset+size-1))
      let games
      try { games=rows.map(compactGame) }
      catch(e) { throw new BoxscoreError(e.message||'Boxscore-statistieken ontbreken.',422) }
      return reply({competition,games,nextOffset:rows.length===size?offset+size:null})
    }
    // Read-only, admin-authorized scouting data from stored Boxscore games.
    // No requests to the external source and no changes to any database rows.
    if(q.has('player')) {
      const id=Number(q.get('player'))
      if(!validId(id)||q.has('game')) throw new BoxscoreError('Ongeldige speelsterselectie.',400)
      const plays=[],stealAttempts=[],stealFrequencyGames=[]
      let games=0
      for(let start=0;;start+=10) {
        const page=checked(await db.from('boxscore_games')
          .select('game_id,phase,players,raw')
          .eq('competition',competition)
          .contains('player_ids',[id])
          .order('game_id').range(start,start+9))
        games+=page.length
        for(const row of page) {
          const gamePlays=readablePlays(row.raw)
          const official=(row.players||[]).find(p=>Number(p.id)===id)?.stats
          // Steals involve a runner, not necessarily the batter or pitcher.
          // Inspect the entire stored game before filtering the pitch map.
          const attempts=playerStealTiming(row.raw,gamePlays,id,official)
          for(const a of attempts)stealAttempts.push({...a,game_id:row.game_id,phase:row.phase})
          stealFrequencyGames.push({...playerStealFrequency(row.raw,gamePlays,id,official,attempts,pitchOrdinals(gamePlays)),game_id:row.game_id,phase:row.phase})
          for(const p of gamePlays) {
            if(Number(p.batterid)!==id&&Number(p.pitcherid)!==id) continue
            if(!(Number(p.pitch_pitches)>0||Number(p.hittype)>0||Number(p.hitdistance)>0||Number(p.pa)>0||Number(p.ab)>0)) continue
            plays.push({...p,game_id:row.game_id,phase:row.phase})
          }
        }
        if(page.length<10) break
      }
      return reply({competition,playerId:id,games,plays,stealAttempts,stealFrequencyGames})
    }
    if(q.has('game')) {
      const id=Number(q.get('game'))
      if(!validId(id)) throw new BoxscoreError('Ongeldige wedstrijd.',400)
      const row=checked(await db.from('boxscore_games').select(meta+',raw').eq('competition',competition).eq('game_id',id).maybeSingle())
      if(!row) throw new BoxscoreError('Wedstrijd nog niet geïmporteerd.',404)
      const {raw,...rest}=row
      return reply({game:rest,plays:readablePlays(raw)})
    }
    const saved=await schedule(db,competition)
    const rows=[]
    for(let start=0;;start+=100) {
      const page=checked(await db.from('boxscore_games').select(meta).eq('competition',competition).order('game_id').range(start,start+99))
      rows.push(...page)
      if(page.length<100) break
    }
    return reply({schedule:saved?finalGames(saved.payload):[],scheduledTotal:saved?.payload?.games?.length??0,refreshedAt:saved?.refreshed_at??null,imported:rows})
  }catch(e){return failure(e)}
}

export async function POST(request) {
  try {
    const db=await admin(request)
    let body
    try {body=await request.json()}catch{throw new BoxscoreError('Ongeldige JSON.',400)}
    const {competition,action,gameId}=body||{}
    if(!validCompetition(competition)) throw new BoxscoreError('Ongeldig seizoen.',400)
    if(action==='schedule') {
      await claim(db)
      const payload=await fetchSource(competition)
      const games=finalGames(payload)
      checked(await db.from('boxscore_schedules').upsert({competition,payload,refreshed_at:new Date().toISOString()},{onConflict:'competition'}))
      return reply({schedule:games,scheduledTotal:payload.games.length})
    }
    if(action!=='import'||!validId(gameId)) throw new BoxscoreError('Ongeldige importopdracht.',400)
    const saved=await schedule(db,competition)
    if(!saved||!finalGames(saved.payload).some(g=>g.game_id===gameId)) throw new BoxscoreError('Wedstrijd staat niet als afgerond in het opgeslagen schema.',400)
    const existing=checked(await db.from('boxscore_games').select(meta).eq('competition',competition).eq('game_id',gameId).maybeSingle())
    if(existing) return reply({game:existing,skipped:true})
    await claim(db)
    const raw=await fetchSource(competition,gameId)
    const row=summarizeGame(competition,gameId,raw)
    checked(await db.from('boxscore_games').upsert(row,{onConflict:'competition,game_id',ignoreDuplicates:true}))
    const stored=checked(await db.from('boxscore_games').select(meta).eq('competition',competition).eq('game_id',gameId).single())
    return reply({game:stored,skipped:false})
  }catch(e){return failure(e)}
}
