import {areas} from '../core/grounds.js'
import {standingPoint} from '../core/room.js'
import {mainPassage,sparePassage} from '../core/bedroom-passages.js'
import {barnSwitch} from '../core/barn-space.js'
import {yardOrigin} from '../core/property-space.js'
import {walkY} from '../core/walk-plane.js'
import {depth,vertical,group,project} from './estate-craft.js'

// Coordinates belong to the wall, door jamb or column, not the camera.
// Each entry gives the centre of a switch plate, facing the operator.
function mount(scene,light,bulb){
  const parent=bulb.parent
  if(bulb.userData.wallPlate){
    const [name,...position]=bulb.userData.wallPlate
    return [scene.getObjectByName(name),...position]
  }
  if(light.porch)return [scene.getObjectByName('Entry porch'),-127,131,110]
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
  f.parts.push(on=>{lever.rotation.x=on?-.64:.64})
  return plate
}

// Keep the light and its saved identifier at the original position. A
// click on either the lamp or the switch sends the hand to the switch.
export function fitSwitches(a,fixtures){
  let pending=false
  for(const f of fixtures){
    const {light,source:{bulb}}=f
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
    const stance=light.porch?ground(46,43):ground(62)
    light.stand=yard?areas.yard.nearest(stance):standingPoint(stance)
    const [x,y]=ground(5)
    Object.assign(light,{x,y,height:pt.y+(yard?21:0)})
    f.switchAt=project(pt)
    f.plate=plate
    pending=true
  }
  if(pending)a.flush()
}
