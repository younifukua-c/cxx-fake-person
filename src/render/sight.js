import {perception,sightDepth,sightRange,peripheralRange} from '../core/senses.js'
import {W,H} from './lens.js'
import {clearSight,presentSight} from './estate-present.js'
import {preview,sceneClock} from '../core/environment-preview.js'

export function lightLevel(s){
  if(!s)return .57
  const minute=sceneClock(s),light=preview(s)?.light
  const dusk=light==null?Math.min(1,Math.max(0,(minute-1050)/255,(430-minute)/135)):1-light
  return .41+.53*dusk
}

// The 3D interior has already lost daylight. Limit the extra nighttime
// attenuation to about a quarter of the light outside the sight cone.
// The cone, doors and actor visibility still use the original perception.
export function estateSight(level,width=Infinity,zone,daylight=1){
  // Match the original mask's two texture gains across the zoom boundary.
  const strength=width>W?1:181/218
  const sky=zone==='hall'?Math.min(1,Math.max(0,daylight)):1
  const veil=.36+.64*sky
  return level>0?Math.min(1,.30+.70*level)*strength*veil:0
}

// Only the vicinity of the observer needs a cone evaluation. The forest
// trail can extend for many screens beyond the farthest visible point.
export function fillSight(data,cols,rows,observer,level,width,height){
  const opacity=level*(width>W?181:218)
  const reach=Math.max(sightRange(observer),peripheralRange(observer))
  const left=Math.max(0,Math.floor((observer.x-reach)*cols/width))
  const right=Math.min(cols-1,Math.ceil((observer.x+reach)*cols/width))
  const top=Math.max(0,Math.floor((observer.y-84-reach/sightDepth)*rows/height))
  const bottom=Math.min(rows-1,Math.ceil((observer.y-84+reach/sightDepth)*rows/height))
  const pt={x:0,y:0}
  const dark=Math.floor(opacity)
  for(let i=3;i<data.length;i+=4)data[i]=dark
  for(let y=top;y<=bottom;y++){
    pt.y=y*height/rows+84
    for(let x=left;x<=right;x++){
      pt.x=x*width/cols
      data[(y*cols+x)*4+3]=Math.floor((1-perception(observer,pt,true))*level*(width>W?181:218))
    }
  }
}

// Low-resolution falloff mask. The character alpha and the visible cone
// share one floor-space function, including when the player zooms or pans.
export function lamp(){
  const mask=document.createElement('canvas')
  mask.width=190;mask.height=108
  const pen=mask.getContext('2d'),pixels=pen.createImageData(mask.width,mask.height)
  for(let i=0;i<pixels.data.length;i+=4){
    pixels.data[i]=1;pixels.data[i+1]=6;pixels.data[i+2]=11
  }
  let key=''
  return (ctx,observer,level,width=W,height=H)=>{
    if(!level)return clearSight(ctx.canvas)
    const n=observer.nature
    const next=[width,height,Math.floor(observer.x/3),Math.floor(observer.y/3),Math.round((observer.gaze??observer.heading)*90),level.toFixed(2),
      n?.sight,n?.field,n?.alert,observer.condition].join()
    if(key!==next){
      fillSight(pixels.data,mask.width,mask.height,observer,level,width,height)
      pen.putImageData(pixels,0,0);key=next
    }
    if(!presentSight(ctx,mask,width,height))ctx.drawImage(mask,0,0,width,height)
  }
}
