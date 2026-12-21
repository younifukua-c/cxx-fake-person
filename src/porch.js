import * as T from '/three/three.module.js'
import {traveler} from './traveler.js'
import {fx} from './ambience.js'

const {clamp,damp}=T.MathUtils
const deskX=.996
function print(w,h,paint){
  const c=document.createElement('canvas')
  c.width=w;c.height=h
  const ctx=c.getContext('2d')
  paint(ctx)
  const map=new T.CanvasTexture(c)
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=8
  return map
}
const text=(c,value,x,y,size,color='#39291d',font='SimSun')=>{
  c.fillStyle=color
  c.font='bold '+size+'px '+font
  c.fillText(value,x,y)
}
function paper(c,w,h,color){
  c.fillStyle=color;c.fillRect(0,0,w,h)
  c.fillStyle='#3a241414'
  for(let i=0;i<25000;i++)c.fillRect(Math.random()*w,Math.random()*h,1+Math.random()*2,2)
  c.strokeStyle='#8c683f'
  c.lineWidth=3;c.strokeRect(14,14,w-28,h-28)
}
function priceTag(){
  return print(740,480,c=>{
    paper(c,740,480,'#35251d')
    c.textAlign='center'
    c.strokeStyle='#c7a271'
    c.strokeRect(22,22,696,436)
    text(c,'雾 松 庄 园',370,79,31,'#d9b580')
    text(c,'住 宿 收 费 标 准',370,169,61,'#fff1c7')
    text(c,'标准间　　60  /  晚',370,253,47,'#f6ddb1')
    text(c,'谷仓房　　90  /  晚',370,329,47,'#f6ddb1')
    text(c,'阁楼床位　45  /  晚',370,406,47,'#f6ddb1')
  })
}

function form(g,signed){
  return print(1240,780,c=>{
    for(let i=0;i<=1;i++){
      c.save();c.translate(i*620,0)
      paper(c,620,780,'#d7bc88')
      text(c,i?'来 客 登 记 簿':'雾 松 庄 园',124,108,48)
      text(c,i?'GUEST  REGISTER':'2050   /   10   /   17',175,164,24,'#634734','Georgia')
      const rows=i?['姓名','年龄','职业','住址','夜数','签字']:['01  周野　　　 管理员','02  周建山　　 巡夜','03  沈兰　　　 厨房']
      rows.forEach((label,j)=>{
        const y=256+84*j
        text(c,label,65,y,32)
        c.fillStyle='#977245';c.fillRect(61,y+19,500,2)
        if(i && signed)text(c,[g.name,g.age+' 岁',g.job,g.from,g.nights+' 晚',g.name][j],206,y,j===5?56:40,'#273038','KaiTi')
      })
      if(!i)text(c,'核验证件后本人签字',79,665,34,'#86312b')
      c.restore()
    }
    const seam=c.createLinearGradient(567,0,673,0)
    seam.addColorStop(0,'#0000');seam.addColorStop(.5,'#2715069c');seam.addColorStop(1,'#0000')
    c.fillStyle=seam;c.fillRect(567,0,106,780)
  })
}
function material(map){return new T.MeshBasicMaterial({map,side:T.DoubleSide})}

