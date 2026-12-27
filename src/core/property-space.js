import {valleyOffset} from './valley-space.js'
import {primaryScreen} from './primary-bath.js'
import {insideBarnFace} from './estate-layout.js'
import {country,depth} from './country-space.js'
import {planLocal} from './plan-angle.js'
// Shared by navigation, gait, rendering and pointer projection.
export const door={hall:[1455,823],yard:[431,385]}
export const yardOrigin=door.hall.map((v,i)=>v-door.yard[i])
export const estateBounds={width:5540+valleyOffset,height:2220}
export const worldLimits={
  left:yardOrigin[0]+country.x-country.radius,right:yardOrigin[0]+country.x+country.radius,
  top:yardOrigin[1]+country.y-country.radius*depth,bottom:yardOrigin[1]+country.y+country.radius*depth
}
export const outdoors=zone=>zone==='yard'||zone==='outside'
export function onEstate(zone,x,y){
  return outdoors(zone)?[x+yardOrigin[0],y+yardOrigin[1]]:[x,y]
}
export function groundPoint(frame,u,v){
  const f=frame.hall||frame
  const [x,y]=planLocal(f,u,v)
  const outside=()=>({zone:'yard',local:frame.yard?.angle?planLocal(frame.yard,u,v):[x-yardOrigin[0],y-yardOrigin[1]]})
  if(frame.hall&&((x<0&&!primaryScreen(x,y))||y<0||x>1615||y>970))
    return outside()
  if(frame.hall&&insideBarnFace(x-yardOrigin[0],y-yardOrigin[1]))
    return outside()
  if(!frame.hall||x<yardOrigin[0]&&y<970||y<yardOrigin[1]||
    x<1250&&y<785||x>=1250&&x<1615&&y<865)
    return {zone:'hall',local:[x,y]}
  return outside()
}
