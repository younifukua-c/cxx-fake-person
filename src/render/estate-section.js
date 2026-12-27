import * as T from '/three/three.module.js'
import {depth,vertical,group} from './estate-craft.js'
import {perception} from '../core/senses.js'
import {feet} from '../core/walk-plane.js'
import {hearth} from '../core/hearth.js'
import {entrySpan} from '../core/bedroom-passages.js'
import {bathroomPassage} from '../core/wash-layout.js'

// Only the fixed partitions facing the camera may be sectioned. Preserve
// furniture depth, the floor, the navigation walls and the physical door.
const walls=['Pantry wall','Landing','Washroom','Hearth room','Office','Wall by the stairs',
  'Store shelves','Store partition']
const mounted={'Wall by the stairs':'ReceptionRadio','Hearth room':'ParlourTV',Washroom:'Vanity mirror'}
const attachedPlaces={
  Office:['drawer','firstAid'],
  'Wall by the stairs':['radio','rates','landingWindow'],
  'Hearth room':['stove','tv']
}

export function intersectsView(observer,span,alreadyCut=false){
  const {x,y,width,dy,top}=span
  const u=T.MathUtils.clamp(observer.x-x,0,width)
  const edge=y+dy*u/width
  const margin=alreadyCut?28:0
  const front=edge-feet(observer)
  if(front<8-margin*.5||front>top+margin)return false
  const d=Math.abs(observer.x-x-u)
  if(d<66+margin)return true
  if(d>230+margin)return false
  // Check the floor behind the near edge, not the projected top of the wall.
  return perception(observer,{x:x+u,y:edge-Math.min(92,front)},true)>(alreadyCut?.34:.54)
}

export function roomSections(a){
  const panels=[]
  a.scene.updateMatrixWorld(true)
  for(const name of walls){
    const panel=a.scene.getObjectByName(name)
    if(!panel)continue
    const inv=panel.matrixWorld.clone().invert()
    const bounds=new T.Box3(),box=new T.Box3()
    for(const mesh of panel.children){
      if(!mesh.isMesh)continue
      if(mesh.isInstancedMesh){
        if(!mesh.boundingBox)mesh.computeBoundingBox()
        box.copy(mesh.boundingBox)
      }else{
        if(!mesh.geometry.boundingBox)mesh.geometry.computeBoundingBox()
        box.copy(mesh.geometry.boundingBox)
      }
      bounds.union(box.applyMatrix4(new T.Matrix4().multiplyMatrices(inv,mesh.matrixWorld)))
    }
    if(bounds.isEmpty())continue
    const length=bounds.max.x,base=group(a.scene)
    base.name=name+' sill'
    base.position.copy(panel.position)
    base.rotation.copy(panel.rotation)
    base.visible=false
    const {center,width}=bathroomPassage
    const spans=name==='Wall by the stairs'?[[0,center-width/2],[center+width/2,length]]:
      [[name==='Hearth room'?entrySpan:0,length]]
    for(const [start,end] of spans){
      a.beam(base,'wood',0x63402c,(end+start)*.5,9,-5,end-start,18,18)
      a.beam(base,'wood',0x96603b,(end+start)*.5,19,-5,end-start+2,4,22)
    }
    if(name==='Hearth room'){
      const {center,slab}=hearth
      a.beam(base,'stone',0x775343,center,4,slab.offset,slab.width,8,slab.depth)
    }
    const span={x:panel.position.x,y:panel.position.z*depth,
      width:Math.cos(panel.rotation.y)*length,dy:-Math.sin(panel.rotation.y)*length*depth,
      top:bounds.max.y*vertical+27}
    const attachment=mounted[name]&&a.scene.getObjectByName(mounted[name])
    panels.push({panel,attachment,span,base})
  }
  a.flush()
  const intersects=(observer,{span,base})=>observer?.zone==='hall'&&intersectsView(observer,span,base.visible)
  let residents=[]
  function clip(observer,people=[]){
    residents=people
    let changed=false
    for(const part of panels){
      const {panel,attachment,base}=part
      const cut=blocked(observer,part)
      if(base.visible===cut)continue
      base.visible=cut
      panel.visible=!cut
      if(attachment)attachment.visible=!cut
      changed=true
    }
    return changed
  }
  function blocked(observer,part){
    if(observer?.zone!=='hall')return false
    if(intersects(observer,part))return true
    // A visible companion can be just inside an open doorway. Cut only
    // the partitions that actually cover their silhouette.
    const {x,width}=part.span
    return residents.some(p=>p!==observer&&!p.absent&&!p.private&&p.visibility>=.42&&
      p.x>=x-46&&p.x<=x+width+46&&intersects(p,part))
  }
  // HUD layout precedes drawing. Predict from the same spans and hysteresis
  // without changing the wall state or consuming the shadow invalidation.
  const hidden=new Set()
  clip.hiddenPlaces=observer=>{
    hidden.clear()
    for(const part of panels){
      const ids=attachedPlaces[part.panel.name]
      if(ids&&blocked(observer,part))for(const id of ids)hidden.add(id)
    }
    return hidden
  }
  return clip
}
