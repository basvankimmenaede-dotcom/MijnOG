// Empirical reference projection reconstructed from the supplied KNBSB/MyWBSC
// Annick Jansen 2026 regular-competition spray chart (1280 x 996).
// This is a screen-coordinate calibration, NOT a measured distance in feet/metres.
// The fitted reference is shared by every player, season and filter; no clipping
// of non-HR distances or automatic flipping by batter handedness.
export const sprayReference=Object.freeze({
  originX:623.17,originY:789.29,scaleX:2.3086,scaleY:2.7654,
  viewBox:'-20 -100 1320 1100',
  homeX:620,homeY:817,
  fenceCenterX:620,fenceCenterY:608.2232142857143,fenceRadius:564.2232142857143,
  referenceFenceMeters:70
})

export function calibrateSprayPoint(play) {
  if(play?.hitdistance==null||play.hitdistance===''||play?.hitpull==null||play.hitpull==='')return null
  const distance=Number(play.hitdistance),angle=Number(play.hitpull)
  if(!Number.isFinite(distance)||distance<=0||!Number.isFinite(angle)||Math.abs(angle)>90)return null
  const a=angle*Math.PI/180,r=sprayReference
  return {x:r.originX+Math.sin(a)*distance*r.scaleX,y:r.originY-Math.cos(a)*distance*r.scaleY,distance,angle}
}

export function beyondReferenceFence(point) {
  if(!point||point.y>548)return false
  const r=sprayReference
  return Math.hypot(point.x-r.fenceCenterX,point.y-r.fenceCenterY)>r.fenceRadius
}

export function inSprayViewport(point) {
  return point&&point.x>=-10&&point.x<=1290&&point.y>=-90&&point.y<=990
}
