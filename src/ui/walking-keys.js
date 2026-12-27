import {manualWalk} from '../core/manual-walk.js'
import {jumpFromStride} from '../core/sofa-vault.js'

const directions={KeyW:[0,-1],KeyA:[-1,0],KeyS:[0,1],KeyD:[1,0],
  ArrowUp:[0,-1],ArrowLeft:[-1,0],ArrowDown:[0,1],ArrowRight:[1,0]}
const modifier=code=>code==='ShiftLeft'||code==='ShiftRight'

function blocked({world,run,life,visit,props,panels,review}){
  const p=world.player.person
  return visit.focus.view!=='room'||visit.pending||visit.focus.gesture||panels.occupied||review||
    run.ending||life.gardening()||life.menu.showing()||life.work.current()||
    (!p.active?.treeClimb&&(!life.free()||p.active))||
    props.pass||p.transfer||p.cupMotion||p.reserved||p.absent||p.fishing
}

// Keep the physical key state outside the simulation and save file.
// An interrupted hold cannot resume after a popup, focus change or reset.
export function walkingKeys(walking,suspended){
  const held=new Set()
  let controller,owner,climbing,shift=false,jog=false,tap,route
  function accelerate(){
    if(held.size||suspended())return
    const scene=walking?.()
    if(!scene||blocked(scene)||scene.world.player.person.active?.treeClimb)return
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
    // Classic mode and close-up inspection retain their original shortcuts.
    if(scene?.visit.focus.view!=='room')return false
    if(suspended()||blocked(scene))clear()
    else{
      release()
      if(!held.size){
        const canJog=!e.shiftKey&&!scene.world.player.person.active?.treeClimb
        jog=canJog&&tap?.world===scene.world&&tap.code===e.code&&e.timeStamp-tap.time<350
        tap=canJog&&!jog?{world:scene.world,code:e.code,time:e.timeStamp}:null
      }else tap=null
      held.add(e.code)
      shift=!!e.shiftKey
    }
    return true
  }
  function up(e){
    if(modifier(e.code)&&!e.shiftKey){shift=false;release()}
    if(held.delete(e.code)&&!held.size){
      const first=tap
      clear()
      tap=first
    }
  }
  function direction(props,angle){
    let x=0,z=0
    for(const key of held){
      x+=directions[key][0]
      z+=directions[key][1]
    }
    if(props.eyes)return props.eyes.direction(x,z)
    x=Math.sign(x);z=Math.sign(z)
    if(!angle)return [x,z]
    const c=Math.cos(angle),s=Math.sin(angle)
    return [x*c+z*s,z*c-x*s]
  }
  function step(){
    if(!held.size)return
    const scene=walking()
    if(!scene||suspended()||blocked(scene)||owner&&scene.world!==owner)return clear()
    const {world,run,props,visit}=scene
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
    const [dx,dz]=direction(props,scene.angle)
    if(!controller.steer(dx,dz,shift,jog))return clear()
    if(zone!==world.player.person.zone)visit.overlay.hud()
  }
  function jump(){
    const scene=walking?.()
    if(!scene||suspended()||blocked(scene)||scene.world.player.person.active?.treeClimb)return false
    return jumpFromStride(scene.world,...direction(scene.props,scene.angle))
  }
  return {down,up,step,clear,jump,accelerate}
}
