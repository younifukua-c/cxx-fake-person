import * as T from '/three/three.module.js'
import {areas} from '../core/grounds.js'
import {standingPoint} from '../core/room.js'
import {mainPassage,sparePassage} from '../core/bedroom-passages.js'
import {primaryPassage} from '../core/primary-bath.js'
import {barnSwitch} from '../core/barn-space.js'
import {yardOrigin} from '../core/property-space.js'
import {porchEntry} from '../core/door-space.js'
import {walkY} from '../core/walk-plane.js'
import {depth,vertical,group,project} from './estate-craft.js'
import {trackHandle} from './house-reach.js'

// Coordinates belong to the wall, door jamb or column, not the camera.
// Each entry gives the centre of a switch plate, facing the operator.
function mount(scene,light,bulb){
  const parent=bulb.parent
  if(bulb.userData.wallPlate){
    const [name,...position]=bulb.userData.wallPlate
    return [scene.getObjectByName(name),...position]
  }
  // The canopy and posts disappear near the door. Mount the plate on the
  // fixed hinge jamb below the cut, clear of the handle and the swing.
  if(light.porch)return [scene.getObjectByName('Porch threshold'),porchEntry.half+6,111,10.5]
  if(light.washroom)return light.zone==='yard'?
    [parent,56,126,15]:[scene.getObjectByName('Wall by the stairs'),176,125,2]
  if(parent.name==='Hayloft'){
    light.barn=true
    const side=bulb.position.z>0?1:-1
    return [parent,side*barnSwitch.offset,barnSwitch.height,barnSwitch.z+barnSwitch.depth/2]
  }
  if(parent.name==='Store shelves')return [scene.getObjectByName('Store partition'),105,78,5]
  if(parent.name==='Bed'){
    const main=parent.parent.name==='Main bedroom'
    const id=main?'familyLight':'twinLight'
    const grip=parent.getObjectByName(id+' grip')
    if(grip){
      const point=grip.getWorldPosition(new T.Vector3())
      light.pull={id,at:project(point),height:point.y}
    }
    const passage=main?mainPassage:sparePassage
    const frame=scene.getObjectByName(passage.name)
    return [frame?.children[0],main?-95:86,129,main?14:-14,!main]
  }
}

function attach(a,f,[wall,x,y,z,reverse]){
  const plate=group(wall,x,y,z)
  plate.name='Switch '+f.light.id
  plate.userData.lightId=f.light.id
  if(reverse)plate.rotation.y=Math.PI
  a.beam(plate,'iron',0x544537,0,0,.5,12,19,2)
  a.beam(plate,'brass',0x987147,0,0,1.7,11,18,1.4)
  a.beam(plate,'iron',0x302920,0,0,2.5,5,10,1.2)
  for(const sign of [-1,1])a.oval(plate,'iron',0x554843,0,sign*7,2.4,1,1,.47)
  const lever=group(plate,0,0,3)
  a.beam(lever,'glaze',0xe6d8b9,0,0,2.5,3.6,3.6,6)
  const grip=group(lever,0,0,4)
  grip.name='Switch grip'
  const yard=f.light.zone==='yard'?a.scene.getObjectByName('Courtyard'):null
  f.moveSwitch=(on,person)=>{
    const u=person?.active.started?person.phase/person.active.duration:0
    const press=T.MathUtils.smoothstep(u,.42,.78)
    const angle=(on?-.64:.64)*(1-2*press)
    if(lever.rotation.x!==angle)lever.rotation.x=angle
    if(person)trackHandle(person.active.homeReach,grip,yard)
  }
  return plate
}

// In the fixed oblique view the door jambs can hide a control even when
// its own parent is visible. Test the fixed wall strips once, then follow
// their section state. Sliding door leaves are separate moving parts.
function panelTest(scene){
  const strips=[]
  for(const {name} of [mainPassage,sparePassage,primaryPassage]){
    const wall=scene.getObjectByName(name)?.children[0]
    for(const panel of wall?.userData.beamStops??[])
      strips.push({wall,inverse:new T.Matrix4().multiplyMatrices(wall.matrixWorld,panel).invert()})
  }
  const towardCamera=new T.Vector3(0,depth,vertical)
  const box=new T.Box3(new T.Vector3(-.5,-.5,-.5),new T.Vector3(.5,.5,.5))
  const ray=new T.Ray()
  return at=>strips.find(({inverse})=>ray.set(at,towardCamera).applyMatrix4(inverse).intersectsBox(box))?.wall
}

// The linen shade can still extend past a jamb that covers the bulb.
// Sample the outline once, keeping the target on its exposed side.
function exposedShade(parent,inFront,light){
  const shade=parent.children.find(o=>o.isInstancedMesh&&o.material.name==='Reading lamp • pleated linen')
  if(!shade)return
  const matrix=new T.Matrix4(),point=new T.Vector3(),sum=new T.Vector3()
  shade.getMatrixAt(0,matrix)
  matrix.premultiply(shade.matrixWorld)
  const vertices=shade.geometry.attributes.position
  let count=0
  for(let i=0;i<vertices.count;i+=5){
    point.fromBufferAttribute(vertices,i).applyMatrix4(matrix)
    if(!inFront(point)){sum.add(point);count++}
  }
  if(count){
    sum.divideScalar(count)
    light.edgeHeight=sum.y
    return project(sum)
  }
}

// Preserve the saved lamp key. The wall plate and bedside pull have their
// own targets, and the player must approach the one they actually picked.
export function fitSwitches(a,fixtures){
  let pending=false
  const inFront=panelTest(a.scene)
  for(const f of fixtures){
    const {light,source:{bulb}}=f
    if(light.zone==='hall')f.lampScreen=inFront(f.at)
    if(f.lampScreen)f.edge=exposedShade(bulb.parent,inFront,light)
    const mounting=mount(a.scene,light,bulb)
    if(!mounting?.[0])continue
    if(light.porch)f.source.cutawayRoot=a.scene.getObjectByName('Porch uprights')
    const plate=attach(a,f,mounting)
    plate.updateWorldMatrix(true,false)
    const pt=plate.position.clone()
    const yard=light.zone==='yard'
    const baseX=yard?yardOrigin[0]:0,baseY=yard?yardOrigin[1]-21*vertical:0
    const ground=(z,side=0)=>{
      plate.localToWorld(pt.set(side,0,z))
      const u=pt.x-baseX
      return [u,walkY(u,pt.z*depth-baseY,light.zone)]
    }
    // Stand off the switch axis so the keeper's own hit area never
    // covers the toggle when reaching back to extinguish the lamp.
    // Reach round the open end of the low divider, clear of the mop rack.
    const stance=light.porch?ground(42,-69):bulb.parent.name==='Store shelves'?ground(12,68):ground(62)
    light.stand=yard?areas.yard.nearest(stance):standingPoint(stance)
    const [x,y]=ground(5)
    Object.assign(light,{x,y,height:pt.y+(yard?21:0)})
    f.switchAt=project(pt)
    light.switchHeight=pt.y
    if(!yard)f.plateScreen=inFront(pt)
    f.plate=plate
    pending=true
  }
  if(pending)a.flush()
}
