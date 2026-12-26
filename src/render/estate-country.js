import * as T from '/three/three.module.js'
import {mergeGeometries} from '/three/utils/BufferGeometryUtils.js'
import {countryHeight,cellSize,woodland,depth,survey} from '../core/country-space.js'
import {noise} from './garden-craft.js'
import {group,vertical} from './estate-craft.js'
import {pineStand} from './estate-grove.js'
import {loadSet} from './estate-surfaces.js'
import {meadowPoint,meadow} from './estate-soil.js'

// Reuse the same pine construction as the edge of the garden. Bake a few
// specimens once, then instance whole trees rather than every twig per cell.
function pine(a,h){
  const tree=pineStand(a,new T.Group(),[[0,0,h]])
  a.flush()
  const parts=new Map(),matrix=new T.Matrix4(),color=new T.Color()
  for(const mesh of tree.children){
    if(mesh.material.transparent)continue
    if(!parts.has(mesh.material))parts.set(mesh.material,[])
    for(let i=0;i<mesh.count;i++){
      mesh.getMatrixAt(i,matrix)
      mesh.getColorAt(i,color)
      const geo=mesh.geometry.clone().applyMatrix4(matrix)
      geo.deleteAttribute('windBase') // Outer tree origins are already at the trunk base.
      const rgb=new Float32Array(geo.attributes.position.count*3)
      for(let j=0;j<rgb.length;j+=3)color.toArray(rgb,j)
      geo.setAttribute('color',new T.BufferAttribute(rgb,3))
      parts.get(mesh.material).push(geo)
    }
    mesh.dispose()
  }
  return [...parts].map(([material,parts])=>{
    const mat=material.clone()
    mat.userData.windKind=material===a.surfaces.fir?'outerFir':'outerStem'
    mat.vertexColors=true
    return [mergeGeometries(parts),mat]
  })
}

const half=8,span=cellSize*half*2
function forestFloor(root,a){
  // A whole number of subdivisions per streamed cell keeps overlapping
  // vertices, interpolated colour and surface normals fixed when panning.
  const grid=half*2*8,row=grid+1
  const ground=meadow(a.surfaces.litter)
  const geo=new T.PlaneGeometry(span,span,grid,grid).rotateX(-Math.PI/2)
  const {position,uv}=geo.attributes
  const colors=new T.BufferAttribute(new Float32Array(position.count*3),3)
  geo.setAttribute('color',colors)
  const land=new T.Mesh(geo,ground)
  land.name='Wild ground'
  land.receiveShadow=true
  land.frustumCulled=false
  root.add(land)
  return (x0,z0)=>{
    for(let i=0;i<position.count;i++){
      const dx=(i%row)/grid*span-span/2,dz=Math.floor(i/row)/grid*span-span/2
      const x=x0+dx,z=z0+dz,h=countryHeight(x,z)
      position.setXYZ(i,dx,h,dz+h*vertical/depth)
      meadowPoint(x,z,uv,i,colors)
    }
    position.needsUpdate=uv.needsUpdate=colors.needsUpdate=true
    geo.computeVertexNormals()
  }
}

// Small fragments share a chipped silhouette. Only the central outcrop
// in each rock cluster needs the full scanned mesh.
function crag(){
  const geo=new T.IcosahedronGeometry(1,1)
  const p=geo.attributes.position
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
    const fracture=1+.15*Math.sin(7*x+5*z-3*y)+.07*Math.cos(z*11+y*3)
    p.setXYZ(i,x*fracture+.14*y,Math.min(.68+x*.26,y*fracture),z*fracture)
  }
  geo.computeVertexNormals()
  return geo
}

