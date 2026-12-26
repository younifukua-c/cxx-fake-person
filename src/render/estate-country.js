import * as T from '/three/three.module.js'
import {countryHeight,cellSize,woodland,depth} from '../core/country-space.js'
import {countryPlants} from '../core/plant-country.js'
import {rollingGrass} from './plant-stands.js'
import {treeGrowth} from '../core/timber.js'
import {noise,group} from './garden-craft.js'
import {vertical} from './actor-contacts.js'
import {W,H} from './lens.js'
import {minEstateScale} from './manor-camera.js'
import {forestSpecimens} from './forest-specimens.js'
import {loadSet} from './estate-surfaces.js'
import {meadowPoint,meadow} from './estate-soil.js'

// Keep overlapping terrain tiles intact. A long walk reuses the displaced
// edge of the pool. Opposite sides of a seam sample the same gradient.
const tileCells=4,tileSize=tileCells*cellSize,grid=16
function terrainTile(root,material){
  const geo=new T.PlaneGeometry(tileSize,tileSize,grid,grid).rotateX(-Math.PI/2)
  const {position,uv,normal}=geo.attributes
  const colors=new T.BufferAttribute(new Float32Array(position.count*3),3)
  geo.setAttribute('color',colors)
  const land=new T.Mesh(geo,material)
  land.name='Wild ground'
  land.receiveShadow=true
  root.add(land)
  return {land,place(i,j){
    const x0=i*tileSize,z0=j*tileSize
    land.position.set(x0,0,z0)
    for(let k=0;k<position.count;k++){
      const dx=(k%(grid+1))*tileSize/grid,dz=Math.floor(k/(grid+1))*tileSize/grid
      const x=x0+dx,z=z0+dz,h=countryHeight(x,z)
      const hx=(countryHeight(x+8,z)-h)/8,hz=(countryHeight(x,z+8)-h)/8
      const rise=1+hz*vertical/depth,m=Math.hypot(hx,rise,hz)
      position.setXYZ(k,dx,h,dz+h*vertical/depth)
      normal.setXYZ(k,-hx/m,rise/m,-hz/m)
      meadowPoint(x,z,uv,k,colors)
    }
    position.needsUpdate=uv.needsUpdate=normal.needsUpdate=colors.needsUpdate=true
    geo.computeBoundingSphere()
  }}
}

function forestFloor(root,a){
  const ground=meadow(a.surfaces.litter),visible=new Map(),idle=[]
  return (u,v,w,h)=>{
    const left=Math.floor((u-w)/tileCells),right=Math.ceil((u+w)/tileCells)
    const top=Math.floor((v-h)/tileCells),bottom=Math.ceil((v+h)/tileCells)
    for(const [key,tile] of visible){
      if(tile.i>=left&&tile.i<right&&tile.j>=top&&tile.j<bottom)continue
      visible.delete(key)
      tile.land.visible=false
      idle.push(tile)
    }
    for(let i=left;i<right;i++)for(let j=top;j<bottom;j++){
      const key=i+','+j
      if(visible.has(key))continue
      const tile=idle.pop()??terrainTile(root,ground)
      tile.i=i
      tile.j=j
      tile.place(i,j)
      tile.land.visible=true
      visible.set(key,tile)
    }
  }
}

// Allow for camera motion, two cells of crown spread and six rows of
// trees that can lean into the frame from below the viewport.
const range=(half,scale)=>Math.ceil(half/scale/cellSize+.5)
const maxCells=(2*range(W/2,minEstateScale)+4)*(2*range(H/2/depth,minEstateScale)+7)
function batch(root,geometry,material,count,cast=true){
  const mesh=new T.InstancedMesh(geometry,material,count)
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  mesh.frustumCulled=false
  mesh.castShadow=cast
  mesh.receiveShadow=true
  mesh.count=0
  root.add(mesh)
  return mesh
}

function publish(mesh){
  mesh.visible=mesh.count>0
  if(!mesh.visible)return
  // Upload only the visible prefix. Moving one viewport never transfers a
  // world-sized buffer, or the unused slots reserved for the wide lens.
  for(const attr of [mesh.instanceMatrix,mesh.instanceColor]){
    attr.clearUpdateRanges()
    attr.addUpdateRange(0,mesh.count*attr.itemSize)
    attr.needsUpdate=true
  }
}

