import {W,H,clamp,lens} from './lens.js'
import {onEstate,yardOrigin} from '../core/grounds.js'

const [east,south]=yardOrigin
const minScale=Math.min(W/(W+east),H/(H+south))
const shift=(zone,x,y,scale)=>{
  const [u,v]=onEstate(zone,0,0)
  return {x:x+u*scale,y:y+v*scale,scale}
}

// One fixed projection for the whole property. Local position changes at
// the threshold, but the view, scale and cursor anchor live in world space.
export function manorCamera(){
  const classic=lens()
  let hero=null,x=0,y=0,scale=1,follow=true,walking=false
  function constrain(){
    x=clamp(x,Math.min(0,W-(W+east)*scale),0)
    y=clamp(y,Math.min(0,H-(H+south)*scale),0)
  }
  function frame(){
    if(!hero)return classic.frame()
    const hall={x,y,scale},yard=shift('yard',x,y,scale)
    return {...(hero.zone==='hall'?hall:yard),hall,yard,shot:'lodge'}
  }
  function point(u,v){
    const f=frame()
    return [(u-f.x)/f.scale,(v-f.y)/f.scale]
  }
  function pan(dx,dy){
    if(!hero)return classic.pan(dx,dy)
    follow=false
    x+=dx;y+=dy;constrain()
  }
  function zoom(factor,u,v){
    if(!hero)return classic.zoom(factor,u,v)
    const next=clamp(scale*factor,minScale,5)
    x=u-(u-x)*next/scale
    y=v-(v-y)*next/scale
    scale=next;follow=false;constrain()
  }
  function step(dt){
    if(!hero)return
    if(hero.walking&&!walking)follow=true
    walking=hero.walking
    if(!follow)return
    const [u,v]=onEstate(hero.zone,hero.x,hero.y)
    // Follow the feet through the centre of the map, leaving the original
    // framing in place in either room when the player is away from the door.
    if(scale===minScale){x=0;y=0;return}
    const tx=clamp((u-1100)/700,0,1),ty=clamp((v-681)/304,0,1)
    const extra=Math.max(0,scale-1)
    const dx=-east*tx*Math.min(scale,1)-(u-W/2)*extra
    const dy=-south*ty*Math.min(scale,1)-(v-H*.57)*extra
    const k=1-Math.exp(-dt*6.8)
    x+=(dx-x)*k;y+=(dy-y)*k;constrain()
  }
  function cut(id){
    if(!hero)return classic.cut(id)
    scale=minScale;follow=true;step(10)
  }
  function connect(p){
    hero=p;walking=false;cut('lodge')
  }
  return {connect,step,frame,pan,zoom,point,cut}
}
