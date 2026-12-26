import * as T from '/three/three.module.js'
import {buildInterior} from './interior-models.js'
import {soupBowl,pantryTin} from './tableware.js'
import {waterModels} from './water-models.js'
import {depth,height} from '../core/gait.js'
import {feet} from '../core/room.js'
import {vertical} from './actor-contacts.js'
import {furniture} from '../core/furniture.js'
import {clipStructure} from './lodge-occlusion.js'
import {vapor} from './kitchen-heat.js'

const project=v=>[v.x,v.z*depth-v.y*vertical]
const sample=3

// Scan only on a new projection. The shadow catcher is translucent, so
// shadows never punch holes in a passing figure. Spaces between rails do
// not hide the character. All spans are local to this item's floor anchor.
function silhouette(ctx,left,top){
  const {width,height}=ctx.canvas
  const a=ctx.getImageData(0,0,width,height).data
  const path=new Path2D()
  path.rect(-4000,-4000,8000,8000)
  for(let row=1;row<height;row+=sample){
    let start=-1
    for(let x=0;x<=width;x++){
      if(x<width&&a[(row*width+x)*4+3]>177){
        if(start<0)start=x
      }else if(start>=0){
        path.rect(left+start/sample,top+(row-1)/sample,(x-start)/sample,1)
        start=-1
      }
    }
  }
  return path
}

// Warm windows and a cool skylight reflected by polished wood, enamel,
// brass and glazed stoneware. The probe contains no room silhouettes.
function reflections(){
  const panel=document.createElement('canvas')
  panel.width=256;panel.height=128
  const ctx=panel.getContext('2d')
  ctx.fillStyle='#291b14';ctx.fillRect(0,0,256,128)
  ctx.fillStyle='#654739';ctx.fillRect(0,0,256,46)
  ctx.fillStyle='#b8cfea';ctx.fillRect(12,18,67,22)
  ctx.fillStyle='#fff2d5'
  for(const x of [90,134,185,200,237])ctx.fillRect(x,34,10,37)
  ctx.fillStyle='#ffa55a';ctx.fillRect(159,47,23,23)
  const map=new T.CanvasTexture(panel)
  map.mapping=T.EquirectangularReflectionMapping;map.colorSpace=T.SRGBColorSpace
  return map
}

function studio(gl){
  const renderer=new T.WebGLRenderer({canvas:gl.canvas,context:gl,alpha:true,antialias:true})
  renderer.shadowMap.enabled=true
  renderer.shadowMap.type=T.PCFShadowMap
  const scene=new T.Scene(),camera=new T.OrthographicCamera()
  scene.environment=reflections()
  scene.environmentIntensity=.72
  camera.position.set(0,depth*1200,vertical*1200);camera.lookAt(0,0,0)
  const key=new T.DirectionalLight(0xffd7aa,2.32)
  key.position.set(-220,530,185)
  key.castShadow=true
  key.shadow.mapSize.set(1024,1024)
  key.shadow.bias=-.00036;key.shadow.normalBias=.48;key.shadow.radius=2.8
  Object.assign(key.shadow.camera,{near:40,far:1000,left:-230,right:230,top:230,bottom:-230})
  key.shadow.camera.updateProjectionMatrix()
  const rim=new T.DirectionalLight(0xc5d5ff,1.68)
  rim.position.set(4,3,-6)
  const receiver=new T.Mesh(new T.PlaneGeometry(820,820),new T.ShadowMaterial({opacity:.45,color:0x170901}))
  receiver.receiveShadow=true;receiver.rotation.x=-Math.PI/2
  scene.add(receiver,new T.HemisphereLight(0xffebd7,0xaf7453,.85),key,rim)
  return function projectItem(root,ground,mask=true){
    scene.add(root)
    receiver.visible=ground
    const bounds=new T.Box3().setFromObject(root)
    const {min,max}=bounds
    const left=Math.floor(min.x)-4,top=Math.floor(min.z*depth-max.y*vertical)-5
    const w=Math.ceil(max.x)-left+(ground?64:4)
    const h=Math.ceil(max.z*depth-min.y*vertical)-top+4
    Object.assign(camera,{left,right:left+w,top:-top,bottom:-top-h,near:10,far:2400})
    camera.updateProjectionMatrix()
    renderer.setSize(w*sample,h*sample,false)
    renderer.render(scene,camera)
    scene.remove(root)
    const image=document.createElement('canvas')
    image.width=w*sample;image.height=h*sample
    const ctx=image.getContext('2d',{willReadFrequently:mask})
    ctx.drawImage(renderer.domElement,0,0)
    const path=mask?silhouette(ctx,left,top):null
    return {left,top,w,h,path,paint(c,x,y){c.drawImage(image,x+left,y+top,w,h)}}
  }
}

// Make space at the side before the feet enter the seat. Once the diner
// lowers, the pad follows the projected pelvis. The reverse motion leaves
// the legs clear until the diner has walked back out of the chair.
export function placeChair(part,seat,people){
  const owner=people.find(p=>!p.absent&&(p.seatContact===seat||p.seatGoal===part.root.name))
  if(owner)part.lastDiner=owner.id
  const p=owner??people.find(person=>person.id===part.lastDiner&&!person.absent)
  const [u,v]=seat.pad
  const d=p?Math.hypot(p.x-seat.at[0],(p.y-seat.at[1])/depth):Infinity
  const moving=1-T.MathUtils.smoothstep(d,42,106)
  if(!moving){
    if(!owner)part.lastDiner=null
    part.at=[u,v+57.5*vertical]
    return
  }
  const down=p.seatContact===seat?T.MathUtils.smoothstep(p.gait?.seat??0,.12,.78):0
  const scale=height(p)/1100
  const back=T.MathUtils.lerp(51,seat.setback*scale,down)
  const x=seat.at[0]-Math.cos(seat.face)*back
  const y=feet({x:seat.at[0],y:seat.at[1]})-Math.sin(seat.face)*depth*back-
    T.MathUtils.lerp(57.5,(544-seat.drop)*scale,down)*vertical
  part.at=[T.MathUtils.lerp(u,x,moving),T.MathUtils.lerp(v,y,moving)+57.5*vertical]
}

