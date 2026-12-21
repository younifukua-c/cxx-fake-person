import {perception} from '../core/senses.js'
import {W,H} from './lens.js'

export function lightLevel(s){
  if(!s)return 0
  if(s.minute<1080)return 0
  return Math.min(1,.38+(s.minute-1080)/520+s.day*.022)
}

// Low-resolution falloff mask. The character alpha and the visible cone
// share one floor-space function, including when the player zooms or pans.
export function lamp(){
  const mask=document.createElement('canvas')
  mask.width=190;mask.height=108
  const pen=mask.getContext('2d'),pixels=pen.createImageData(mask.width,mask.height)
  let key=''
  return (ctx,observer,level)=>{
    if(!level)return
    const next=[Math.floor(observer.x/3),Math.floor(observer.y/3),Math.round(observer.heading*90),level.toFixed(2)].join()
    if(key!==next){
      const pt={x:0,y:0}
      for(let i=0;i<pixels.data.length;i+=4){
        pt.x=(i/4%mask.width)*W/mask.width
        pt.y=Math.floor(i/4/mask.width)*H/mask.height+84
        const light=perception(observer,pt,true)
        pixels.data[i]=1;pixels.data[i+1]=6;pixels.data[i+2]=11
        pixels.data[i+3]=Math.floor((1-light)*level*218)
      }
      pen.putImageData(pixels,0,0);key=next
    }
    ctx.drawImage(mask,0,0,W,H)
  }
}
