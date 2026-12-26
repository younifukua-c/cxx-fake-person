import * as T from '/three/three.module.js'
import {GLTFLoader} from '/three/loaders/GLTFLoader.js'
import {group} from './estate-craft.js'
import {noise} from './garden-craft.js'
import {dairyCow,dairyPen} from './dairy-cow.js'

function finish(root){
  root.traverse(node=>{
    if(!node.isMesh)return
    node.castShadow=node.receiveShadow=true
    if(node.material.map)node.material.map.anisotropy=8
  })
}

function feedingGround(a,pen){
  const {beam,rod,piece,shade}=a
  const rng=noise(761)
  const dirt=new T.PlaneGeometry(430,284,45,33).rotateX(-Math.PI/2)
  const {position,uv}=dirt.attributes
  for(let i=0;i<position.count;i++){
    const x=position.getX(i),z=position.getZ(i)
    position.setY(i,2.4+.4*Math.sin(x*.2)+.65*rng()-Math.max(0,Math.abs(x)-203,Math.abs(z)-130)*.56)
    uv.setXY(i,x/175,z/175)
  }
  dirt.computeVertexNormals()
  piece(pen,dirt,'earth',0xd6bd86,0,0,0,1,1,1)
  const bed=group(pen,dairyPen.hayX,3,dairyPen.hayZ)
  shade(bed,0,0,158,112,.9)
  const straw=new T.ConeGeometry(.5,1,3)
  for(let i=0;i<1160;i++){
    const near=i<720,angle=rng()*6.28,r=Math.sqrt(rng())
    const x=near?Math.cos(angle)*r*60:rng()*398-199-bed.position.x
    const z=near?Math.sin(angle)*r*42:rng()*252-126-bed.position.z
    const rise=near?(1-r*r)*24*rng():0
    piece(bed,straw,'straw',[0xdbb269,0xb3a356,0x9c7036,0xe1d293][i%4],
      x,1+rise,z,1.2,9+rng()*20,.75,1.15+rng()*.34,rng()*6.28)
  }
  const tub=group(pen,160,3,-24)
  tub.rotation.y=1.34
  shade(tub,0,0,165,106,1)
  for(const k of [-1,1]){
    for(let i=0;i<3;i++){
      beam(tub,'wood',0xc0a575,k*48,11+i*11,0,5,10.8,48)
      beam(tub,'wood',0xbc966b,0,11+i*11,k*24,101,10.8,5)
    }
    for(const x of [-42,42]){
      beam(tub,'iron',0x433c36,x,20,k*27,5,37,2)
      for(const h of [6,33])rod(tub,'iron',0x9a7f54,[x,h,k*28],[x,h,k*29],2)
    }
  }
  beam(tub,'slate',0x435954,0,31,0,91,2,44)
}

export function livestock(a,pen){
  feedingGround(a,pen)
  const loader=new GLTFLoader()
  const {x,z,yaw,units,length}=dairyPen
  const cow=group(pen,x,3,z)
  cow.name='Cow'
  cow.rotation.y=yaw
  a.shade(cow,0,3,151,269,1)
  for(const side of [-1,1]){
    a.shade(cow,side*.21*units,(.733+side*.072)*units*length,34,49,1.1)
    a.shade(cow,side*.19*units,(-.585-side*.092)*units*length,34,49,1.1)
  }
  const turns=[]
  let feed
  loader.load('/art/estate/dairy.glb',({scene,animations})=>{
    feed=dairyCow(scene,animations)
    scene.scale.set(units,units,units*length)
    finish(scene)
    cow.add(scene)
  })
  function flock(model,spots){
    loader.load('/art/estate/'+model+'.glb',({scene})=>{
      finish(scene)
      const bounds=new T.Box3().setFromObject(scene)
      const size=bounds.getSize(new T.Vector3()),center=bounds.getCenter(new T.Vector3())
      for(const [x,z,h,yaw] of spots){
        const root=group(pen,x,3,z)
        const bird=scene.clone()
        root.name=model+'_'+x
        const scale=h/size.y
        bird.scale.setScalar(scale)
        bird.position.set(-center.x,-bounds.min.y,-center.z).multiplyScalar(scale)
        root.rotation.y=yaw
        a.shade(root,0,0,h*1.1,h*1.75,.8)
        root.add(bird)
        turns.push({root,yaw,x})
      }
      a.flush()
    })
  }
  flock('farm-hen',[[-177,8,45,-2.31],[-159,-41,40,.48],[88,98,41,-1.64]])
  flock('mallard-duck',[[156,81,35,-1.13],[29,89,34,.6]])
  return t=>{
    feed?.(t)
    for(const {root,yaw,x} of turns)root.rotation.y=yaw+.19*Math.sin(t*.82+x)
  }
}
