import {riverX} from './valley-space.js'
import {spearTools} from './river.js'

export const craftSpot=[riverX(2640),1175]
export const facets=3
export const ownsBranch=(life,p)=>!!p?.id&&life?.sapling?.owner===p.id
export function whittledTool(life,p){
  if(ownsBranch(life,p)&&life.sapling.cuts===facets)
    return {...spearTools.branch,source:'sapling'}
  return null
}
export function canShape(life,p){
  return p?.zone==='yard'&&!p.absent&&!p.private&&!p.serving&&!p.walking&&!p.active&&!p.holding&&!p.cupId&&!p.cupMotion&&
    Math.hypot(p.x-craftSpot[0],p.y-craftSpot[1])<4&&
    (!life.sapling||ownsBranch(life,p)&&life.sapling.cuts<facets)
}

// Begin within grasp of the wood. A paring stroke has to follow the grain
// out over the end. Moving back across the same cut does not peel it again.
export function branchStroke(cuts,[dx,dy]){
  if(!Number.isFinite(dx+dy))return 0
  const [distance,side,span]=cuts<0?[-dy,dx,40]:[dx,dy,31]
  if(Math.abs(side)>14+Math.max(0,distance)*.38)return 0
  return Math.max(0,Math.min(1,distance/span))
}
export function shapeBranch(life,p,cuts,offset){
  if(!canShape(life,p)||cuts!==(life.sapling?.cuts??-1)||branchStroke(cuts,offset)<1)return false
  if(cuts<0)life.sapling={owner:p.id,cuts:0}
  else life.sapling.cuts++
  return true
}