export function countryView(a,yard){
  const root=group(yard),plants=group(root)
  root.name='Outer woods'
  const updateFloor=forestFloor(root,a),pose=new T.Object3D(),tint=new T.Color()
  const species={},trees=[],cover=[],nearby=[]
  let lastU,lastV,lastW,lastH,lastCuts,lastRevision,lastDay
  for(const [kind,{height,radius,parts}] of Object.entries(forestSpecimens(a))){
    const meshes=parts.map(([geo,mat])=>batch(plants,geo,mat,maxCells))
    for(const mesh of meshes)mesh.name='Woodland '+kind
    species[kind]={height,radius,meshes}
    trees.push(...meshes)
  }
  function undergrowth(geometry,material,limit,shadow=false){
    const mesh=batch(plants,geometry,material,limit,shadow)
    cover.push(mesh)
    lastU=undefined
    return mesh
  }
  const grass=[],stones=[],roots=rollingGrass(yard)
  let shrub
  loadSet('rocks',shapes=>{
    for(const i of [1,2])stones.push(undergrowth(shapes[i],a.surfaces.rocks,maxCells,true))
  })
  loadSet('grass',shapes=>{
    for(const i of [4,6,7])grass[i]=undergrowth(shapes[i],a.surfaces.grass,maxCells*4)
  })
  loadSet('shrub',shapes=>{
    shrub=undergrowth(shapes[0],a.surfaces.shrub,maxCells)
  })
  function stamp(mesh,x,z,w,h,d,yaw,color,drop=0){
    const y=countryHeight(x,z)
    pose.position.set(x-plants.position.x,y-drop,z-plants.position.z+y*vertical/depth)
    pose.scale.set(w,h,d)
    pose.rotation.y=yaw
    pose.updateMatrix()
    mesh.setMatrixAt(mesh.count,pose.matrix)
    mesh.setColorAt(mesh.count++,tint.set(color))
  }
  function patch(i,j,near){
    const g=woodland(i,j)
    if(g?.tree&&Math.abs(g.x-plants.position.x)<=lastW*cellSize+g.tree.height*.61&&
       g.z<=plants.position.z+lastH*cellSize+g.tree.height*1.13/depth){
      const rand=noise(g.seed+131)
      const yaw=rand()*2*Math.PI,color=[0xc9dac4,0xffe2b7,0xfcfbef,0xd7e6da][Math.floor(rand()*4)]
      nearby.push({tree:g.tree,yaw,color})
    }
    if(!near)return
    if(g?.rock&&stones.length){
      const s=g.r
      stamp(stones[g.seed&1],g.x,g.z,s,s*1.26,s*.87,g.seed%628*.01,0xe1dcc8,s*.23)
    }
    countryPlants(i,j,grass.length?place:null,bush,g)
  }
  function place(site,shape,size,yaw,color){
    const mesh=grass[shape]
    stamp(mesh,site.x,site.y/depth,size,size,size,yaw,color,3)
    roots.add(site.id,mesh,mesh.count-1)
  }
  function bush(x,z,size,yaw){
    if(shrub)stamp(shrub,x,z,size,size*.88,size,yaw,0xc2cf91,6)
  }
  return (x,y,scale,life,day=1)=>{
    const u=Math.round(x/cellSize),v=Math.round(y/depth/cellSize)
    const zoom=Math.max(minEstateScale,scale)
    const w=range(W/2,zoom),h=range(H/2/depth,zoom)
    const moved=u!==lastU||v!==lastV||w!==lastW||h!==lastH
    const cuts=life?.timber?.cuts,revision=life?.timber?.revision
    if(!moved&&cuts===lastCuts&&revision===lastRevision&&day===lastDay)return
    if(moved){
      lastU=u
      lastV=v
      lastW=w
      lastH=h
      plants.position.set(u*cellSize,0,v*cellSize)
      updateFloor(u,v,w+1,h+1)
      nearby.length=0
      roots.clear()
      for(const mesh of cover)mesh.count=0
      for(let i=u-w-2;i<u+w+2;i++)for(let j=v-h-1;j<v+h+6;j++){
        patch(i,j,i>=u-w-1&&i<u+w+1&&j<v+h+1)
      }
      for(const mesh of cover)publish(mesh)
    }
    lastCuts=cuts
    lastRevision=revision
    lastDay=day
    for(const mesh of trees)mesh.count=0
    for(const {tree,yaw,color} of nearby){
      const growth=treeGrowth(life,day,tree)
      const shape=growth?species[tree.kind]:species.stump
      const size=growth?growth*tree.height/shape.height:tree.radius/shape.radius
      for(const mesh of shape.meshes)stamp(mesh,tree.x,tree.y/depth,size,size,size,yaw,color)
    }
    for(const mesh of trees)publish(mesh)
  }
}
