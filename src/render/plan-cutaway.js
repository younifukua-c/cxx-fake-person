import {Box3,Matrix4,Ray,Vector3} from '/three/three.module.js'
import {depth} from '../core/country-space.js'
import {feet} from '../core/walk-plane.js'

const rise=Math.sqrt(1-depth*depth)
const north=new Set(['Main bedroom','North kitchen','Second bedroom','East wall'])
const bedrooms=new Set(['Main bedroom','Second bedroom'])
const partitions=new Set(['Pantry wall','Landing','Washroom','Hearth room','Office','Wall by the stairs',
  'Store shelves','Store partition','Scullery','Bedroom side','Parlour west','En suite basin wall',
  'En suite tub wall','En suite front','Main bedroom door','Second bedroom door','En suite door'])
const attached={'Wall by the stairs':'ReceptionRadio','Hearth room':'ParlourTV'}
const lowerTrim=22,halfWidth=32

// Fit the box in the wall's own axes. A world-aligned box for an angled
// partition would cover the entire triangular aisle in front of it.
function localBounds(node,inverse){
  const bounds=new Box3(),box=new Box3(),transform=new Matrix4()
  node.traverse(child=>{
    if(!child.isMesh)return
    const shape=child.isInstancedMesh?child:child.geometry
    if(!shape.boundingBox)shape.computeBoundingBox()
    transform.multiplyMatrices(inverse,child.matrixWorld)
    bounds.union(box.copy(shape.boundingBox).applyMatrix4(transform))
  })
  return bounds
}

function housePanels(scene){
  const named=new Map(scene.children.map(node=>[node.name,node]))
  const panels=[],caps=[]
  for(const [name,wall] of named){
    if(!north.has(name)&&!partitions.has(name)&&name!=='Lodge')continue
    wall.updateWorldMatrix(true,true)
    const inverse=wall.matrixWorld.clone().invert()
    const bounds=new Box3(),parts=[]
    for(const child of wall.isMesh?[wall]:wall.children){
      // Beds, rugs and wardrobes are parented to the bedroom's back wall.
      // Keep their actual depth and their own animation/visibility.
      if(bedrooms.has(name)&&(child.name==='Bed'||child.name.endsWith(' wardrobe')||child.name.endsWith('reading table')))continue
      const box=localBounds(child,inverse)
      if(box.isEmpty()||box.max.y<=lowerTrim)continue
      if(name==='Lodge'){
        // The four back-wall headers share one fixed batch, separate from
        // the foundation stones and the low southern window sections.
        if(child.isMesh&&box.max.y>200)caps.push(child)
        continue
      }
      bounds.union(box)
      parts.push(child)
    }
    if(bounds.isEmpty())continue
    const attachment=named.get(attached[name])
    if(attachment)parts.push(attachment)
    panels.push({wall,inverse,bounds,parts,sill:named.get(name+' sill'),rear:north.has(name)})
  }
  return {panels,caps}
}

const unchanged=()=>{}
export function planCutaway(scene){
  let house
  const ray=new Ray(),hit=new Vector3(),source=new Vector3(),direction=new Vector3(),across=new Vector3()
  function covers({inverse,bounds},person){
    source.set(person.x,lowerTrim,feet(person)/depth)
    for(const offset of [0,-halfWidth,halfWidth]){
      ray.origin.copy(source).addScaledVector(across,offset).applyMatrix4(inverse)
      ray.direction.copy(direction).transformDirection(inverse)
      if(ray.intersectBox(bounds,hit))return true
    }
    return false
  }
  // Use only actors already visible to the player. The scene's normal
  // cutaway, navigation and room privacy decisions remain authoritative.
  return (angle,hero,people=[])=>{
    if(!angle||hero?.zone!=='hall'||hero.absent)return unchanged
    house??=housePanels(scene)
    const sin=Math.sin(angle),cos=Math.cos(angle)
    direction.set(sin*rise,depth,cos*rise)
    across.set(cos,0,-sin)
    const others=people.filter(p=>p!==hero&&p.zone==='hall'&&!p.absent&&!p.private&&p.visibility>=.42)
    const hidden=[],revealed=[]
    function hide(node){
      if(!node.visible)return
      hidden.push(node)
      node.visible=false
    }
    for(const panel of house.panels){
      if(!panel.wall.visible)continue
      if(!covers(panel,hero)&&!others.some(p=>covers(panel,p)))continue
      panel.parts.forEach(hide)
      if(panel.rear)house.caps.forEach(hide)
      if(panel.sill&&!panel.sill.visible){
        revealed.push(panel.sill)
        panel.sill.visible=true
      }
    }
    return ()=>{
      for(const node of hidden)node.visible=true
      for(const node of revealed)node.visible=false
    }
  }
}
