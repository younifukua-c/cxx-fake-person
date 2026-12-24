import {huntingProp} from './hunting-prop.js'
import {wardrobe} from './miniature-fabric.js'
import {dress,miniatureLeg,sleeves} from './miniature-costume.js'
import {headSculpt,faceData} from './miniature-head.js'
import {joint as group,batchParts} from './sculpt.js'
import * as T from '/three/three.module.js'
import {actorRig} from './actor-rig.js'
import {modelIds,skeleton} from '../core/actor-spec.js'
import {checkRig} from './rig-binding.js'
import {miniatureGrip} from './miniature-grip.js'
import {miniaturePhone} from './miniature-phone.js'
import {portraitPass} from './identity-photo.js'
import {kitchenTools,placeSoup} from './miniature-kitchen.js'
import {projectBowl} from './actor-contacts.js'
import {kitchenTextiles} from './kitchen-textiles.js'
import {cupPose,drinkingHand,turnCrank} from './cup-motion.js'
import {depth} from '../core/gait.js'

const cuts={zhou:[226,605,1026],dad:[222,603,1021],mom:[226,605,1021],gu:[228,614,1021]}
const {sin}=Math
const amber=new URLSearchParams(location.search).get('figures')!=='olive'

// The first draw can precede the first gait tick. The soles already have
// floor positions then, but no thigh-local coordinates. Project those two
// points for the renderer only, without advancing a step or moving a foot.
function posedFigure(person){
  const g=person.gait
  if(!g||g.legs.every(leg=>Number.isFinite(leg.forward)&&Number.isFinite(leg.side)))return person
  const lateral=sin(g.yaw),forward=Math.cos(g.yaw)
  const legs=g.legs.map(leg=>{
    const dx=(leg.x-g.x)/g.scale,dz=(leg.y-g.y)/(g.scale*depth)
    return {...leg,side:lateral*dx-forward*dz,forward:forward*dx+lateral*dz}
  })
  return {...person,gait:{...g,legs}}
}

function model(scene,id,maps,w,makeHead=headSculpt){
  const rig=actorRig(scene,id)
  const {root,pelvis,spine,head,limbs,rifle,handset}=rig
  rig.expression=makeHead(head,id,maps)
  rig.drape=dress(spine,pelvis,id,w)
  const shoes=limbs.map(limb=>miniatureLeg(limb,w))
  const hands=limbs.map(limb=>{
    const parts=sleeves(limb,id,w)
    limb.thumb=parts.thumb
    return parts
  })
  batchParts(root)
  function prop(holder,size,position,color){
    const o=new T.Mesh(new T.BoxGeometry(...size),new T.MeshStandardMaterial({color}))
    holder.add(o);o.position.set(...position)
    return o
  }
  huntingProp(rifle)
  const kitchen=kitchenTools(rig,hands)
  const holdCup=drinkingHand(rig,limbs[0].thumb)
  const protective=kitchenTextiles(rig,hands)
  handset.position.set(0,-47,8)
  prop(handset,[55,110,7.8],[0,0,0],0x0c1113)
  const fit=miniatureGrip(rig,hands)
  const phone=miniaturePhone(rig,hands)
  checkRig(rig,{phone:true})
  const update=(person,dt,cups)=>{
    kitchen.prepare()
    phone.prepare(person.effect)
    const figure=posedFigure(person)
    rig.cupPose=cupPose(person,cups)
    rig.update(figure,dt)
    if(figure!==person&&figure.palms)person.palms=figure.palms
    if(person.gait){
      pelvis.updateMatrix()
      shoes.forEach((plant,i)=>plant(person.gait.legs[i].lift))
    }
    fit()
    phone.finish()
    kitchen.fit()
    holdCup(rig.cupPose,dt,person)
    turnCrank(rig,person)
    protective(person)
    projectBowl(person,rig)
    if(!rifle.visible&&(person.holding||person.transfer))return {p:person,rig}
  }
  return {update,rig}
}

