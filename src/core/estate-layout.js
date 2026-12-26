import {depth} from './country-space.js'

// The forecourt opens to the south-west. The barn and byre have different
// bearings so a cart can swing left at the fork without crossing the pen.
export const hayBarn={x:2960,y:-35,yaw:-.34,width:830,length:1210,eaves:485,rise:292,
  opening:360,clearance:339,bay:214,setback:415}
export const byre={x:3890,y:125,yaw:.23}
export const granary={x:-668,z:-270,r:178,height:1030}
export const farmTrees=[{x:1560,y:-17,scale:1.08,yaw:.4},{x:4460,y:-212,scale:.9,yaw:2.25}]
// Local X runs along the sill, +Z towards the yard. Y is foreshortened once.
export function yardPoint(origin,x,z){
  const c=Math.cos(origin.yaw),s=Math.sin(origin.yaw)
  return [origin.x+c*x+s*z,origin.y+depth*(c*z-s*x)]
}
export const atBarn=(x,z)=>yardPoint(hayBarn,x,z)
export const atPen=(x,z)=>yardPoint(byre,x,z)
export const siloBase=atBarn(granary.x,granary.z)
export const farmService={
  barn:{at:atBarn(0,114),iconAt:[hayBarn.x,hayBarn.y-168],face:-Math.PI/2-hayBarn.yaw},
  pen:{at:atPen(-70,215),iconAt:[byre.x,byre.y-40],face:-Math.PI/2-byre.yaw}
}
export function insideBarnFace(x,y){
  const dx=x-hayBarn.x,local=dx/Math.cos(hayBarn.yaw)
  const height=(hayBarn.y-depth*Math.sin(hayBarn.yaw)*local-y)/Math.sqrt(1-depth*depth)
  const t=Math.abs(local)/(hayBarn.width/2)
  return t<=1&&height>=-22&&height<=hayBarn.eaves+hayBarn.rise*(1-t)
}
export function insidePen(x,y){
  const dx=x-byre.x
  const dy=y-byre.y+depth*Math.tan(byre.yaw)*dx
  return Math.abs(dx)<(dy< -135?347:310)&&dy>=-416&&dy<=76
}

// The screen is between the mantel and the dining passage. The viewer
// approaches from the right so nobody stands between the sofa and the set.
export const television={base:[636,467],yaw:.08,height:142,screen:[629,352],stand:[719,477]}
export const tvClearance=[[-77,-20],[59,-27],[79,-16],[79,16],[60,24],[-77,25]]
  .map(([x,y])=>[x+television.base[0],y+television.base[1]])
export const bathroomEntry={at:[1214,526],toilet:[1259,410],mirror:[1382,385],tub:[1354,436],iconAt:[1232,354],hit:[1189,295,1271,470],
  wall:[1171,483,1494,600],center:94,width:110}
