import {W,H,clamp} from '../render/lens.js'

// Distances are in the game's logical viewport. The same sweep on a laptop
// and an 8K screen produces the same turn. Never take over the system cursor.
const horizontalGain=1.08,verticalGain=.82
const edgeSpeed=1280,tiltSpeed=660,maxEdgeInterval=1/30
// Reserve the whole lower HUD row, including gaps and the letterbox corners.
export const overToolbelt=v=>v>=H*.9
function margin(at,size,band){
  const side=2*at/size-1
  const t=clamp((Math.abs(side)-1+band)/band,0,1)
  return Math.sign(side)*t*t*(3-2*t)
}

export function freeLook(eyes){
  let previous,dx=0,dy=0
  function stop(){previous=null;dx=dy=0}
  function edge(x,y,deltaX=0,deltaY=0){
    if(overToolbelt(y))return stop()
    dx=edgeSpeed*margin(x,W,.19)
    dy=tiltSpeed*margin(y,H,.12)
    // A small movement back towards the middle is a correction. Holding
    // the cursor there must not keep pulling against the hand.
    if(dx*deltaX<0)dx=0
    if(dy*deltaY<0)dy=0
  }
  function move(e,u,v){
    if(overToolbelt(v)||e.pointerType!=='mouse'||e.buttons||e.altKey||e.shiftKey||e.ctrlKey)return stop()
    const x=clamp(u,0,W),y=clamp(v,0,H)
    const a=previous?x-previous.x:0,b=previous?y-previous.y:0
    if(a||b)eyes.pan(a*horizontalGain,b*verticalGain)
    edge(x,y,a,b)
    previous={x,y}
  }
  function step(dt){
    // Never replay a long frame stall as a large head movement.
    const seconds=Math.min(dt,maxEdgeInterval)
    if(dx||dy)eyes.pan(dx*seconds,dy*seconds)
  }
  return {stop,move,step,edge}
}