export function createPorch(container,onHover,onHit) {
  const canvas=document.createElement('canvas')
  const gl=canvas.getContext('webgl2',{antialias:true,alpha:false})
  if(!gl)return null
  const renderer=new T.WebGLRenderer({canvas,context:gl,antialias:true})
  container.append(canvas)
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(47,1,.018,60)
  const pick=new T.Raycaster(),cursor=new T.Vector2()
  const size=()=>{
    renderer.setPixelRatio(Math.min(1.6,2048/innerWidth,devicePixelRatio))
    renderer.setSize(innerWidth,innerHeight,false)
    camera.aspect=innerWidth/innerHeight
    camera.updateProjectionMatrix()
  }
  size()
  window.addEventListener('resize',size)
  const load=name=>{
    const t=new T.TextureLoader().load('/art/'+name+'.webp')
    t.colorSpace=T.SRGBColorSpace
    return t
  }
  const room=new T.Mesh(new T.CylinderGeometry(10,10,13,100,1,true),material(load('porch')))
  room.geometry.scale(-1,1,1)
  room.rotation.y=.18
  room.position.y=1.58
  scene.add(room)
  const wood=load('wood')
  wood.wrapS=wood.wrapT=T.RepeatWrapping
  wood.repeat.set(4,4)
  wood.anisotropy=4
  const floor=new T.Mesh(new T.PlaneGeometry(11,11),new T.MeshPhongMaterial({map:wood,color:0x827165,specular:0x67686e,bumpMap:wood,bumpScale:.028,shininess:31}))
  floor.rotation.x=-Math.PI/2
  scene.add(floor)
  scene.add(new T.HemisphereLight(0xd1eaff,0x675543,1.28))
  const flame=new T.PointLight(0xff9945,2.5,4.6)
  flame.position.set(1.5,1.55,-.5)
  scene.add(flame)
  const cold=new T.PointLight(0x67adfc,6.4,6)
  cold.position.set(-1,1.3,-2.1)
  scene.add(cold)
  const plank=new T.MeshPhongMaterial({map:load('wood'),color:0xaa8567})
  const rail=new T.MeshPhongMaterial({map:wood,color:0x694e38})
  const metal=new T.MeshPhongMaterial({color:0x30251a,shininess:38})
  const solid=(m,x,y,z,w,h,d)=>{
    const o=new T.Mesh(new T.BoxGeometry(w,h,d),m)
    o.position.set(x,y,z);scene.add(o)
    return o
  }
  for(const s of [-1,1]){
    for(let i=0;i<5;i++)solid(rail,s*3.45,1.91,-3.7+i*1.85,.23,3.82,.23)
    solid(rail,s*3.45,.92,0,.14,.13,7.4)
    solid(rail,s*3.45,.38,0,.12,.09,7.4)
    solid(rail,s*2.48,1.95,-3.72,.26,3.9,.26)
    solid(rail,s*2.77,.98,-3.72,1.56,.16,.14)
    solid(rail,s*2.77,.36,-3.72,1.56,.14,.14)
    solid(rail,s*1.42,1.94,3.85,.22,3.88,.22)
    for(let i=0;i<12;i++)solid(rail,s*3.45,.63,-3.7+i*.67,.07,.65,.07)
  }
  solid(rail,0,3.5,-3.68,8,.31,.32)
  solid(rail,0,3.95,0,10,.24,9)
  for(let i=-3;i<=3;i++)solid(plank,i,3.7,0,.18,.32,9)
  const bulbMap=print(128,128,c=>{
    const v=c.createRadialGradient(64,64,0,64,64,64)
    v.addColorStop(0,'#ffdfab');v.addColorStop(.11,'#ffc277c2');v.addColorStop(.44,'#f988372e');v.addColorStop(1,'#e16c1900')
    c.fillStyle=v;c.fillRect(0,0,128,128)
  })
  for(const s of [-1,1]){
    const x=2.45*s
    solid(metal,x,2.05,-3.23,.29,.09,.27)
    solid(metal,x,1.49,-3.23,.3,.11,.28)
    solid(new T.MeshBasicMaterial({color:0xffdea7}),x,1.79,-3.23,.19,.45,.19)
    const halo=new T.Sprite(new T.SpriteMaterial({map:bulbMap,depthWrite:false,blending:T.AdditiveBlending}))
    halo.scale.setScalar(1.9);halo.position.set(x,1.79,-3.08);scene.add(halo)
    const bulb=new T.PointLight(0xff9138,3.65,3.4)
    bulb.position.set(x,1.88,-2.92);scene.add(bulb)
  }
  const shade=new T.Mesh(new T.PlaneGeometry(1.4,.86),new T.MeshBasicMaterial({
    map:print(200,200,c=>{
      const g=c.createRadialGradient(100,100,4,100,100,100)
      g.addColorStop(0,'#000f');g.addColorStop(.43,'#000b');g.addColorStop(1,'#0000')
      c.fillStyle=g;c.fillRect(0,0,200,200)
    }),transparent:true,depthWrite:false
  }))
  shade.rotation.x=-Math.PI/2
  shade.position.y=.004
  scene.add(shade)
  const props=[]
  function prop(o,label){o.userData.zone=label;props.push(o);return o}
  prop(solid(plank,deskX,.99,.34,1.31,.074,.75),'table')
  solid(rail,deskX,.8,.34,1.24,.29,.7)
  for(const x of [.43,1.55])for(const z of [.04,.64])solid(plank,x,.49,z,.105,.98,.105)
  const book=prop(solid(metal,.695,1.052,.434,.573,.044,.368),'book')
  book.rotation.y=-.12
  const pages=prop(new T.Mesh(new T.PlaneGeometry(.557,.351),material(form(null,false))),'book')
  pages.rotation.order='YXZ'
  pages.rotation.set(-Math.PI*.5,-.12,0)
  pages.position.set(.695,1.076,.434)
  scene.add(pages)
  const pen=prop(solid(metal,1.028,1.043,.456,.015,.015,.227),'book')
  pen.rotation.y=.35
  const board=prop(solid(plank,.968,1.239,.037,.56,.373,.035),'price')
  board.rotation.order='YXZ';board.rotation.set(-.19,-.49,0)
  const price=prop(new T.Mesh(new T.PlaneGeometry(.54,.351),material(priceTag())),'price')
  board.add(price);price.position.z=.019
  const lamp=new T.MeshBasicMaterial({color:0xffdf96})
  solid(metal,1.421,1.084,.159,.212,.101,.206)
  solid(lamp,1.421,1.252,.159,.153,.26,.142)
  for(const d of [-1,1])for(const n of [-1,1])solid(metal,1.42+d*.08,1.26,.16+n*.077,.015,.29,.016)
  solid(metal,1.421,1.413,.159,.239,.07,.24)
  const card=prop(solid(new T.MeshPhongMaterial({color:0xd8c5a6}),.555,1.09,.374,.167,.009,.104),'card')
  card.rotation.y=-.32
  let actor,g,signTime=0,locked=false,elapsed=0,walk=0,playing=false,leaving=false,phoneTime=0
  const keys=new Set()
  let pan=0,pitch=0,auto=true,yawTarget=0,pitchTarget=0,zoom=47,low=false
  let drag=null,over=false,pointer={x:0,y:0},time=0,freezeAt=0
  const eye=camera.position
  function follow(){
    yawTarget=Math.atan2(eye.x,eye.z)-.133
    pitchTarget=-.217
    if(low)pitchTarget=-.1
  }
  function home(){
    eye.set(.0,g.id==='lin'?1.558:1.68,1.325)
    low=false;auto=true;zoom=47
    follow()
    pitch=pitchTarget;pan=yawTarget
    camera.fov=zoom
    camera.rotation.set(pitch,pan,0,'YXZ')
    camera.updateProjectionMatrix()
  }
  function register(signed){
    pages.material.map.dispose()
    pages.material.map=form(g,signed)
    card.visible=signed
    if(signed)signTime=elapsed+2.3
  }
  function show(guest){
    if(actor){scene.remove(actor.body);actor.dispose()}
    g=guest;actor=traveler(g.id);scene.add(actor.body)
    elapsed=0;locked=false;signTime=phoneTime=0;playing=true;leaving=false;freezeAt=0
    keys.clear();home();register(false);over=false
    render(.016)
  }
  function target(x,y){
    cursor.set(x/innerWidth*2-1,1-y/innerHeight*2)
    pick.setFromCamera(cursor,camera)
    const hit=pick.intersectObjects([...props,...actor.parts],false).find(h=>{
      for(let o=h.object;o;o=o.parent)if(!o.visible)return false
      return true
    })
    if(!hit)return null
    const zone=props.includes(hit.object)?hit.object.userData.zone:actor.zone(hit)
    return {zone,metres:hit.distance,point:hit.point}
  }
  canvas.onwheel=e=>{
    e.preventDefault()
    if(!playing)return
    const old=zoom
    zoom=clamp(zoom*Math.exp(Math.sign(e.deltaY)*.19),9,65)
    const bias=(old-zoom)/old
    if(bias>0){
      auto=false
      const ay=Math.tan(old*Math.PI/360)
      yawTarget-=Math.atan((e.clientX/innerWidth*2-1)*ay*camera.aspect)*bias*1.12
      pitchTarget+=Math.atan((1-e.clientY/innerHeight*2)*ay)*bias*1.12
      pitchTarget=clamp(pitchTarget,-1.38,.93)
    }else if(zoom>=46){
      auto=true
      follow()
    }
  }
  canvas.oncontextmenu=e=>e.preventDefault()
  canvas.onpointerdown=e=>{
    if(!playing)return
    drag={x:e.clientX,y:e.clientY,moved:false,button:e.button}
    canvas.setPointerCapture(e.pointerId)
  }
  canvas.onpointermove=e=>{
    over=true
    pointer={x:e.clientX,y:e.clientY}
    if(!drag || !playing)return
    if(Math.hypot(e.clientX-drag.x,e.clientY-drag.y)>4)drag.moved=true
    if(drag.moved){
      auto=false
      yawTarget-=e.movementX*.0039*zoom/47
      pitchTarget=clamp(pitchTarget-e.movementY*.0039*zoom/47,-1.37,1.15)
      onHover(null)
    }
  }
  canvas.onpointerleave=()=>{over=false;onHover(null)}
  canvas.onlostpointercapture=()=>{drag=null}
  canvas.onpointerup=e=>{
    if(playing && drag && !drag.moved){
      const selected=target(e.clientX,e.clientY)
      onHit(selected,drag.button===2)
    }
    drag=null
  }
  window.addEventListener('keyup',e=>keys.delete(e.code))
  window.addEventListener('blur',()=>keys.clear())
  function move(code){
    if(code==='KeyC')low=!low
    if(code==='KeyR'){home();return}
    keys.add(code)
  }
  function render(dt){
    if(!playing)return
    elapsed+=dt
    const a=keys.has('KeyD')-keys.has('KeyA'), f=keys.has('KeyW')-keys.has('KeyS')
    if(a || f){
      const r=Math.hypot(eye.x,eye.z)
      const step=dt*(keys.has('ShiftLeft')?2.06:1.22)
      const rad=Math.atan2(eye.x,eye.z)
      const delta=step*a/Math.max(.8,r)
      let d=clamp(r-f*step,.53,3.14)
      if(a && Math.sin(rad+delta)>.14 && Math.cos(rad+delta)>-.2)d=Math.max(d,2.04)
      const x=d*Math.sin(rad+delta),z=d*Math.cos(rad+delta)
      if(!(x>.24 && x<1.79 && z>-.16 && z<.86)){
        eye.x=x;eye.z=z;walk+=step
        if(walk>.69){fx('step');walk=0}
        if(auto)follow()
        else yawTarget+=delta
      }
    }
    eye.y=damp(eye.y,low?.94:(g.id==='lin'?1.558:1.68),8,dt)
    if(auto)follow()
    const diff=yawTarget-pan
    pan+=Math.atan2(Math.sin(diff),Math.cos(diff))*(1-Math.exp(-dt*14))
    pitch=damp(pitch,pitchTarget,14,dt)
    camera.rotation.set(pitch,pan,0,'YXZ')
    camera.fov=damp(camera.fov,zoom,13,dt)
    camera.updateProjectionMatrix()
    if(leaving){
      actor.body.rotation.y=damp(actor.body.rotation.y,-Math.PI,4,dt)
      actor.body.position.z-=dt*1.12
      actor.body.position.y=.026*Math.sin(elapsed*9)
    }else actor.animate(dt,eye,locked,clamp(elapsed/65,0,1),signTime>elapsed,document.body.classList.contains('armed'),elapsed<phoneTime)
    flame.intensity=2.3+.16*Math.sin(elapsed*6)+.09*Math.sin(elapsed*11)
    renderer.render(scene,camera)
    if(over && !drag && elapsed-freezeAt>.075){
      const hit=target(pointer.x,pointer.y)
      onHover(hit,pointer)
      freezeAt=elapsed
    }
  }
  return {
    show,register,move,home,render,stop(){playing=false;keys.clear();onHover(null)},
    hold(value){locked=value},coat(off){actor.outfit(off)},clear(){keys.clear()},
    phone(seconds){phoneTime=elapsed+seconds},leave(){leaving=true},range:()=>Math.hypot(eye.x,eye.z),
    approach(){eye.set(.015,1.54,1.05);auto=true;zoom=42},
  }
}
