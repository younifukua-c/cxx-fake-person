import {depth} from './country-space.js'
import {yardPoint} from './estate-layout.js'

// The service path forks behind the house, away from both the front gate
// and well. The sill is the origin. Positive Z points towards the queue.
export const privy={x:-1140,y:427,yaw:.55,width:141,length:166,height:274}
export const atPrivy=(x,z)=>yardPoint(privy,x,z)
const {width,length,height,yaw}=privy
const half=width/2,vertical=Math.sqrt(1-depth*depth)
const c=Math.cos(yaw),s=Math.sin(yaw)
const [x,y]=atPrivy(0,10)
export const shedSite={label:'外厕',at:atPrivy(0,77),iconAt:[x,y-vertical*130]}
export const privyBoundary=[[-half-42,53],[-half-42,-length-42],[half+42,-length-42],[half+42,53]]
  .map(([u,z])=>atPrivy(u,z))
export const privyLine=[atPrivy(-84,122),atPrivy(-64,207),atPrivy(-52,297),atPrivy(-33,390)]
export const privyExit=atPrivy(79,100)
export const privyTrail=[[-355,627],[-641,601],[-793,596],[-915,523],[-988,514],shedSite.at,atPrivy(0,0)]

export function hitsPrivy(px,py){
  const dx=px-privy.x
  if(dx< -half*c-length*s||dx>half*c)return false
  const along=Math.max(-half,dx/c),out=(dx-along*c)/s
  const base=privy.y+depth*(out*c-along*s)
  return py>=base-height*vertical&&py<=base+3
}
