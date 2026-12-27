import {W,H} from '../render/lens.js'
import {freeLook,overToolbelt} from './eye-look.js'
import {sensitivity} from './mouse-sensitivity.js'
import {eyeCamera} from '../render/eye-camera.js'
import {manorCamera} from '../render/manor-camera.js'
import {planCompass} from './plan-compass.js'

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
  if(!firstPerson){
    if(stage?.parentNode)planCompass(stage,plan)
    return plan
  }
  const eyes=eyeCamera()
  const pan=(dx,dy)=>eyes.pan(dx*sensitivity,dy*sensitivity)
  const {move:look,stop:clear,step:turn,edge}=freeLook({pan})
  function step(dt){
    plan.step(dt)
    turn(dt)
  }
  return {...plan,eyes,step,look,stopLook:clear,dragEdge:edge,overToolbelt,pan,zoom:eyes.zoom,
    connect(p){clear();plan.connect(p);eyes.connect(p)},
    homestead(){clear();eyes.cut();plan.homestead()},
    workPoint:eyes.point,
    frame(){return {...plan.frame(),eyes:true}}}
}