export function countryView(a,yard){
  const root=group(yard)
  root.name='Outer woods'
  const updateFloor=forestFloor(root,a)
  const batches=[],pose=new T.Object3D(),tint=new T.Color()
  let lastX,lastZ,lastBand
  function batch(geometry,material,limit,cast=true){
    const mesh=new T.InstancedMesh(geometry,material,limit)
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    mesh.frustumCulled=false
    mesh.castShadow=cast
    mesh.receiveShadow=true
    mesh.count=0
    batches.push(mesh)
    root.add(mesh)
    return mesh
  }
  const trees=[363,474,548].map(height=>({
    height,parts:pine(a,height).map(([geo,mat])=>batch(geo,mat,800))
  }))
  const boulder=batch(crag(),a.surfaces.slate,1550)
  let outcrop
  loadSet('rocks',shapes=>{
    outcrop=batch(shapes[1],a.surfaces.rocks,196)
    lastX=undefined
  })
  const grass=[]
  loadSet('grass',shapes=>{
    for(const i of [4,6,7])grass.push(batch(shapes[i],a.surfaces.grass,2200,false))
    lastX=undefined
  })
  function stamp(mesh,x,z,w,h,d,yaw,color,drop=0,tilt=0){
    const y=countryHeight(x,z)
    pose.position.set(x-lastX,y-drop,z-lastZ+y*vertical/depth)
    pose.scale.set(w,h,d)
    pose.rotation.set(tilt,yaw,0)
    pose.updateMatrix()
    mesh.setMatrixAt(mesh.count,pose.matrix)
    mesh.setColorAt(mesh.count++,tint.set(color))
  }
  function patch(i,j){
    const g=woodland(i,j)
    const rand=noise(g?.seed??(Math.imul(i,2561)^Math.imul(j,4177)))
    if(g){
      const count=g.rock?0:1+Math.floor(g.density*3.7)
      for(let n=0;n<count;n++){
        const angle=rand()*1.5+n*2.4,r=n===0?0:g.r*.55
        const tree=trees[Math.floor(rand()*trees.length)]
        const size=(n===0?1.1:.61)*(.8+rand()*.55),yaw=rand()*6.28
        const color=rand()<.5?0xcad9ca:0xffedcc
        for(const mesh of tree.parts)stamp(mesh,g.x+Math.sin(angle)*r,g.z+Math.cos(angle)*r,
          size,size,size,yaw,color,3)
      }
      const stones=g.rock?7:2
      for(let n=0;n<stones;n++){
        const angle=rand()*6.28,r=n===0?0:g.r*rand()*.56
        const size=g.rock?g.r*(n===0?.65:.16+rand()*.23):10+rand()*14
        const large=g.rock&&n===0&&outcrop
        const height=size*(.62+rand()*.75),dark=rand()<.4
        const shade=large?(dark?0xc7c4ab:0xe8e1c7):(dark?0x6f705f:0x898577)
        stamp(large||boulder,g.x+Math.sin(angle)*r,g.z+Math.cos(angle)*r,size,large?height*1.35:height,
          size*.79,angle,shade,size*.27,.2+rand()*.44)
      }
    }
    if(!grass.length)return
    for(let n=0;n<10;n++){
      const angle=rand()*6.28,r=rand()*(g?.r??cellSize*.4)
      const x=(g?.x??(i+.5)*cellSize)+Math.sin(angle)*r
      const z=(g?.z??(j+.5)*cellSize)+Math.cos(angle)*r
      if(x>survey.west&&x<survey.east&&z*depth>survey.north&&z*depth<survey.south)continue
      for(let k=0;k<4;k++){
        const size=24+rand()*(g?86:48)
        stamp(grass[(n+k)%3],x+rand()*60,z+rand()*54,size,size,size,rand()*6.28,
          k===1?0xdfbd72:0x87a374,4)
      }
    }
  }
  // A fixed pool covers the widest lens plus a full row of trees outside
  // the frame. World coordinates, not visit order, determine every patch.
  return (x,y,scale)=>{
    const u=Math.round(x/cellSize),v=Math.round(y/depth/cellSize)
    const band=scale>=1?3:scale>=.6?4:scale>=.4?5:6
    if(lastX===u*cellSize&&lastZ===v*cellSize&&band===lastBand)return
    lastBand=band
    lastX=u*cellSize
    lastZ=v*cellSize
    root.position.set(lastX,0,lastZ)
    updateFloor(lastX,lastZ)
    for(const mesh of batches)mesh.count=0
    for(let i=u-band;i<u+band;i++)for(let j=v-band;j<v+band+2;j++)patch(i,j)
    for(const mesh of batches){
      mesh.visible=mesh.count>0
      mesh.instanceMatrix.needsUpdate=true
      if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true
    }
  }
}
