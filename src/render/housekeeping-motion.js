import * as T from '/three/three.module.js'
import {actorScale,depth,smooth} from '../core/gait.js'
import {cleaningRack} from '../core/house-stations.js'
import {walkingHeight,groundDepth} from '../core/terrain.js'
import {leafBed} from '../core/yard-tracks.js'
import {feet} from '../core/walk-plane.js'
import {gearHeight} from '../core/coat-hooks.js'
import {gripTool,reach,socket} from './arm-reach.js'
import {cleaningTool} from './housekeeping-tools.js'
import {throwStroke} from './throw-pose.js'

const v=(...xyz)=>new T.Vector3(...xyz),up=v(0,1,0)
const toward=(now,goal,dt)=>now+(goal-now)*(1-Math.exp(-dt*12))

function liftItem({root,spine,head,limbs:[right,left]},p,{pickup,bend}){
  const strength=smooth(.13,.96,bend)
  spine.rotation.y-=.16*strength
  head.rotation.x+=.24*strength
  left.arm.rotation.z+=.28*strength
  const aim=v(pickup.x-p.x,gearHeight(pickup.id,false)??6,(feet(pickup)-feet(p))/depth)
  root.updateWorldMatrix(true,true)
  root.parent.localToWorld(aim.divideScalar(actorScale(p)))
  reach(right,socket(right.hand).lerp(aim,strength))
  right.relaxHand?.(.55*strength)
}

// The head slides flat on the floor. Only the shaft pivots. Animate the
// worker round the same two contacts instead of moving a prop on each hand.
export function cleaningPose(rig,p,t,dt){
  const state=p.active?.started&&p.active.floorTool||p.housework,id=state?.tool
  if(rig.cleaners)for(const [key,tool] of Object.entries(rig.cleaners))tool.group.visible=key===id
  if(state?.pickup&&state.bend)return liftItem(rig,p,state)
  const rack=state?.reach??cleaningRack[id]?.at
  if(!rack)return
  const {root,spine,head}=rig
  const scale=actorScale(p),yaw=Math.PI/2-p.heading
  const tool=id?((rig.cleaners??={})[id]??=cleaningTool(root.parent,id)):null
  const active=state.cleaning&&!p.walking?1:0
  const pass=state.leafSweep
  const time=pass?p.phase/p.active.duration:0
  const progress=smooth(.22,.87,time)
  const pushing=pass?smooth(0,.2,time)*(1-smooth(.87,1,time)):0
  if(tool){
    tool.press=pass?pushing:toward(tool.press??0,active,dt)
    tool.contact=state.reach?1:toward(tool.contact??0,0,dt)
  }
  const contact=state.reach?1:Math.max(tool.contact,smooth(0,1,state.park??0))
  const work=tool?.press??0
  const mop=id==='mop',phase=t*(mop?3.8:4.7)
  const side=pass?Math.sign((pass.to.x-pass.from.x)*Math.sin(p.heading)-
    (pass.to.y-pass.from.y)/depth*Math.cos(p.heading)):1
  const swing=pass?side*(2*progress-1):Math.sin(phase),stroke=pass?side:Math.cos(phase)
  const x=work*(mop?7:34)*swing
  const z=work*(33+(mop?21:5)*stroke)
  const turn=point=>point.applyAxisAngle(up,yaw)
  const floor=turn(v(-4+x,12*(1-work),35+z))
  if(pass){
    const {from,to}=pass
    const at={x:from.x+(to.x-from.x)*progress,y:from.y+(to.y-from.y)*progress}
    const h=walkingHeight(at.x,at.y)
    const lift=h+leafBed(at.x,at.y,h)-walkingHeight(p.x,p.y)
    floor.lerp(v(at.x-p.x,lift,groundDepth(at)-groundDepth(p)),pushing)
  }
  floor.lerp(v(rack[0]-p.x,0,(rack[1]-p.y)/depth),contact)
  const joint=floor.clone().addScaledVector(up,tool?.height??18)
  const top=turn(v(-11+x*.18,p.height*.69,28+z*.25))
  top.lerp(v(floor.x,p.height*.7,floor.z),contact)
  if(p.active?.throwItem?.kind==='cleaner'){
    const {wind,release}=throwStroke(p)
    const offset=turn(v(0,19*release-7*wind,27*release-14*wind))
    floor.add(offset)
    joint.add(offset)
    top.add(offset)
  }
  const axis=top.clone().sub(joint).normalize()
  // Keep both hands on fixed sections of the handle throughout a stroke.
  top.copy(joint).addScaledVector(axis,Math.min(145,p.height*.7-(tool?.height??18)))
  if(tool){
    tool.group.visible=true
    tool.group.position.copy(floor).divideScalar(scale)
    tool.group.scale.setScalar(1/scale)
    tool.shaft.quaternion.setFromUnitVectors(up,axis)
    tool.head.rotation.y=yaw+.24*work*stroke+contact*(-1.44-yaw)
  }
  spine.rotation.x+=.15+.18*work+.22*contact+.04*work*stroke
  spine.rotation.y+=.12*work*swing
  head.rotation.x+=.14*work
  const low=top.clone().addScaledVector(axis,-27)
  gripTool(rig,{scale,right:top.toArray(),left:low.toArray(),axis:axis.toArray()})
}
