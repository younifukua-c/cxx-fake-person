import * as T from '/three/three.module.js'
import {fx} from './ambience.js'

const clamp=T.MathUtils.clamp
const PI=Math.PI

function glowMap(){
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=128
  const c=canvas.getContext('2d')
  const fade=c.createRadialGradient(64,64,0,64,64,64)
  for(const [pos,alpha] of [[0,1],[.05,.8],[.17,.36],[.4,.12],[1,0]])
    fade.addColorStop(pos,'rgba(255,255,255,'+alpha+')')
  c.fillStyle=fade
  c.fillRect(0,0,128,128)
  return new T.CanvasTexture(canvas)
}

// Scale box UVs in metres. Static boards sharing a material use one draw call.
function timberYard(scene){
  const batches=new Map()
  function box(mat,x,y,z,w,h,d,rz=0,ry=0){
    const geo=new T.BoxGeometry(w,h,d)
    const uv=geo.attributes.uv
    for(let i=0;i<24;i++){
      const u=uv.getX(i)*(i<8?d:w),v=uv.getY(i)*(i>=8 && i<16?d:h)
      uv.setXY(i,u/2.2+(x+z)*.3,v/3+y*.18)
    }
    geo.rotateZ(rz).rotateY(ry).translate(x,y,z)
    if(!batches.has(mat))batches.set(mat,{position:[],normal:[],uv:[],indices:[]})
    const b=batches.get(mat)
    const base=b.position.length/3
    for(const key of ['position','normal','uv'])b[key].push(...geo.attributes[key].array)
    for(const i of geo.index.array)b.indices.push(i+base)
    geo.dispose()
  }
  function complete(){
    for(const [mat,data] of batches){
      const geo=new T.BufferGeometry()
      for(const key of ['position','normal','uv'])geo.setAttribute(key,new T.Float32BufferAttribute(data[key],key==='uv'?2:3))
      geo.setIndex(data.indices)
      scene.add(new T.Mesh(geo,mat))
    }
    batches.clear()
  }
  return {box,complete}
}

