import * as T from '/three/three.module.js'
import {GLTFLoader} from '/three/loaders/GLTFLoader.js'
import {loadLivestock} from './estate-stock.js'
import {group} from './estate-craft.js'
import {noise} from './garden-craft.js'
import {dairyCow,dairyPen} from './dairy-cow.js'
import {cattlePose,flock} from '../core/livestock.js'
import {feedingPlaces} from './feed-portions.js'
import {poultry,poultryGeometry} from './poultry.js'
import {drinkingTub,tubLevel} from '../core/pen-water.js'
import {alive} from '../core/animal-needs.js'
import {waterPose} from '../core/pen-sips.js'
import {troughSupply} from './pen-water.js'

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
  const straw=new T.ConeGeometry(.5,1,3)
  // Loose bedding stays to the rear. Leave the feeding ground bare so
  // individual kernels remain visible and the empty trough reads clearly.
  for(let i=0;i<340;i++){
    const x=rng()*398-199,z=rng()*137-126
    piece(pen,straw,'straw',[0xdbb269,0xb3a356,0x9c7036,0xe1d293][i%4],
      x,3.45,z,1.2,9+rng()*20,.75,1.45+rng()*.19,rng()*6.28)
  }
  const tub=group(pen,drinkingTub.x,3,drinkingTub.z)
  tub.rotation.y=drinkingTub.turn
  shade(tub,0,0,165,106,1)
  const end=drinkingTub.depth/2
  for(const k of [-1,1]){
    for(let i=0;i<3;i++){
      beam(tub,'wood',0xc0a575,k*48,11+i*11,0,5,10.8,drinkingTub.depth)
      beam(tub,'wood',0xbc966b,0,11+i*11,k*(end+2.5),101,10.8,5)
    }
    for(const x of [-42,42]){
      beam(tub,'iron',0x433c36,x,20,k*(end+6),5,37,2)
      for(const h of [6,33])rod(tub,'iron',0x9a7f54,[x,h,k*(end+7)],[x,h,k*(end+8)],2)
    }
  }
  return troughSupply(a,pen,tub)
}

export function livestock(a,pen){
  const water=feedingGround(a,pen)
  const meal=feedingPlaces(a,pen)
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
  loadLivestock(loader,'dairy',({scene,animations})=>{
    feed=dairyCow(scene,animations)
    scene.scale.set(units,units,units*length)
    finish(scene)
    cow.add(scene)
  })
  function birds(model,duck){
    loadLivestock(loader,model,({scene})=>{
      finish(scene)
      scene.updateMatrixWorld(true)
      const mesh=scene.getObjectByProperty('isMesh',true)
      const geometry=poultryGeometry(mesh)
      for(const b of flock){
        if(!!b.duck!==duck)continue
        const root=group(pen,b.x,3,b.z)
        root.name=model+'_'+b.x
        a.shade(root,0,0,b.h*1.1,b.h*1.75,.8)
        const animate=poultry(root,b,geometry,mesh.material)
        animate(0,null)
        turns.push({animate,root,b})
      }
      a.flush()
    })
  }
  birds('farm-hen',false)
  birds('mallard-duck',true)
  return (t,life,action,phase)=>{
    water(t,life,action,phase)
    const {hayTime,grainTime}=meal(life??{})
    cow.visible=alive(life,'cow')
    if(cow.visible){
      const sip=waterPose(life)
      cow.position.set(sip?.x??x,3,sip?.z??z)
      cow.rotation.y=sip?.yaw??yaw
      feed?.(t,sip?.bend??cattlePose(hayTime),sip?.walk,sip&&tubLevel(life.penWater.tub))
    }
    for(const {animate,root,b} of turns){
      root.visible=alive(life,b.id)
      if(root.visible)animate(t,grainTime,waterPose(life,b))
    }
  }
}
