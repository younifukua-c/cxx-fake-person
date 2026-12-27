import * as T from '/three/three.module.js'
import {yardOrigin} from '../core/property-space.js'
import {lightWanted} from '../core/lamp-use.js'
import {bathroomEntry} from '../core/estate-layout.js'
import {walkY} from '../core/walk-plane.js'
import {depth,project,vertical} from './estate-craft.js'
import {fitSwitches} from './lamp-switches.js'

// Fixtures are anchored after furniture placement. The ten moving light
// uniforms are only a rendering budget and never participate in targeting.
function fixture(source){
  const {bulb}=source
  const at=bulb.getWorldPosition(new T.Vector3())
  let yard=false,washroom=false,porch=false,kitchen=false
  for(let o=bulb.parent;o;o=o.parent){
    yard||=o.name==='Courtyard'||o.name==='Entry porch'
    washroom||=o.name==='Washstand'||o.name==='Outhouse'
    porch||=o.name==='Entry porch'
    kitchen||=o.name==='Farmhouse kitchen'
  }
  const [u,v]=project(at)
  const x=yard?u-yardOrigin[0]:u
  const y=at.z*depth-(yard?yardOrigin[1]-21*vertical:0)
  const candle=bulb.distance===96&&bulb.color.getHex()===0xffad53
  const id=bulb.userData?.id??(candle?'wick':'lamp')+':'+[u,v,at.y].map(Math.round).join(':')
  const light={id,kind:'light',zone:yard?'yard':'hall',x,y,u,v,candle,washroom,porch,kitchen,
    lampHeight:at.y,height:at.y+(yard?21:0),reach:yard?196:185}
  if(washroom&&!yard)[light.x,light.y]=bathroomEntry.at
  else light.y=walkY(x,y,light.zone)
  const power=bulb.userData.applyPower
  return {source,at,light,parts:power?[power]:[]}
}