function buildEstate(scene) {
  const loader=new T.TextureLoader()
  const wood=loader.load('/art/wood.webp'), mud=loader.load('/art/mud.webp')
  for(const texture of [wood,mud]){
    texture.wrapS=texture.wrapT=T.RepeatWrapping
    texture.colorSpace=T.SRGBColorSpace
    texture.anisotropy=4
  }
  mud.repeat.set(14,14)
  const sky=loader.load('/art/pines.webp')
  sky.colorSpace=T.SRGBColorSpace
  const dome=new T.Mesh(new T.SphereGeometry(110,64,48),new T.MeshBasicMaterial({map:sky,fog:false}))
  dome.geometry.scale(-1,1,1)
  dome.rotation.y=-.71
  scene.add(dome)
  scene.fog=new T.FogExp2(0x1b303b,.031)
  scene.add(new T.HemisphereLight(0x9dc7e3,0x27212b,.86))
  const moon=new T.DirectionalLight(0xa7daff,1.48)
  moon.position.set(-12,16,-12)
  scene.add(moon)
  const ground=new T.Mesh(new T.PlaneGeometry(74,74),new T.MeshPhongMaterial({
    map:mud,bumpMap:mud,bumpScale:.05,shininess:19,specular:0x263842,color:0xa3afbc
  }))
  ground.rotation.x=-PI/2
  scene.add(ground)
  const halo=glowMap()
  const {box,complete}=timberYard(scene)
  const timber=color=>new T.MeshLambertMaterial({map:wood,color})
  const oak=timber(0xe1caae), trim=timber(0x907869), siding=timber(0x894534)
  const slate=timber(0x384551), iron=new T.MeshLambertMaterial({color:0x211f1b})
  const brass=new T.MeshPhongMaterial({color:0x503923,shininess:21})
  const amber=new T.MeshBasicMaterial({color:0xff9a43,map:wood})
  const bulb=new T.MeshBasicMaterial({color:0xffedac})
  const lights=[]
  function glow(x,y,z,size,power){
    const sprite=new T.Sprite(new T.SpriteMaterial({
      map:halo,color:0xff7a26,transparent:true,depthWrite:false,opacity:power,blending:T.AdditiveBlending
    }))
    sprite.position.set(x,y,z)
    sprite.scale.setScalar(size)
    scene.add(sprite)
  }
  function lantern(x,y,z,intensity){
    box(iron,x,y+.19,z,.29,.09,.29)
    box(iron,x,y-.2,z,.24,.065,.24)
    box(bulb,x,y,z,.16,.33,.16)
    for(const dx of [-.09,.09])box(iron,x+dx,y,z+.09,.019,.35,.019)
    glow(x,y,z+.15,3.6,1.28)
    glow(x,y,z+.15,.8,1.4)
    const light=new T.PointLight(0xff8a35,intensity,7,1.7)
    light.position.set(x,y,z+.22)
    lights.push([light,intensity])
    scene.add(light)
  }
  function cabin(x,z,barn){
    const h=barn?4.5:3.35,w=barn?5.4:4.35
    box(barn?siding:oak,x,h/2,z-3.5,w*2,h,7)
    box(trim,x,.19,z,w*2+.08,.38,.18)
    for(let i=0;i<19;i++){
      box(barn?siding:oak,x,h+i*.14,z-3.5,w*2*(1-i/19),.15,7)
    }
    box(trim,x,h,z+.02,w*2,.22,.3)
    box(trim,x,h+1.25,z+.06,.16,2.55,.22)
    const angle=Math.atan(2.66/w)
    for(const s of [-1,1]){
      const roof=Math.hypot(w,2.66)+.95
      box(slate,x+s*w*.52,h+1.27,z-3.5,roof,.24,8.7,-s*angle)
      box(oak,x+s*w*.52,h+1.26,z+.83,roof,.2,.18,-s*angle)
      box(trim,x+s*(w-.1),h/2,z+.04,.24,h,.3)
      box(trim,x+s*2,h+.75,z+.08,3.65,.15,.24,-s*.4)
      const wx=x+s*(barn?3.65:2.65), wy=barn?2.4:1.87
      box(trim,wx,wy,z+.05,1.75,1.78,.18)
      box(amber,wx,wy,z+.15,1.47,1.53,.06)
      for(let b=-1;b<=1;b++){
        box(iron,wx+b*.37,wy,z+.2,.052,1.56,.06)
        box(iron,wx,wy+b*.385,z+.2,1.49,.05,.06)
      }
      box(oak,wx,wy-.92,z+.12,2,.12,.4)
      glow(wx,wy,z+.29,4,.98)
      glow(wx,wy,z+.29,1.85,.85)
    }
    if(!barn){
      box(trim,x,1.38,z+.08,1.6,2.76,.2)
      box(slate,x+2.4,h+1.7,z-3,.74,3.4,.72)
      return
    }
    box(iron,x,1.82,z+.1,3.81,3.64,.16)
    for(const s of [-1,1]){
      const dx=x+s*.896
      box(oak,dx,1.78,z+.21,1.76,3.54,.14)
      for(const a of [-1,1]){
        box(trim,dx+a*.812,1.79,z+.31,.14,3.51,.105)
        box(trim,dx,1.79+a*1.64,z+.31,1.75,.18,.1)
        box(trim,dx,1.79,z+.31,3.58,.14,.09,a*1.105)
        box(iron,dx+s*.61,1.79+a*1.32,z+.4,.61,.14,.08)
      }
      box(iron,x+s*.22,1.62,z+.44,.16,.38,.05)
      box(brass,x+s*.22,1.62,z+.51,.06,.27,.1)
      box(oak,x+s*1.95,1.93,z+.16,.2,3.86,.27)
    }
    box(trim,x,3.78,z+.24,4.5,.25,.35)
    box(iron,x,4.23,z+.43,.14,.1,.86)
    lantern(x,3.99,z+.85,12)
    for(const s of [-1,1])for(let i=0;i<3;i++){
      const cx=s*(2.8+i*.98)
      box(oak,cx,.49,z+1,.95,.98,.95)
      for(const dy of [.1,.9])box(trim,cx,dy,z+1.51,.97,.1,.1)
      box(trim,cx,.5,z+1.51,1.18,.09,.07,s*.75)
    }
  }
  cabin(0,-10,true)
  cabin(-10,1,false)
  cabin(10,4,false)
  cabin(1,25,false)
  // Fence lines, poles and sagging telephone wires along the wet path.
  for(const s of [-1,1]){
    for(let i=0;i<12;i++){
      const x=s*3.3,z=-5+i*2
      box(trim,x,.66,z,.17,1.32,.17,.035*Math.sin(i))
      for(const y of [.44,1.04])box(oak,x,y,z+1,.095,.145,2.1)
    }
    for(let i=0;i<3;i++){
      const x=4*s,z=-5+i*11
      box(trim,x,2.9,z,.23,5.8,.23)
      box(trim,x,5.35,z,1.7,.14,.19)
      for(const shift of [-.57,.57]){
        box(iron,x+shift,5.48,z,.13,.34,.13)
        const curve=new T.QuadraticBezierCurve3(new T.Vector3(x+shift,5.57,z),new T.Vector3(x+shift,3.85,z-5.5),new T.Vector3(x+shift,5.57,z-11))
        scene.add(new T.Mesh(new T.TubeGeometry(curve,14,.023,4),iron))
      }
    }
  }
  for(const [x,z] of [[-3.3,-1],[3.3,9]]){
    box(trim,x,1.56,z,.19,3.12,.19)
    box(trim,x,2.94,z,.2,.16,1.28)
    box(iron,x,2.66,z+.5,.03,.62,.03)
    lantern(x,2.37,z+.5,8)
  }
  complete()

  // Varied silhouettes in the tree line, and lit blades along the fence.
  const obj=new T.Object3D()
  let seed=392
  const rand=()=>{seed=seed*16807%2147483647;return seed/2147483647}
  const needles=document.createElement('canvas')
  needles.width=384;needles.height=1024
  const c=needles.getContext('2d')
  c.fillRect(187,32,11,990)
  function branch(x,y,len,angle,level) {
    const dx=len*Math.cos(angle),dy=len*Math.sin(angle)
    c.lineWidth=level*.8+.9
    c.beginPath();c.moveTo(x,y);c.lineTo(x+dx,y+dy);c.stroke()
    if(level<=0)return
    for(let k=1;k<10;k++){
      const u=(k+rand())/10
      branch(x+dx*u,y+dy*u,len*(.37-u*.2),angle+(k%2?1:-1)*(.39+rand()*.85),level-1)
    }
  }
  for(let j=0;j<230;j++){
    const y=45+rand()*795
    const spread=(35+y*.18)*(.41+rand()*.65)
    branch(192,y,spread,j%2?rand()-.3:PI-(rand()-.3),3)
  }
  const trees=new T.InstancedMesh(new T.PlaneGeometry(1,1),
    new T.MeshBasicMaterial({map:new T.CanvasTexture(needles),alphaTest:.28,side:T.DoubleSide,color:0x050e11}),116)
  for(let i=0;i<58;i++){
    const a=rand()*PI*2,r=15+rand()*10,h=7+rand()*10
    for(let j=0;j<2;j++){
      obj.position.set(r*Math.sin(a),h/2,r*Math.cos(a)+2)
      obj.scale.set(h*.4,h,1)
      obj.rotation.y=a+PI*j*.5
      obj.updateMatrix()
      trees.setMatrixAt(i*2+j,obj.matrix)
    }
  }
  scene.add(trees)
  const vertices=[]
  for(let i=0;i<9400;i++){
    const x=(rand()<.5?-1:1)*(1.35+rand()*4.6),z=rand()*22-6.9
    const h=rand()*.59*Math.min(1,(Math.abs(x)-1.35)*.7)
    vertices.push(x-.024,0,z,x+.024,0,z,x+rand()*.21-.1,h,z+rand()*.15)
  }
  const grass=new T.BufferGeometry()
  grass.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  grass.computeVertexNormals()
  scene.add(new T.Mesh(grass,new T.MeshLambertMaterial({side:T.DoubleSide,color:0x48533a})))
  return (t,eye)=>{
    dome.position.copy(eye)
    for(const [light,power] of lights)light.intensity=power*(.97+.033*Math.sin(t*11)+.046*Math.sin(t*5))
  }
}

