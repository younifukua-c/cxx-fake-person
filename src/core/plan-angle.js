import {depth} from './country-space.js'

// Positions on the plan already contain the camera's vertical compression.
// Rotate in metres around the centre of the image, keeping height vertical.
export function turnPlane(x,y,angle){
  const c=Math.cos(angle),s=Math.sin(angle)
  return [x*c-y*s/depth,y*c+x*s*depth]
}

export function planPoint(f,x,y,height=0){
  if(!f.angle)return [f.x+x*f.scale,f.y+(y-height)*f.scale]
  const h=f.rise??0
  const [dx,dy]=turnPlane(x-f.cx,y+h-f.cy,f.angle)
  return [f.x+(f.cx+dx)*f.scale,f.y+(f.cy+dy-h-height)*f.scale]
}

export function planLocal(f,u,v,height=0){
  const x=(u-f.x)/f.scale,y=(v-f.y)/f.scale+height
  if(!f.angle)return [x,y]
  const h=f.rise??0
  const [dx,dy]=turnPlane(x-f.cx,y+h-f.cy,-f.angle)
  return [f.cx+dx,f.cy+dy-h]
}
