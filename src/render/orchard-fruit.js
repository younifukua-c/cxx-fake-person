import * as T from '/three/three.module.js'
import {fruitStage,fruitRadius} from '../core/orchard.js'
import {treeGrowth} from '../core/timber.js'
import {v} from './garden-craft.js'
import {appleForm,peelMaterial} from './estate-fruit.js'

// Skin colours in green, ripe and bruised order. Apple geometry, peel and
// stem recess are shared with the fruit bowl on the dining table.
const skin={
  fuji:[0x91af52,0xbe3414,0x923b23],
  golden:[0x82a14a,0xedd151,0xad782a],
  bartlett:[0x81a44b,0xe8c667,0xa67532],
  peach:[0x9da553,0xffa665,0xbd4a32],
  plum:[0x74974e,0x744896,0x4f2c49],
  cherry:[0xc4a956,0xc31e2a,0x670f20]
}

function fruitForm(kind){
  const geo=new T.SphereGeometry(1,28,20)
  const {position:p,uv}=geo.attributes
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),z=p.getZ(i),y=p.getY(i)
    const shoulder=Math.exp(-((y-.53)**2)/.14)
    const groove=Math.exp(-x*x*43)*Math.max(0,z)
    const dimple=Math.max(0,y)**10
    // Sample a continuous patch of the photographed skin. Fit the entire
    // sphere within one UV island so atlas gaps cannot cross a stone fruit.
    if(kind==='pear')uv.setXY(i,.5+.445*x+.038*z,.5+.46*y)
    else uv.setXY(i,.775+.13*x+.021*z,.719+.125*y)
    if(kind==='pear'){
      const r=.93-.34*y-.18*shoulder
      p.setXYZ(i,x*r+.12*y*y,y*1.39-.1*dimple,z*r)
    }else if(kind==='cherry'){
      p.setXYZ(i,x*(.98+.13*y),.94*y-.29*dimple,z*(.91+.14*y-.07*groove))
    }else if(kind==='peach'){
      const r=1+.12*y-.07*groove
      p.setXYZ(i,x*r+.031*y,y*.93-.24*dimple-.067*Math.max(0,-y)**8,z*r)
    }else{
      const r=.89-.09*groove+.08*y
      p.setXYZ(i,x*r,1.27*y-.11*dimple,z*r)
    }
  }
  geo.computeVertexNormals()
  return geo
}

const shapes={}
function shapeFor(species){
  return shapes[species]??=species==='apple'?appleForm():fruitForm(species)
}
function skinFor(species){
  const surface=peelMaterial(0xffffff,species)
  surface.roughness={cherry:.26,peach:.79,plum:.61,pear:.55}[species]??.39
  return surface
}
function appearance(f,stage){
  const index=stage==='green'?0:stage==='ripe'?1:2
  const size=fruitRadius(f.size,stage)
  const tint=new T.Color(skin[f.treeId][index]).multiplyScalar(.97+.12*Math.sin(f.turn))
  return {tint,scale:v(size,size*(f.species==='apple'?1.075:1),size)}
}
const heights={apple:.38,pear:1.12,plum:1.05,peach:.59,cherry:.56}
const stem=new T.CylinderGeometry(.17,.245,1,8,4)
const stalkMaterial=new T.MeshStandardMaterial({color:0x725231,roughness:.83})
for(let p=stem.attributes.position,i=0;i<p.count;i++){
  const y=p.getY(i)+.5
  p.setX(i,p.getX(i)+.27*Math.sin(Math.PI*y))
}
stem.computeVertexNormals()

export function fruitInHand(f,stage){
  const {tint,scale}=appearance(f,stage)
  const mesh=new T.Mesh(shapeFor(f.species),skinFor(f.species))
  mesh.castShadow=mesh.receiveShadow=true
  mesh.material.color.copy(tint)
  mesh.scale.copy(scale)
  const stalk=new T.Mesh(stem,stalkMaterial)
  const length=f.species==='cherry'?2.1:.76
  const radius=(f.species==='cherry'?.56:1)/scale.x
  stalk.scale.set(radius,length,radius)
  stalk.position.y=heights[f.species]+length*.5
  mesh.add(stalk)
  return mesh
}

function instances(root,name,shape,mat,n){
  const mesh=new T.InstancedMesh(shape,mat,n)
  mesh.name=name
  mesh.castShadow=mesh.receiveShadow=true
  root.add(mesh)
  return mesh
}

// Harvest changes just the two small instance lists. Ground decoration,
// roots, twigs and leaves remain in the estate's static batches.
export function fruitCrop(a,apple){
  shapes.apple=apple
  const up=v(0,1,0),matrix=new T.Matrix4(),rotation=new T.Quaternion()
  return (root,stump,tree)=>{
    const {species,id,fruit}=tree
    const shape=shapeFor(species)
    const surface=skinFor(species)
    surface.userData.windKind='pome'
    const crop=instances(root,id+' crop',shape,surface,fruit.length)
    const stalk=stalkMaterial.clone()
    stalk.userData.windKind='pome'
    const stems=instances(root,id+' stems',stem,stalk,fruit.length)
    return (life,day,hiddenFruitId)=>{
      const growth=treeGrowth(life,day,tree)
      root.visible=growth>0
      stump.visible=!root.visible
      root.scale.setScalar(growth||1)
      let n=0
      for(const f of fruit){
        const stage=fruitStage(life,day,f)
        if(f.id===hiddenFruitId||stage==='picked'||stage==='gone')continue
        const {tint,scale}=appearance(f,stage)
        const point=v(f.dx,f.height,f.dz)
        rotation.setFromAxisAngle(up,f.turn)
        crop.setMatrixAt(n,matrix.compose(point,rotation,scale))
        crop.setColorAt(n,tint)
        const base=point.clone()
        base.y+=scale.y*heights[species]
        const axis=v(...f.anchor).sub(base)
        const length=axis.length(),width=species==='cherry'?.56:1
        const center=base.addScaledVector(axis,.5)
        rotation.setFromUnitVectors(up,axis.normalize())
        stems.setMatrixAt(n,matrix.compose(center,rotation,v(width,length,width)))
        stems.setColorAt(n,new T.Color(stage==='green'?0xc1ef65:0xffecb8))
        n++
      }
      for(const mesh of [crop,stems]){
        mesh.visible=n>0
        mesh.count=n
        mesh.instanceMatrix.needsUpdate=true
        if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true
        mesh.boundingSphere=mesh.boundingBox=null
      }
    }
  }
}
