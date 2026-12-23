// Shared by navigation, gait, rendering and pointer projection.
export const door={hall:[1455,823],yard:[431,385]}
export const yardOrigin=door.hall.map((v,i)=>v-door.yard[i])
export const outdoors=zone=>zone==='yard'||zone==='outside'
export function onEstate(zone,x,y){
  return outdoors(zone)?[x+yardOrigin[0],y+yardOrigin[1]]:[x,y]
}
export function groundPoint(frame,u,v){
  const f=frame.hall||frame
  const x=(u-f.x)/f.scale,y=(v-f.y)/f.scale
  if(!frame.hall||x<yardOrigin[0]||y<yardOrigin[1]||
    x<1250&&y<785||x>=1250&&x<1615&&y<865)
    return {zone:'hall',local:[x,y]}
  return {zone:'yard',local:[x-yardOrigin[0],y-yardOrigin[1]]}
}