// Bridge lanterns share one glass draw. Per-instance emission keeps the
// unlit chimneys transparent without extinguishing their neighbours.
function chimney(mesh,point,matrix,nearest){
  const original=mesh.material
  mesh.material=original.clone()
  mesh.material.onBeforeCompile=original.onBeforeCompile
  if(mesh.count===1){
    mesh.getMatrixAt(0,matrix)
    point.setFromMatrixPosition(matrix).applyMatrix4(mesh.matrixWorld)
    nearest(110)?.parts.push(on=>{mesh.material.emissiveIntensity=on?original.emissiveIntensity:0})
    return
  }
  const lit=new T.InstancedBufferAttribute(new Float32Array(mesh.count),1)
  // Geometry attributes are read-only and shared with the scanned asset.
  const scan=mesh.geometry
  const shape=new T.BufferGeometry().setIndex(scan.index)
  for(const [name,attribute] of Object.entries(scan.attributes))shape.setAttribute(name,attribute)
  mesh.geometry=shape.setAttribute('lampState',lit)
  mesh.material.onBeforeCompile=function(shader,renderer){
    original.onBeforeCompile.call(this,shader,renderer)
    shader.vertexShader='attribute float lampState; varying float vLamp;\n'+shader.vertexShader
      .replace('#include <begin_vertex>','#include <begin_vertex>\n vLamp=lampState;')
    shader.fragmentShader='varying float vLamp;\n'+shader.fragmentShader
      .replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\n totalEmissiveRadiance*=vLamp;')
  }
  for(let i=0;i<mesh.count;i++){
    mesh.getMatrixAt(i,matrix)
    point.setFromMatrixPosition(matrix).applyMatrix4(mesh.matrixWorld)
    nearest(110)?.parts.push(on=>{
      lit.setX(i,on?1:0)
      lit.needsUpdate=true
    })
  }
}
function associate(a,fixtures){
  const point=new T.Vector3(),matrix=new T.Matrix4()
  const porch=fixtures.find(f=>f.light.porch)
  const barn=fixtures.find(f=>f.source.bulb.parent.name==='Hayloft'&&f.source.bulb.position.z<0)
  // Each front window follows the nearest interior fixture.
  function bay(){
    let winner,distance=Infinity
    for(const f of fixtures){
      if(f.light.zone!=='hall'||f.light.candle||f.light.washroom||f.light.y<500)continue
      const gap=Math.abs(f.at.x-point.x)
      if(gap<distance){winner=f;distance=gap}
    }
    return winner
  }
  function nearest(max){
    let result
    for(const f of fixtures){
      const d=point.distanceTo(f.at)
      if(d<max){max=d;result=f}
    }
    return result
  }
  const cold=new T.Color(0x685e4f)
  function bind(o){
    const mat=o.material
    if(!mat||o.userData.connectedLight)return
    if(o.isInstancedMesh&&o.instanceColor&&mat===a.surfaces.bulb){
      o.userData.connectedLight=true
      if(!o.geometry.boundingBox)o.geometry.computeBoundingBox()
      const middle=o.geometry.boundingBox.getCenter(new T.Vector3())
      for(let i=0;i<o.count;i++){
        o.getMatrixAt(i,matrix)
        point.copy(middle).applyMatrix4(matrix).applyMatrix4(o.matrixWorld)
        const color=new T.Color()
        o.getColorAt(i,color)
        const tint=color.getHex()
        const window=o.parent.name==='FarmhouseFront'
        const loft=barn&&(tint===0xb4804a||tint===0x83512b)
        const f=window?(tint===0xffdd97?porch:bay()):loft?barn:nearest(64)
        if(!f)continue
        if(!window&&!loft){
          // A nearby lighter flame can share the bulb material with a
          // nightstand. Only bind glass mounted on this fixture's assembly.
          const owner=f.source.bulb.parent
          if(owner!==o&&owner!==o.parent&&owner!==o.parent.parent)continue
          // Point lights sit in front of the glass to prevent self-shadow.
          // Keep their original coordinates for saves and eye-level picking.
          if(!f.light.candle){
            f.light.lampAt=project(point)
            f.light.lampHeight=point.y
          }
        }
        if(f.light.candle){
          if(!o.boundingSphere)o.computeBoundingSphere()
          const tip=matrix.clone(),out=new T.Matrix4().makeScale(0,0,0)
          f.parts.push(on=>{
            o.setMatrixAt(i,on?tip:out)
            o.instanceMatrix.needsUpdate=true
          })
          continue
        }
        f.parts.push(on=>{
          o.setColorAt(i,on?color:cold)
          o.instanceColor.needsUpdate=true
        })
      }
    }else if(o.isSprite&&mat.blending===T.AdditiveBlending){
      o.getWorldPosition(point)
      const f=o.parent.name==='FarmhouseFront'?(o.position.z>50?porch:bay()):nearest(55)
      f?.parts.push(on=>{o.visible=on})
    }else if(o.isInstancedMesh&&(mat===a.surfaces.chimney||mat===a.surfaces.bridgeGlass)){
      chimney(o,point,matrix,nearest)
    }else if(mat.name==='Reading lamp • pleated linen'||mat.emissive?.getHex()===0x242c06){
      o.getWorldPosition(point)
      const f=nearest(115)
      if(!f)return
      o.material=mat.clone()
      o.material.onBeforeCompile=mat.onBeforeCompile
      f.parts.push(on=>{o.material.emissiveIntensity=on?mat.emissiveIntensity:0})
    }else if(mat.isMeshBasicMaterial&&mat.color.getHex()===0xffedb1){
      o.getWorldPosition(point)
      const f=nearest(38)
      if(!f)return
      o.material=mat.clone()
      f.parts.push(on=>o.material.color.copy(on?mat.color:cold))
    }
  }
  a.scene.traverse(bind)
  // Scanned chimneys and bridge wicks arrive after the initial traversal.
  const late=new Set(fixtures.filter(f=>f.source.bulb.parent.name==='Well light'||
    f.source.bulb.color.getHex()===0xffac57).map(f=>f.source.bulb.parent))
  for(const parent of late){
    parent.addEventListener('childadded',e=>{
      e.child.updateWorldMatrix(true,true)
      const counts=fixtures.map(f=>f.parts.length)
      bind(e.child)
      fixtures.forEach((f,j)=>{
        for(let i=counts[j];i<f.parts.length;i++)f.parts[i](f.light.on)
      })
    })
  }
}
export function houseLights(a,sources){
  let fixtures,targets,bounce,kitchen
  return function prepare(props,people,darkness){
    if(!fixtures){
      a.scene.updateMatrixWorld(true)
      bounce=sources.find(s=>s.bulb.parent.name==='Butcher block')
      fixtures=sources.filter(s=>s!==bounce&&!s.window&&!s.bulb.userData.appliance&&s.bulb.color.getHex()!==0xff963c&&
        s.bulb.distance!==54&&s.bulb.distance!==67).map(fixture)
      kitchen=fixtures.find(f=>f.light.kitchen)
      fitSwitches(a,fixtures)
      targets=fixtures.map(f=>f.light)
      associate(a,fixtures)
    }
    props.fixtures=targets
    const operator=people.find(p=>p.active?.lightSwitch)
    for(const {source,light,parts,plate,switchAt,lampScreen,edge,plateScreen,moveSwitch} of fixtures){
      let o=source.bulb
      while(o?.visible)o=o.parent
      const covered=!props.eyes&&lampScreen?.visible
      light.edgeAt=covered?edge:null
      light.hidden=!!o||!!(covered&&!edge)
      if(plate){
        o=plate
        while(o?.visible)o=o.parent
        light.switchAt=o||(!props.eyes&&plateScreen?.visible)?null:switchAt
      }
      const on=lightWanted(light,props.life,people,darkness)
      moveSwitch?.(on,operator?.active.lightSwitch===light.id?operator:null)
      if(light.on===on)continue
      light.on=on
      source.off=!on
      for(const part of parts)part(on)
    }
    if(bounce)bounce.off=!kitchen?.light.on
  }
}