function halo(c,x,y,r,color){
  c.save();c.translate(x,y)
  const gradient=c.createRadialGradient(0,0,1,0,0,r)
  gradient.addColorStop(0,color);gradient.addColorStop(1,'transparent')
  c.fillStyle=gradient;c.fillRect(-r,-r,r*2,r*2)
  c.restore()
}

function offscreenStudio(){
  const gl=document.createElement('canvas').getContext('webgl2',{alpha:true,antialias:true})
  return gl?studio(gl):null
}

// The continuous estate already owns its furniture and water models.
// Only the two hand-off props still use this small projection pass.
export function carriedPass(render=offscreenStudio()){
  if(!render)return null
  const carry=new T.Group(),{towel}=soupBowl(carry)
  carry.scale.setScalar(.21)
  const bowls=[]
  const can=new T.Group()
  pantryTin(can)
  const pickup=[]
  let tin
  function provisions(c,x,y,scale){
    tin??=render(can,false,false)
    c.save();c.translate(x,y);c.scale(scale,scale)
    tin.paint(c,0,0);c.restore()
  }
  function exchange(c,cloth){
    const k=Number(cloth)
    towel.visible=cloth
    bowls[k]??=render(carry,false,false)
    bowls[k].paint(c,0,0)
  }
  return {exchange,provisions,pickup}
}

// One shared offscreen camera for the fixed-view room. The expensive geometry
// pass is independent of walking, pan and zoom. A moved piece reuses its own
// lighting and changes both its draw origin and its occluder on the same frame.
export function interiorPass(layout=furniture){
  const render=offscreenStudio()
  if(!render)return null
  const parts=buildInterior(layout)
  const origin=p=>p.at??layout[p.anchor].origin
  const {exchange,provisions,pickup}=carriedPass(render)
  function prepare(p,box,heat,worn){
    const state=p.hinge?box.lid:p.cook?!!heat?.cooking:p.meal?!!heat?.served:p.hang?worn.join(','):0
    const stored=!box.taken&&box.phase<.56
    if(p.image&&p.state===state&&(!p.tin||p.tin.visible===stored))return
    p.state=state
    if(p.hinge){
      p.hinge.rotation.x=-1.85*box.lid
      p.tin.visible=stored
      const [u,v]=project(p.tin.getWorldPosition(new T.Vector3()))
      pickup[0]=p.at[0]+u;pickup[1]=p.at[1]+v
    }
    if(p.meal)p.meal.visible=state
    p.cook?.(state)
    p.hang?.(worn)
    p.image=render(p.root,p.ground)
    if(p.chairBack){
      const back=p.chairBack.clone()
      p.chairBack.matrixWorld.decompose(back.position,back.quaternion,back.scale)
      p.back=render(back,false)
    }
  }
  function room(c,box,heat,people,time){
    const worn=people.map(p=>p.heatGear).filter(Boolean).sort()
    for(const p of parts){
      if(p.chair)placeChair(p,layout[p.anchor].seats[p.chair],people)
      prepare(p,box,heat,worn)
    }
    parts.sort((a,b)=>origin(a)[1]+a.offset-origin(b)[1]-b.offset)
    // Lay down contact shadows before any upright surface. An overlapping
    // piece must not project its carpet shadow onto the next chair's back.
    for(const part of parts){
      if(!part.ground)continue
      const [x,y]=origin(part)
      c.save()
      clipStructure(c,x,y)
      c.translate(x,y+(part.hinge?0:part.offset*.63))
      c.transform(1,part.slope,0,.4,0,0)
      halo(c,0,0,(part.image.w-68)*.65,'#150903c9')
      c.restore()
    }
    for(const part of parts){
      const [x,y]=origin(part)
      c.save()
      clipStructure(c,x,y)
      if(part.cook&&heat?.pot>.1)halo(c,x,y,31,'#ff761e88')
      part.image.paint(c,x,y)
      if(part.light){
        const [u,v]=project(part.light.getWorldPosition(new T.Vector3()))
        c.globalCompositeOperation='lighter'
        halo(c,x+u,y+v,52,'#ff8c2049')
      }
      if(part.cook)vapor(c,x,y-23,time,heat?.pot,1.22)
      if(part.meal?.visible){
        const [u,v]=project(part.steam.getWorldPosition(new T.Vector3()))
        vapor(c,x+u,y+v,time,heat.table)
      }
      c.restore()
    }
  }
  function clip(c,person){
    for(const part of parts){
      const [x,y]=origin(part)
      const dx=person.x-x,dy=person.y-y
      const contact=part.chair?layout[part.anchor].seats[part.chair]:layout[part.anchor]?.seat
      const sitting=contact&&person.seatContact===contact&&person.gait?.seat>0
      if(sitting&&!part.back)continue
      if(!sitting&&dy>=part.offset+part.slope*dx)continue
      const item=sitting?part.back:part.image
      if(!item||dy<item.top-45||dx<item.left-125||dx>item.left+item.w+125)continue
      c.translate(x,y);c.clip(item.path,'evenodd');c.translate(-x,-y)
    }
  }
  return {room,clip,exchange,provisions,pickup,water:waterModels(render,clip,layout)}
}
