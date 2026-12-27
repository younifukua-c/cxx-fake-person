import * as T from '/three/three.module.js'
import {depth,vertical} from './estate-craft.js'
import {smooth} from '../core/gait.js'
import {leafRest} from '../core/yard-tracks.js'
import {walkingHeight} from '../core/terrain.js'
import {groundLeaves,leafAge} from '../core/leaf-litter.js'
import {litterBlade} from './litter-blade.js'
import {litterSites} from './litter-sites.js'
import {socket} from './arm-reach.js'

const hands=new WeakMap()
const forward=new T.Vector3(),normal=new T.Vector3(),tilt=new T.Quaternion()
const pose=new T.Object3D(),pigment=new T.Color()
const mix=(a,b,t)=>a+(b-a)*t

function batch(model,capacity,parent){
  const mesh=new T.InstancedMesh(model.geometry,model.mat,capacity)
  mesh.name='Fallen leaves'
  mesh.userData.litter=true
  mesh.userData.leafIds=[]
  mesh.receiveShadow=true
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  mesh.count=0
  parent.add(mesh)
  return mesh
}
function publish(mesh,all=true){
  mesh.visible=mesh.count>0
  mesh.boundingBox=mesh.boundingSphere=null
  mesh.instanceMatrix.needsUpdate=true
  if(all&&mesh.instanceColor)mesh.instanceColor.needsUpdate=true
  mesh.userData.leafIds.length=mesh.count
}

function place(mesh,item,age,elapsed,move,u,i=mesh.count++){
  const f=item.flight
  const t=f?Math.min(1,(elapsed-f.at)/f.duration):1
  let {x,y,angle}=item,pitch=0,roll=0,lift=0
  const flying=t<1
  if(flying){
    const sway=Math.sin(Math.PI*t),turn=f.phase+9*t
    x=mix(f.x,x,t)+sway*21*Math.sin(turn)
    y=mix(f.y,y,t)+sway*depth*16*Math.cos(turn)
    lift=f.h*(1-t*(.42+.58*t))+.07*f.h*sway*Math.sin(turn)
    pitch=(1-t)*.86+sway*.9*Math.cos(turn)
    roll=sway*.94*Math.sin(turn)
    angle-=4*(1-t)
  }else if(move){
    x=mix(x,move.x,u)
    y=mix(y,move.y,u)
    lift=2*Math.sin(Math.PI*u)
  }
  const h=walkingHeight(x,y),mould=smooth(.14,1,age)
  const bias=leafRest(x,y,h,angle,age)*t
  pose.position.set(x,h+lift+bias,(y+h*vertical)/depth)
  const scale=item.size
  pose.scale.set(scale,scale*mix(1,.31-.23*mould,t*t),scale)
  pose.rotation.set(pitch,angle,roll,'YXZ')
  if(h!==0&&!flying){
    const dx=walkingHeight(x+3,y)-h,dz=walkingHeight(x,y+3*depth)-h
    pose.quaternion.premultiply(tilt.setFromUnitVectors(pose.up,normal.set(-dx,3,-dz).normalize()))
  }
  pose.updateMatrix()
  mesh.setMatrixAt(i,pose.matrix)
  mesh.setColorAt(i,pigment.setRGB(item.tone??.7,age,.5+.5*Math.cos(item.angle)))
  mesh.userData.leafIds[i]=item.id
  return flying
}

