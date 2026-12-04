// Boxscore player IDs are tournament-specific. A scouting profile is a separate,
// read-only identity; source IDs remain the keys used to load individual games.
export const normalizePlayerName=value=>String(value??'').normalize('NFC').trim().toLowerCase().replace(/\s+/g,' ')
const validId=value=>Number.isSafeInteger(Number(value))&&Number(value)>0
export const sourcePlayerKey=(season,id)=>validId(id)&&season?String(season)+':'+Number(id):null

export function buildPlayerIndex(games){
  const sources=new Map()
  for(const game of games){
    const season=game.competition
    for(const player of game.players||[]){
      const source=sourcePlayerKey(season,player.id)
      const name=String(player.name??'').trim(),normalized=normalizePlayerName(name)
      if(!source||!normalized)continue
      const item=sources.get(source)||{source,season,id:Number(player.id),name,names:new Set(),normalized:new Set()}
      item.names.add(name);item.normalized.add(normalized);sources.set(source,item)
    }
  }
  // An exact normalized name may span seasons, but must be unique within
  // each season. Conflicting spellings on one source ID also block merging.
  const groups=new Map()
  for(const item of sources.values()){
    for(const name of item.normalized){
      const group=groups.get(name)||{seasons:new Map(),ambiguous:false}
      group.seasons.set(item.season,(group.seasons.get(item.season)||0)+1)
      if(item.normalized.size>1)group.ambiguous=true
      groups.set(name,group)
    }
  }
  const playerMap=new Map(),aliasMap=new Map()
  for(const item of sources.values()){
    const normalized=normalizePlayerName(item.name),group=groups.get(normalized)
    const ambiguous=item.normalized.size!==1||group.ambiguous||[...group.seasons.values()].some(n=>n>1)
    const key=ambiguous?'source:'+item.source:'name:'+normalized
    const profile=playerMap.get(key)||{id:key,name:item.name,names:new Set(),seasons:new Set(),aliases:new Map(),ambiguous,latestSeason:item.season}
    for(const name of item.names)profile.names.add(name)
    profile.seasons.add(item.season)
    profile.aliases.set(item.season,item.id)
    if(item.season>profile.latestSeason){profile.name=item.name;profile.latestSeason=item.season}
    playerMap.set(key,profile);aliasMap.set(item.source,key)
  }
  return {playerMap,aliasMap}
}

export function identityFor(aliasMap,season,id){
  const source=sourcePlayerKey(season,id)
  return source?(aliasMap.get(source)||'source:'+source):null
}
