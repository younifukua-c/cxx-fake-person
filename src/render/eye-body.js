import * as T from '/three/three.module.js'
import {skeleton} from '../core/actor-spec.js'
import {sillPlant} from '../core/step-over.js'
import {depth} from '../core/country-space.js'
import {eyeHands} from './eye-hands.js'

const outfits=new WeakMap(),views=new WeakMap()
const carried={raincoat:'waxed raincoat',umbrella:'walking umbrella',flashlight:'field torch'}
const shadowOnly=new T.MeshBasicMaterial({colorWrite:false,depthWrite:false,side:T.DoubleSide})
const elbowWeight=.34

// Bind the actual costume once. Hands, fingers and their tools stay on
// the same joints that solve the contact in the daily scene.
export function bindEyeBody(node,rig){
  const {head,spine,pelvis,limbs=[]}=rig
  const neck=spine.children.filter(child=>child.isMesh)
  const shirt=spine.getObjectByName('body')?.parent
  const waist=pelvis?.children.filter(o=>o!==spine&&!limbs.some(l=>o===l.thigh))??[]
  outfits.set(node,{root:rig.root,head,neck,shirt,spine,limbs,waist,keeper:rig.model==='zhou'})
}

// The walk camera is on the foot axis, behind the anatomical eye. Give
// only the colour pass the missing eye relief. Ramp it to zero at the
// wrist and knee so the contact hand, tool and planted foot never move.
// Ease both sides of the elbow together to keep skin under a rolled cuff.
function relief(mesh,view,start,slope,side,shin){
  const matrix=new T.Matrix4()
  const before=mesh.onBeforeRender,after=mesh.onAfterRender
  let active=false
  function begin(renderer,scene,camera,geometry,material,group){
    before.call(this,renderer,scene,camera,geometry,material,group)
    if(camera!==view.camera)return
    active=true
    matrix.copy(this.matrixWorld)
    const m=this.matrixWorld.elements,{x,z}=view.offset
    m[12]-=x*start
    m[14]-=z*start
    m[4]-=x*slope
    m[6]-=z*slope
    if(side&&view.squat){
      // Keep both soles planted and open the knees around the vessel.
      const spread=side*view.squat*.088,back=view.squat*.06
      const scale=shin ? 1/skeleton.shin : -1/skeleton.thigh
      if(shin){m[12]+=spread;m[14]-=back}
      m[4]+=spread*scale
      m[6]-=back*scale
    }
  }
  function reset(){
    if(active)mesh.matrixWorld.copy(matrix)
    active=false
  }
  function end(renderer,scene,camera,geometry,material,group){
    reset()
    after.call(this,renderer,scene,camera,geometry,material,group)
  }
  return {begin,end,restore(){
    reset()
    mesh.onBeforeRender=before
    mesh.onAfterRender=after
  }}
}

function bodyView(node){
  const originals=new Map(),parts=new WeakMap(),applied=[]
  const view={node,offset:new T.Vector3(),shoulder:new T.Vector3(),held:new Set(),items:new Map()}
  function hide(object){
    if(!object.isMesh||originals.has(object))return
    originals.set(object,object.material)
    object.material=shadowOnly
  }
  function bindPart(mesh,start,slope,side,shin){
    if(!mesh.isMesh)return
    let part=parts.get(mesh)
    if(!part){
      part=relief(mesh,view,start,slope,side,shin)
      parts.set(mesh,part)
    }
    mesh.onBeforeRender=part.begin
    mesh.onAfterRender=part.end
    applied.push(part)
  }
  // cast.world returns the figure to its portrait cell even on a failed
  // render. Restore before a portrait or a different camera uses it.
  function restore(event){
    // Portrait cells reuse the same rig after the estate draw.
    if(event?.type==='removed'&&view.jumping)view.jumping.position.y=0
    view.hands?.restore()
    for(const [mesh,material] of originals)mesh.material=material
    originals.clear()
    for(const part of applied)part.restore()
    applied.length=0
    node.removeEventListener('removed',restore)
  }
  const leg=side=>({
    thigh:o=>bindPart(o,1,1/skeleton.thigh,side,false),
    shin:o=>bindPart(o,0,0,side,true)
  })
  return Object.assign(view,{hide,restore,originals,torso:o=>bindPart(o,1,0),
    sleeve:o=>bindPart(o,1,(1-elbowWeight)/skeleton.upperArm),
    forearm:o=>bindPart(o,elbowWeight,elbowWeight/skeleton.forearm),
    legs:{[-1]:leg(-1),[1]:leg(1)}})
}

// The durable switch changes at the start of undressing. Wait until the
// animated hood clears the eye before letting it draw in front of us.
function wornCoat(view,gear){
  const coat=view.items.get(carried.raincoat)
  if(!coat?.visible||(!view.worn&&!gear?.raincoat?.on))return false
  const shell=coat.children.find(o=>o.isGroup)
  if(!shell)return false
  const [body,hood,right,rightCuff,left,leftCuff]=shell.children
  if(!hood||!body)return false
  const distance=hood.getWorldPosition(view.shoulder).distanceTo(view.camera.position)
  if(distance>38)return false
  hood.traverseVisible(view.hide)
  body.traverseVisible(view.torso)
  for(const sleeve of [right,left])sleeve?.traverseVisible(view.sleeve)
  for(const cuff of [rightCuff,leftCuff])cuff?.traverseVisible(view.forearm)
  return true
}

