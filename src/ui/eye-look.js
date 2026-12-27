import {W,H,clamp} from '../render/lens.js'

// Distances are in the game's logical viewport. The same sweep on a laptop
// and an 8K screen produces the same turn. Never take over the system cursor.
const horizontalGain=1.08,verticalGain=.82
const edgeSpeed=1280,tiltSpeed=660
function margin(at,size,band){
  const side=2*at/size-1
  const t=clamp((Math.abs(side)-1+band)/band,0,1)
  return Math.sign(side)*t*t*(3-2*t)
}

export function freeLook(eyes){
  let previous,dx=0,dy=0
  function stop(){previous=null;dx=dy=0}
  function edge(x,y){
    dx=edgeSpeed*margin(x,W,.19)
    dy=tiltSpeed*margin(y,H,.12)
  }
  function move(e,u,v){
    if(e.pointerType!=='mouse'||e.buttons||e.altKey||e.shiftKey||e.ctrlKey)return stop()
    const x=clamp(u,0,W),y=clamp(v,0,H)
    if(previous){
      const a=x-previous.x,b=y-previous.y
      if(a||b)eyes.pan(a*horizontalGain,b*verticalGain)
    }
    previous={x,y}
    edge(x,y)
  }
  function step(dt){
    if(dx||dy)eyes.pan(dx*dt,dy*dt)
  }
  return {stop,move,step,edge}
}
