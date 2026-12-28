import {watchRoute} from '../core/watch-route.js'
import {onEstate} from '../core/property-space.js'
import {feet,walkY} from '../core/walk-plane.js'
import {height} from '../core/gait.js'
import {W,H} from '../render/lens.js'
import {onPorchPanel,walkPoint} from './porch-ground.js'
import {onBathPanel} from './door-target.js'

// The inset faces the same direction throughout an orbit. Keep both people
// inside it and use the exact projection of the last painted frame for taps.
export function watchFrame(viewer,subject){
  const [x,y]=onEstate(viewer.zone,viewer.x,feet(viewer))
  const [u,v]=onEstate(subject.zone,subject.x,feet(subject))
  const h=height(subject),head=Math.min(y-height(viewer),v-h)
  const bottom=Math.max(y,v),span=Math.max(bottom-head,h*1.1)
  const scale=Math.min(H/(span+h*.45),W/(Math.abs(x-u)+h*.95))
  const hall={scale,x:W/2-(x+u)*scale/2,y:H/2-(bottom+head+h*.08)*scale/2}
  const point=(a,b)=>[(hall.x+a*scale)/W,(hall.y+b*scale)/H]
  return {hall,feet:point(x,y),subject:point(u,v-h*.48),width:h*scale}
}

export function watchLive(world,subject,controls){
  const viewer=world.player.person,route=watchRoute(world,subject)
  let canvas,frame,blind=false,enabled=false
  const available=()=>!controls.blocked()&&!controls.occupied()&&!viewer.active&&!viewer.private&&!viewer.recovery&&
    !viewer.reserved&&!viewer.serving&&!viewer.cupMotion&&!viewer.transfer&&!viewer.fishing&&!viewer.bed
  function tap(e){
    if(!frame||!enabled||!available()||e.button!==0)return
    const rect=canvas.getBoundingClientRect()
    const x=(e.clientX-rect.left)/rect.width,y=(e.clientY-rect.top)/rect.height
    if(!blind&&Math.abs(x-frame.subject[0])*W<frame.width*.21&&Math.abs(y-frame.subject[1])*H<frame.width*.46){
      route.follow()
    }else{
      if(onPorchPanel(controls.access(),viewer,frame,x*W,y*H)||onBathPanel(viewer,frame,x*W,y*H))return
      // The inset was projected from feet(), including the lifted paths
      // beside the stove and writing desk. Goals use the walking plane.
      const {zone,local:[u,v]}=walkPoint(frame,x*W,y*H)
      route.walk(zone,[u,walkY(u,v,zone)])
    }
    canvas.dataset.following=String(route.following)
  }
  function inset(target,t){
    if(canvas!==target){
      canvas?.removeEventListener('click',tap)
      canvas=target
      canvas.addEventListener('click',tap)
    }
    const anchor=blind?viewer:subject
    frame=watchFrame(viewer,anchor)
    controls.inset(target,anchor,t,frame.hall)
    const data=target.dataset
    ;[data.feetX,data.feetY]=frame.feet
    ;[data.keeperX,data.keeperY]=onEstate(viewer.zone,viewer.x,feet(viewer))
    if(blind){delete data.subjectX;delete data.subjectY}
    else [data.subjectX,data.subjectY]=frame.subject
    data.following=String(route.following)
  }
  function step(t,sight,free){
    enabled=free&&available()
    const status=route.step(t,sight.visible,enabled)
    if(status==='lost')return status
    if(blind!==(status==='hidden')){
      blind=!blind
      document.body.toggleAttribute('data-watch-blind',blind)
      if(blind)controls.clear()
      frame=undefined
    }
    return status
  }
  function stop(){
    route.stop()
    canvas?.removeEventListener('click',tap)
    document.body.removeAttribute('data-watch-blind')
  }
  return {step,stop,inset,get blind(){return blind}}
}
