import {depth} from './country-space.js'
import {hearth,hearthPoint} from './hearth.js'

// Lengths are in the floor plane. Only the map ordinate is foreshortened.
// Keep the walking lane centred between the same jambs that carry the doors.
export function passage(name,x,y,u,v,center,width){
  const dx=u-x,dz=(v-y)/depth,length=Math.hypot(dx,dz)
  const c=dx/length,s=dz/length
  function point(along=0,out=0){
    return [x+c*(center+along)-s*out,y+depth*(s*(center+along)+c*out)]
  }
  function local(px,py){
    const z=(py-y)/depth
    return [(px-x)*c+z*s-center,z*c-(px-x)*s]
  }
  return {name,x,y,length,center,width,angle:-Math.atan2(dz,dx),point,local}
}

// The west end of the hearth wall faces the sitting room. Reverse the
// axis so positive depth is inside the master bedroom, including the switch.
export const entrySpan=184
export const mainPassage=passage('Main bedroom door',...hearthPoint(entrySpan-hearth.center,0),
  ...hearth.wall.slice(0,2),96,112)
export const sparePassage=passage('Second bedroom door',1014,220,1170,366,231,118)
