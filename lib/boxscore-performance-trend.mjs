import { battingTotals } from './boxscore-import.mjs'

export const gameDate=row=>String(row.game?.game_date||'').slice(0,10)
export const dated=row=>{
  const d=gameDate(row)
  if(!/^\d{4}-\d{2}-\d{2}$/.test(d))return false
  const time=Date.parse(d+'T00:00:00Z')
  return Number.isFinite(time)&&new Date(time).toISOString().slice(0,10)===d
}
export const battingGames=rows=>rows.filter(r=>Number(r.stats?.pa)>0)
export const sortGames=rows=>[...rows].sort((a,b)=>gameDate(a).localeCompare(gameDate(b))||Number(a.game?.game_id)-Number(b.game?.game_id))
export const dateLabel=row=>{const d=gameDate(row);return d.slice(8,10)+'-'+d.slice(5,7)}
export const period=rows=>rows.length?dateLabel(rows[0])+' t/m '+dateLabel(rows[rows.length-1]):'—'

// Show the end-of-day cumulative or rolling result. Doubleheaders form
// one date point and retain both individual games for the tooltip.
export function trendPoints(rows,mode='season'){
  const games=sortGames(battingGames(rows).filter(dated))
  const points=[]
  const windowSize=mode==='season'?null:Number(mode)
  if(windowSize!==null&&(!Number.isSafeInteger(windowSize)||windowSize<1))return points
  for(let start=0;start<games.length;){
    const date=gameDate(games[start])
    let end=start+1
    while(end<games.length&&gameDate(games[end])===date)end++
    if(windowSize===null||end>=windowSize){
      const selection=games.slice(windowSize===null?0:end-windowSize,end)
      const dayGames=games.slice(start,end)
      points.push({date,stats:battingTotals(selection),last:games[end-1],period:period(selection),games:selection.length,dayGames,dayStats:battingTotals(dayGames)})
    }
    start=end
  }
  return points
}

export function gameOpponent(row){
  const g=row.game||{}
  if(row.team&&row.team===g.home_team&&g.away_team)return g.away_team
  if(row.team&&row.team===g.away_team&&g.home_team)return g.home_team
  return [g.home_team,g.away_team].filter(Boolean).join(' – ')||'Tegenstander onbekend'
}