// Gear may be attached directly to the scene so that setting it down
// retains its position. Stop ignoring the object as soon as it is dropped.
function equipment(view,person,gear){
  const scene=view.node.parent
  view.held.clear()
  function take(name){
    let item=view.items.get(name)
    if(!item||item.parent!==scene){
      item=scene?.getObjectByName(name)
      if(!item)return
      view.items.set(name,item)
    }
    view.held.add(item)
  }
  for(const id in carried)if(gear?.[id]?.held||person.houseCarry===id)take(carried[id])
  if(person.houseCarry&&!carried[person.houseCarry])take('house item '+person.houseCarry)
  view.worn=wornCoat(view,gear)
}

// Only the south sill needs a downward look past vertical. Follow the
// posed head after the cup solver runs, without turning back towards the
// player's feet when the eyes pass the rim. Lean over the pouring hand
// to see below the lip and stay on the room side of the bundled curtain.
function planterView(view,head,person,follow){
  const active=person.active
  if(active?.ivy){
    view.planter=active.rootWater?'pour':'touch'
    if(active.rootWater&&person.phase/active.duration>.6)view.poured=person.elapsed
  }
  else if(active||person.walking||person.jump||person.seat||person.bed||person.zone!==sillPlant.zone)view.planter=false
  view.squat=0
  if(!view.planter)return 0
  const {camera}=view,eye=head.localToWorld(view.shoulder.set(0,85,85))
  const height=person.height||220
  const drop=T.MathUtils.clamp(camera.position.y-eye.y,0,height*.56)
  // Keep a little clearance over the freshly wetted rim until the cup
  // has returned to chest height. Walking never inherits this pose.
  const since=person.elapsed-view.poured
  const settle=view.planter==='pour'&&since>=0 ? .4*(1-T.MathUtils.smoothstep(since,.3,.85)) : 0
  if(!drop&&!active&&!settle){view.planter=false;return 0}
  const weight=T.MathUtils.smoothstep(drop,0,.42*height)
  view.squat=height*Math.max(weight,settle)
  const toPot=sillPlant.y/depth-camera.position.z
  const side=view.planter==='pour' ? -.15*height*weight : 0
  const advance=Math.max(0,Math.min(eye.z-camera.position.z,toPot+15))*weight
  if(follow){
    const range=Math.max(1,Math.hypot(toPot,sillPlant.x-camera.position.x))
    const above=camera.position.y-sillPlant.soilHeight
    const front=range-(advance*toPot+side*(sillPlant.x-camera.position.x))/range
    camera.rotation.x+=Math.atan2(above,range)-Math.atan2(above-drop,front)
  }
  camera.position.x+=side
  camera.position.z+=advance
  camera.position.y-=drop
  camera.updateMatrixWorld()
  return drop
}

export function mountEyeBody(camera,node,person,life,follow=true){
  const outfit=outfits.get(node)
  if(!outfit){node.visible=false;return 0}
  const view=outfit.view??=bodyView(node)
  views.set(camera,view)
  view.restore()
  node.addEventListener('removed',view.restore)
  const {offset,shoulder,hide}=view
  view.jumping=person.jump&&outfit.root
  view.camera=camera
  const drop=planterView(view,outfit.head,person,follow)
  equipment(view,person,life?.gear)
  camera.getWorldDirection(offset)
  if(camera.rotation.x<-Math.PI/2&&view.squat)offset.negate()
  offset.y=0
  offset.normalize()
  outfit.spine.localToWorld(shoulder.set(0,skeleton.shoulderY,0))
  const recess=view.worn ? .164 : .127
  const reach=shoulder.sub(camera.position).dot(offset)+(person.height||220)*recess
  offset.multiplyScalar(Math.max(0,reach))
  // During the roll onto the mattress the camera and the torso cross.
  // The blanket covers the sleeper, who still casts a complete shadow.
  if(person.bed){node.traverseVisible(hide);return 0}
  if(outfit.keeper)(view.hands??=eyeHands(outfit.limbs)).show()
  outfit.head.traverseVisible(hide)
  for(const part of outfit.neck)hide(part)
  outfit.shirt?.traverseVisible(view.torso)
  for(const piece of outfit.waist)piece.traverseVisible(view.torso)
  for(const {arm,elbow,hand,thigh,shin,boot,sign} of outfit.limbs){
    for(const part of arm.children)if(part!==elbow)part.traverseVisible(view.sleeve)
    for(const part of elbow.children)if(part!==hand)part.traverseVisible(view.forearm)
    for(const part of thigh.children)if(part!==shin)part.traverseVisible(view.legs[sign].thigh)
    if(view.squat)for(const part of shin.children)if(part!==boot)part.traverseVisible(view.legs[sign].shin)
  }
  return drop
}

export function isEyeBody(camera,object){
  const view=views.get(camera)
  if(!view)return false
  for(let part=object;part;part=part.parent){
    if(part===view.node||view.held.has(part))return true
  }
  return false
}

// Only undo the eye camera's own mask. A room silhouette and the
// wardrobe's normal visibility rules must survive the reflected pass.
export function reflectEyeBody(camera,draw){
  const changed=[]
  const view=views.get(camera),hands=view?.hands?.applied&&view.hands
  try{
    if(hands)hands.restore()
    if(view)for(const [mesh,material] of view.originals){
      if(mesh.material!==shadowOnly)continue
      changed.push(mesh)
      mesh.material=material
    }
    draw()
  }finally{
    if(hands)hands.show()
    for(const mesh of changed)mesh.material=shadowOnly
  }
}
