import {W,H,clamp} from '../render/lens.js'
import {eyeCamera} from '../render/eye-camera.js'
import {manorCamera} from '../render/manor-camera.js'

export function faceCursor(stage,room,current){
  stage.addEventListener('pointermove',e=>{
    const actor=e.shiftKey&&current()
    if(!actor||actor.person.walking||actor.person.active)return
    const box=stage.getBoundingClientRect()
    const [x,y]=room.point((e.clientX-box.left)*W/box.width,(e.clientY-box.top)*H/box.height)
    actor.face({x,y})
  })
}

// Preserve map coordinates for schedules, sound and authored work sites.
// The camera and all physical clicks use the walker's own line of sight.
export function estateCamera(stage,firstPerson){
  const plan=manorCamera()
  if(!firstPerson)return plan
  const eyes=eyeCamera()
  let edge=0,last
  function clear(){edge=0;last=null}
  stage.addEventListener('pointerleave',clear)
  stage.addEventListener('pointerdown',clear)
  window.addEventListener('blur',clear)
  function look(e,u,v){
    if(e.pointerType!=='mouse'||e.buttons||e.altKey||e.shiftKey||e.ctrlKey){
      clear()
      return
    }
    // Decouple small pointer corrections from a full turn. A deliberate
    // move to either edge pans continuously without trapping the cursor.
    if(last&&e.timeStamp-last.time<240){
      const dx=u-last.u,dy=v-last.v
      if(Math.hypot(dx,dy)<W*.35)eyes.pan(dx*.48,dy*.42)
    }
    last={u,v,time:e.timeStamp}
    edge=Math.sign(u-W/2)*clamp((Math.abs(2*u/W-1)-.925)/.075,0,1)
  }
  function step(dt){
    plan.step(dt)
    if(edge)eyes.pan(edge*dt*920,0)
  }
  return {...plan,eyes,step,look,pan:eyes.pan,zoom:eyes.zoom,
    connect(p){clear();plan.connect(p);eyes.connect(p)},
    homestead(){clear();eyes.cut();plan.homestead()},
    workPoint:eyes.point,
    frame(){return {...plan.frame(),eyes:true}}}
}