// Render the four articulated actors into separate cells of one transparent
// orthographic pass. The floor compositor can then place furniture between them.
export async function cast(){
  const board=document.createElement('canvas')
  const gl=board.getContext('webgl2',{alpha:true,antialias:true})
  const ids=['zhou','dad','mom','gu']
  if(!gl)return fallback(modelIds)
  const [maps,clothing,makeHead]=await Promise.all([
    faceData(),wardrobe(modelIds,amber),import('./miniature-portrait.js').then(m=>m.dailyPortraits())
  ])
  const renderer=new T.WebGLRenderer({canvas:board,context:gl,alpha:true,antialias:true})
  const scene=new T.Scene()
  const camera=new T.OrthographicCamera(-2550,2550,1370,-300,1,10000)
  camera.position.set(0,2320,4500);camera.lookAt(0,0,0)
  // Only the actor pass is lit. The room and its original lamps are untouched.
  scene.add(new T.HemisphereLight(0xfff7f4,0xcc9780,.96))
  const main=new T.DirectionalLight(0xffead5,2.49)
  main.position.set(1850,3110,2210)
  renderer.shadowMap.enabled=true
  renderer.shadowMap.type=T.PCFShadowMap
  main.castShadow=true
  Object.assign(main.shadow.camera,{left:-2330,right:2330,bottom:-1660,top:2310,near:20,far:7800})
  main.shadow.camera.updateProjectionMatrix()
  main.shadow.mapSize.set(2048,1536)
  main.shadow.bias=-.00032
  main.shadow.normalBias=2.9
  main.shadow.radius=1.7
  const rim=new T.DirectionalLight(0xc4d9ff,2.35)
  rim.position.set(-1150,1300,-1970)
  const bounce=new T.DirectionalLight(0xffce9d,.82)
  bounce.position.set(-2000,450,970)
  scene.add(main,rim,bounce)
  let cell=0,tall=0
  const cells=ids.map((_,i)=>group(scene,(i-1.5)*1275))
  const variants=cells.map(()=>new Map())
  function variant(p){
    const slot=ids.indexOf(p.id)
    const key=p.profile.appearance.model
    const cache=variants[slot]
    if(!cache.has(key)){
      const node=group(cells[slot])
      cache.set(key,{node,...model(node,key,maps,clothing[key],makeHead)})
    }
    for(const [name,item] of cache)item.node.visible=name===key
    return cache.get(key)
  }
  const photo=portraitPass(renderer)
  let last=-1
  return {
    portrait(p){
      // Use the same dressed miniature, including the selected colourway.
      const {node,rig:{root,pelvis,spine,head}}=variant(p)
      const bones=[root,pelvis,spine,head],rotations=bones.map(o=>o.quaternion.clone())
      const position=pelvis.position.clone()
      try{
        for(const bone of bones)bone.rotation.set(0,0,0)
        pelvis.position.set(0,654,0)
        head.rotation.x=.03
        return photo(node,1104,377,-.18)
      }finally{
        pelvis.position.copy(position)
        bones.forEach((bone,i)=>bone.quaternion.copy(rotations[i]))
        node.updateWorldMatrix(true,true)
      }
    },
    frame(people,magnification=1,cups){
      // Increase actor resolution only at close zoom. Keep the same world
      // extent and never change a foot position as resolution changes.
      const scale=magnification>2.35?1.65:1
      const width=Math.round(608*scale)
      if(cell!==width){
        cell=width;tall=Math.round(cell*1670/1275)
        renderer.setSize(cell*ids.length,tall,false)
      }
      const t=people[0].elapsed
      const dt=last<0||t<last?.12:Math.min(t-last,.12)
      last=t
      const carriers=[]
      for(const p of people){
        const meal=variant(p).update(p,dt,cups)
        if(meal)carriers.push(meal)
      }
      placeSoup(carriers)
      renderer.render(scene,camera)
    },
    paint(c,p,h){
      const s=h/skeleton.units
      c.drawImage(board,ids.indexOf(p.id)*cell+cell/170,0,cell*168/170,tall,p.x-630*s,p.y-1370*s,1260*s,1670*s)
    }
  }
}

async function fallback(ids){
  const sheets={}
  await Promise.all(ids.map(async id=>{
    const image=new Image()
    image.src='/art/'+id+'-turn.webp';await image.decode()
    const c=document.createElement('canvas');c.width=c.height=1254
    const ctx=c.getContext('2d')
    ctx.drawImage(image,0,0,1254,1254)
    const d=ctx.getImageData(0,0,1254,1254)
    for(let i=0;i<d.data.length;i+=4)if(Math.min(d.data[i],d.data[i+2])-d.data[i+1]>54)d.data[i+3]=0
    ctx.putImageData(d,0,0)
    sheets[id]=c
  }))
  return {
    frame(){},
    paint(c,p,h){
      const vertical=sin(p.heading),side=Math.abs(vertical)<.64
      const cx=cuts[p.profile.appearance.model][side?1:vertical>0?0:2]
      c.save();c.translate(p.x,p.y);c.scale(side?-p.dir:1,1)
      c.drawImage(sheets[p.profile.appearance.model],cx-206,0,412,1240,-h/6,-h+2*sin(p.elapsed*2),h/3,h)
      c.restore()
    }
  }
}