export function fallenLeaves(a,yard){
  const edges=litterSites(a,yard),rain={value:0},detail={value:0}
  const models=new Map(),outside=new T.Group(),hand=new T.Group()
  outside.name='Orchard and forest floor'
  hand.name='house item leaf'
  hand.visible=false
  a.scene.add(hand)
  yard.add(outside)
  function model(id){
    if(!models.has(id))models.set(id,{...litterBlade(a,id,edges[id],rain,detail),items:[]})
    return models.get(id)
  }
  hands.set(a.scene,{hand,model})
  let last,revision,cx,cy,range,minute,lastSweep
  const flying=new Map()
  return function step(life,hero,x,y,scale,eyes){
    hand.visible=false
    const state=life?.litter
    outside.visible=!!state
    if(!state)return
    rain.value=life.leafWater??0
    detail.value=eyes?1:smooth(1.25,2,scale)
    const radius=eyes?1350:Math.max(830,Math.min(2000,1640/(scale||1)))
    const action=hero?.active
    const sweep=action?.started&&action.floorTool?.leafSweep
    // The repeated work on still frames is just a clock and position check.
    if(state!==last||revision!==state.revision||Math.abs(radius-range)>100||
      Math.abs(x-cx)>125||Math.abs(y-cy)>125*depth||minute!==Math.floor(state.clock)){
      last=state;revision=state.revision;cx=x;cy=y;range=radius;minute=Math.floor(state.clock)
      for(const m of models.values())m.items.length=0
      for(const item of groundLeaves(life,x,y,radius+180,state.clock,true))model(item.species).items.push(item)
    }else if(!sweep&&!lastSweep){
      // Once grounded, an instance needs no new matrix until its
      // colour changes or an action moves it. Only track live flights.
      for(const [mesh,group] of flying){
        for(const [index,item] of group){
          if(!place(mesh,item,item.age,state.elapsed,null,0,index))group.delete(index)
          mesh.instanceMatrix.addUpdateRange(index*16,16)
        }
        if(!group.size)flying.delete(mesh)
        publish(mesh,false)
      }
      return
    }
    lastSweep=sweep
    flying.clear()
    const moves=sweep&&new Map(sweep.moves.map(v=>[v.item.id,v]))
    const u=sweep?smooth(.22,.87,hero.phase/action.duration):0
    for(const m of models.values()){
      const n=m.items.length
      if(!m.mesh&&!n)continue
      if(!m.mesh||m.mesh.instanceMatrix.count<n){
        if(m.mesh){outside.remove(m.mesh);m.mesh.dispose()}
        m.mesh=batch(m,2**Math.ceil(Math.log2(Math.max(32,n))),outside)
      }
      const mesh=m.mesh
      mesh.count=0
      mesh.instanceMatrix.clearUpdateRanges()
      for(const item of m.items){
        const age=leafAge(item,state.clock)
        if(age<1&&place(mesh,item,age,state.elapsed,moves&&moves.get(item.id),u)){
          if(!flying.has(mesh))flying.set(mesh,new Map())
          flying.get(mesh).set(mesh.count-1,item)
        }
      }
      publish(mesh)
    }
  }
}

export function restingLeaf(scene,parent,item){
  const mesh=batch(hands.get(scene).model(item.species),1,parent)
  mesh.count=1
  mesh.setMatrixAt(0,new T.Matrix4().makeScale(item.size,item.size,item.size))
  mesh.setColorAt(0,pigment.setRGB(item.tone??.7,item.age??0,.5+.5*Math.cos(item.angle)))
  mesh.position.y=.65
  publish(mesh)
}

export function carryLeaf(scene,rig,p,grasp){
  const entry=hands.get(scene),item=p.heldLeaf
  if(!entry||!item)return
  const {hand,model}=entry,m=model(item.species)
  if(!m.carried)m.carried=batch(m,1,hand)
  for(const child of hand.children)child.visible=child===m.carried
  const mesh=m.carried
  mesh.count=1
  mesh.setMatrixAt(0,new T.Matrix4().makeTranslation(0,0,.46))
  mesh.setColorAt(0,pigment.setRGB(item.tone??.7,item.age??0,.5+.5*Math.cos(item.angle)))
  publish(mesh)
  hand.visible=true
  hand.scale.setScalar(item.size)
  hand.rotation.set(-.34,rig.root.rotation.y,.1,'YXZ')
  if(p.active)hand.position.copy(socket(rig.limbs[0].hand))
  else grasp(rig,hand,0,-174,642,254,forward.set(0,0,1),1,true)
}
