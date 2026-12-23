import {perception} from '../core/senses.js'
import {W,H} from './lens.js'

export function lightLevel(s){
  if(!s)return .57
  const dusk=Math.min(1,Math.max(0,(s.minute-1050)/255,(430-s.minute)/135))
  return .41+.53*dusk
}

// Low-resolution falloff mask. The character alpha and the visible cone
// share one floor-space function, including when the player zooms or pans.
export function lamp(){
  const mask=document.createElement('canvas')
  mask.width=190;mask.height=108
  const pen=mask.getContext('2d'),pixels=pen.createImageData(mask.width,mask.height)
  let key=''
  return (ctx,observer,level,width=W,height=H)=>{
    if(!level)return
    const n=observer.nature
    const next=[width,height,Math.floor(observer.x/3),Math.floor(observer.y/3),Math.round((observer.gaze??observer.heading)*90),level.toFixed(2),
      n?.sight,n?.field,n?.alert,observer.condition].join()
    if(key!==next){
      const pt={x:0,y:0}
      for(let i=0;i<pixels.data.length;i+=4){
        pt.x=(i/4%mask.width)*width/mask.width
        pt.y=Math.floor(i/4/mask.width)*height/mask.height+84
        const light=perception(observer,pt,true)
        // Ambient spill in a wide view keeps the route and gate legible.
        pixels.data[i]=1;pixels.data[i+1]=6;pixels.data[i+2]=11
        pixels.data[i+3]=Math.floor((1-light)*level*(width>W?181:218))
      }
      pen.putImageData(pixels,0,0);key=next
    }
    ctx.drawImage(mask,0,0,width,height)
  }
}
