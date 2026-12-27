import {depth} from './gait.js'

export const ironEntry={x:1354,y:640,yaw:.82,post:159,pitch:117,left:9,right:3}
export const enclosure={plinth:102,bar:305,point:330,pier:346,gateMin:289,gateCrown:335}
const {x,y,yaw,left,right,pitch}=ironEntry
const end=d=>[x+d*Math.cos(yaw),y-depth*d*Math.sin(yaw)]
export const bellPost=end(ironEntry.post)
// Both ends join masonry at the front. The west run encloses the orchard.
export const perimeter=[end(-190-left*pitch),[555,2010],[-1960,2070],[-2290,990],[-2100,-1380],
  [1270,-1505],[3360,-1750],[5040,-1480],[5190,-96],[4930,520],
  [4260,638],[2930,681],[2060,437],end(190+right*pitch)]
export function gateOffset(u,vv){
  const dx=u-x,dz=(vv-y)/depth
  return [dx*Math.cos(yaw)-dz*Math.sin(yaw),dx*Math.sin(yaw)+dz*Math.cos(yaw)]
}
export function approachingEntry(p){
  if(p.zone!=='yard'||p.absent||p.private)return false
  const [across,forward]=gateOffset(p.x,p.y)
  // Hold the swinging leaves clear even if someone runs out of breath
  // in the throat. A waiting visitor or someone at the ledger cannot open them.
  if(Math.abs(across)<157&&forward>=-186&&forward<=54)return true
  if(!p.walking||Math.abs(across)>=178||Math.abs(forward)>=315)return false
  return p.arriving==='gate'||!p.goal||forward*gateOffset(...p.goal)[1]<=0||
    Math.abs(gateOffset(...p.goal)[1])<187
}