export function createField(host,report){
  const renderer=new T.WebGLRenderer({antialias:true})
  const scene=new T.Scene(), camera=new T.PerspectiveCamera(66,1,.055,140)
  const update=buildEstate(scene)
  const beam=new T.SpotLight(0xffecd1,46,21,.42,.72,1.36)
  scene.add(beam,beam.target)
  host.append(renderer.domElement)
  function resize(){
    camera.aspect=innerWidth/innerHeight
    camera.updateProjectionMatrix()
    renderer.setPixelRatio(Math.min(1.35,devicePixelRatio,1440/innerWidth))
    renderer.setSize(innerWidth,innerHeight,false)
  }
  resize()
  window.addEventListener('resize',resize)
  const keys=new Set(),target=new T.Vector3(0,1.62,-8.05)
  let running=false,auto=false,dragging=false,pan=0,pitch=0,stride=0,step=0,last=0,frame
  const distance=()=>Math.hypot(camera.position.x,camera.position.z+9.55)
  window.addEventListener('keydown',e=>{
    if(!running || document.querySelector('dialog').open)return
    if(['KeyW','KeyS','KeyA','KeyD','ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.code)){
      keys.add(e.code)
      auto=false
    }
  })
  window.addEventListener('keyup',e=>keys.delete(e.code))
  window.addEventListener('blur',()=>{keys.clear();dragging=false})
  host.onpointerdown=e=>{if(running){host.setPointerCapture(e.pointerId);dragging=true;auto=false}}
  host.onlostpointercapture=()=>{dragging=false}
  host.onpointermove=e=>{
    if(!dragging || !running)return
    pan-=e.movementX*.0042
    pitch=clamp(pitch-e.movementY*.0042,-1.1,1.12)
  }
  function draw(t){
    if(!running)return
    frame=requestAnimationFrame(draw)
    const dt=Math.min(.125,(t-last)/1000)
    last=t
    if(document.querySelector('dialog').open || document.hidden){keys.clear();return}
    const p=camera.position
    let moved=0
    if(auto){
      const dir=target.clone().sub(p)
      dir.y=0
      moved=Math.min(dir.length(),dt*3.65)
      p.addScaledVector(dir.normalize(),moved)
      pan*=Math.exp(-dt*5)
      pitch*=Math.exp(-dt*5)
      if(distance()<1.56){auto=false;pan=pitch=0}
    }else{
      pan+=dt*1.62*(keys.has('ArrowLeft')-keys.has('ArrowRight'))
      const front=(keys.has('KeyW')||keys.has('ArrowUp'))-(keys.has('KeyS')||keys.has('ArrowDown'))
      const right=keys.has('KeyD')-keys.has('KeyA')
      const speed=dt*3.8/Math.max(1,Math.hypot(front,right))
      const x=p.x,z=p.z
      p.x=clamp(x+speed*(right*Math.cos(pan)-front*Math.sin(pan)),-2.93,2.93)
      p.z=clamp(z-speed*(front*Math.cos(pan)+right*Math.sin(pan)),Math.abs(p.x)>1.91?-7.84:-8.6,14)
      moved=Math.hypot(x-p.x,z-p.z)
    }
    stride+=moved
    if(stride-step>1.44){step=stride;fx('step')}
    p.y=1.62+Math.sin(t*.0017)*.014+Math.sin(stride*4.32)*.044
    camera.rotation.set(pitch,pan,Math.sin(stride*2.16)*.009,'YXZ')
    beam.position.copy(p)
    beam.target.position.set(.18+Math.sin(stride*2)*.16,-1.24,-7).applyQuaternion(camera.quaternion).add(p)
    update(t*.001,p)
    report(distance())
    renderer.render(scene,camera)
  }
  function reset(){
    camera.position.set(0,1.62,10.5)
    pan=0;pitch=.02;stride=step=0;auto=false;beam.visible=true
  }
  return {
    reset,distance,
    light(){beam.visible=!beam.visible;fx('tick')},
    approach(){auto=true;keys.clear();pan=Math.atan2(Math.sin(pan),Math.cos(pan))},
    start(){running=true;last=performance.now();draw(last)},
    stop(){
      running=false;keys.clear();cancelAnimationFrame(frame)
      camera.lookAt(0,1.8,-9.5)
      renderer.render(scene,camera)
    }
  }
}
