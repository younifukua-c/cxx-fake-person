import {manualWalk} from '../core/manual-walk.js'
import {jumpFromStride} from '../core/sofa-vault.js'

const directions={KeyW:[0,-1],KeyA:[-1,0],KeyS:[0,1],KeyD:[1,0],
  ArrowUp:[0,-1],ArrowLeft:[-1,0],ArrowDown:[0,1],ArrowRight:[1,0]}
const modifier=code=>code==='ShiftLeft'||code==='ShiftRight'

// Only a live campaign view supplies this bearing. The standalone viewer
// and keyboard inspection controls remain available in all other modes.
function observing(scene){
  const view=scene?.visit.focus.view
  return (view==='close'||view==='patrol')&&Number.isFinite(scene.watchAngle)
}

function blocked({world,run,life,visit,props,panels,review}){
  const p=world.player.person
  return visit.pending||visit.focus.gesture||panels.occupied||review||
    run.ending||life.gardening()||life.menu.showing()||life.work.current()||
    (!p.active?.treeClimb&&(!life.free()||p.active))||
    props.pass||p.transfer||p.cupMotion||p.reserved||p.absent||p.fishing
}

// Keep the physical key state outside the simulation and save file.
// An interrupted hold cannot resume after a popup, focus change or reset.
export function walkingKeys(walking,suspended,pad){
  const held=new Set()
  let controller,owner,view,climbing,shift=false,jog=false,tap,route
  function accelerate(){
    if(held.size||suspended())return
    const scene=walking?.()
    if(scene?.visit.focus.view!=='room'||blocked(scene)||scene.world.player.person.active?.treeClimb)return
    route=scene.life.pace
    route?.hold()
  }
  function release(){
    route?.release()
    route=null
  }
  function clear(){
    release()
    tap=null
    jog=false
    held.clear()
    pad?.reset()
    view=null
    if(climbing)climbing.up=climbing.side=0
    climbing=null
    controller?.stop()
    controller=owner=null
    shift=false
  }
  function down(e){
    if(modifier(e.code)){shift=true;accelerate();return false}
    if(!directions[e.code])return false
    const scene=walking?.()
    // While watching, arrows still turn the study camera. WASD moves the
    // player in the same directions as the live inset.
    if(scene?.visit.focus.view!=='room'&&(!observing(scene)||e.code.startsWith('Arrow')))return false
    if(suspended()||blocked(scene))clear()
    else{
      release()
      if(!held.size){
        const mode=scene.visit.focus.view
        const canJog=!e.shiftKey&&!pad?.axis&&!scene.world.player.person.active?.treeClimb
        jog=canJog&&tap?.world===scene.world&&tap.mode===mode&&tap.code===e.code&&e.timeStamp-tap.time<350
        tap=canJog&&!jog?{world:scene.world,mode,code:e.code,time:e.timeStamp}:null
      }else tap=null
      held.add(e.code)
      view=scene.visit.focus.view
      shift=!!e.shiftKey
    }
    return true
  }
  function up(e){
    if(modifier(e.code)&&!e.shiftKey){shift=false;release()}
    if(held.delete(e.code)&&!held.size&&!pad?.axis){
      const first=tap
      clear()
      tap=first
    }
  }
  function direction(props,angle,axis){
    let x=0,z=0
    for(const key of held){
      x+=directions[key][0]
      z+=directions[key][1]
    }
    if(axis){[x,z]=axis}
    else if(props.eyes)return props.eyes.direction(x,z)
    else{x=Math.sign(x);z=Math.sign(z)}
    if(!angle)return [x,z]
    const c=Math.cos(angle),s=Math.sin(angle)
    return [x*c+z*s,z*c-x*s]
  }
  function step(){
    if(!held.size&&!pad?.visible&&!pad?.axis)return
    const scene=walking?.(),watch=observing(scene)
    const disabled=!scene||!watch&&scene.visit.focus.view!=='room'||suspended()||blocked(scene)
    pad?.show(watch&&!disabled)
    if(!held.size&&!pad?.axis)return
    if(disabled||owner&&scene.world!==owner||view&&view!==scene.visit.focus.view)return clear()
    const {world,run,props,visit}=scene
    view=visit.focus.view
    const climb=world.player.person.active?.treeClimb
    if(climbing&&climbing!==climb)return clear()
    if(climb){
      if(controller)return clear()
      owner=world
      climbing=climb
      const [x,z]=direction({},0)
      climb.side=x;climb.up=-z
      return
    }
    if(world.player.person.jump?.vault)return
    if(!controller){
      visit.showActions(false)
      props.cancel()
      owner=world
      controller=manualWalk(world,run)
    }
    const zone=world.player.person.zone
    const [dx,dz]=watch?direction({},scene.watchAngle,pad?.axis):direction(props,scene.angle)
    if(!controller.steer(dx,dz,shift,jog))return clear()
    if(zone!==world.player.person.zone)visit.overlay.hud()
  }
  function jump(){
    const scene=walking?.()
    if(scene?.visit.focus.view!=='room'||suspended()||blocked(scene)||scene.world.player.person.active?.treeClimb)return false
    return jumpFromStride(scene.world,...direction(scene.props,scene.angle))
  }
  function releasePad(){
    if(held.size)return
    controller?.stop()
    controller=owner=view=tap=null
    jog=false
  }
  return {down,up,step,clear,jump,accelerate,releasePad}
}
