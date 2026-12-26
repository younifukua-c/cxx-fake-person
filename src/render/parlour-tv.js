import * as T from '/three/three.module.js'
import {msg} from '../languages.js'
import {ground,group} from './estate-craft.js'
import {television} from '../core/estate-layout.js'
import {finishedWood} from './interior-wood.js'

// Keep the programme on the actual display. Only the existing switch-on
// event requests the local station artwork. No separate timer or feed.
function programme(){
  const canvas=document.createElement('canvas')
  canvas.width=512;canvas.height=288
  const texture=new T.CanvasTexture(canvas)
  texture.colorSpace=T.SRGBColorSpace
  texture.anisotropy=4
  const c=canvas.getContext('2d')
  let picture,title
  function draw(){
    const grad=c.createLinearGradient(0,0,0,288)
    grad.addColorStop(0,'#9bb2cc')
    grad.addColorStop(.8,'#215079')
    grad.addColorStop(1,'#172738')
    c.fillStyle=grad;c.fillRect(0,0,512,288)
    if(picture?.naturalWidth){
      c.globalCompositeOperation='screen'
      c.drawImage(picture,0,0,512,288)
      c.globalCompositeOperation='source-over'
    }
    c.fillStyle='#101f32e8';c.fillRect(0,197,512,62)
    c.fillStyle='#af4231';c.fillRect(0,197,24,62)
    c.fillStyle='#eee7da';c.fillRect(24,197,4,62)
    c.font='bold 32px "Microsoft YaHei",sans-serif'
    c.fillText(title,46,239,440)
    texture.needsUpdate=true
  }
  function tune(){
    const label=msg('book.tvName')
    if(label===title)return
    title=label
    if(!picture){
      picture=new Image()
      picture.onload=draw
      picture.src='/art/pines.webp'
    }
    draw()
  }
  return {texture,tune}
}

// A flat coated panel, not a curved mirror. Reflections on a plane must
// vary across its surface even with a parallel camera and constant normal.
function display(surfaces){
  const {texture,tune}=programme()
  const light={value:1},fire={value:1}
  const glass=new T.MeshStandardMaterial({color:0x0c1118,roughness:.38,metalness:.09,
    emissiveMap:texture,emissive:0xffffff,emissiveIntensity:0})
  glass.name='Parlour LCD'
  glass.onBeforeCompile=s=>{
    Object.assign(s.uniforms,{windowLight:light,hearthLight:fire})
    s.fragmentShader='uniform float windowLight,hearthLight;\n'+s.fragmentShader.replace('#include <opaque_fragment>',`
      vec2 p=vEmissiveMapUv;
      vec2 q=vec2(p.x+.22*p.y,p.y-.135*p.x);
      float shade=smoothstep(.18,1.03,q.y+.29*q.x);
      vec2 frame=(q-vec2(.941,.782))*vec2(3.98,2.63);
      vec2 pane=smoothstep(vec2(.0),vec2(.128),abs(fract(frame*vec2(1.5,1.))-.5));
      float window=(1.-smoothstep(.86,1.13,max(abs(frame.x),abs(frame.y))))*(.24+.76*pane.x*pane.y);
      vec2 west=(p-vec2(-.11,.28))*vec2(5.1,2.9);
      vec3 bounce=windowLight*vec3(.053,.077,.104)*(.52*shade+.54*window);
      bounce+=vec3(.135,.052,.019)*hearthLight*exp(-dot(west,west));
      vec2 rim=min(p,1.-p)*vec2(1.78,1.);
      outgoingLight=(outgoingLight+bounce)*(.64+.36*smoothstep(0.,.024,min(rim.x,rim.y)));
      #include <opaque_fragment>
    `)
  }
  const led=new T.MeshBasicMaterial({color:0xe25737})
  led.name='Parlour standby'
  surfaces.tvPanel=glass
  surfaces.tvPilot=led
  return (t,on,darkness)=>{
    if(on)tune()
    if(on!==Boolean(glass.emissiveIntensity)){
      glass.emissiveIntensity=on ? .72 : 0
      led.color.setHex(on?0x93b7b3:0xe25737)
    }
    light.value=(1-.75*darkness)*(on ? .35 : 1)
    fire.value=.84+.07*Math.sin(8*t)+.045*Math.sin(13*t)
  }
}

// Round the moulded edges in real dimensions. Keep a broad flat face
// so there is no inflated highlight on the corners of the cabinet.
function eased(width,height,depth,r){
  const g=new T.BoxGeometry(1,1,1,3,3,3)
  const {position,normal,uv}=g.attributes
  const inner=new T.Vector3(width/2-r,height/2-r,depth/2-r)
  const p=new T.Vector3(),axis=p.clone()
  for(let i=0;i<position.count;i++){
    p.fromBufferAttribute(position,i).multiplyScalar(6)
    axis.copy(p).clampScalar(-1,1)
    p.sub(axis).normalize()
    axis.multiply(inner).addScaledVector(p,r)
    // Preserve the grain direction and texel density across the rolled lip.
    const along=normal.getX(i)?axis.z:axis.x
    const across=normal.getY(i)?axis.z:axis.y
    uv.setXY(i,.38+across/168,.52+along/168)
    position.setXYZ(i,axis.x,axis.y,axis.z)
    normal.setXYZ(i,p.x,p.y,p.z)
  }
  return g
}

function consoleTable(a,tv,top){
  const {beam,rod,piece,shade,surfaces}=a
  surfaces.tvVeneer=finishedWood(0xffffff,.92)
  const walnut=0x794728,edge=0xae7950,stile=0x61371e
  const plank=(x,y,z,w,h,d,c)=>beam(tv,'tvVeneer',c,x,y,z,w,h,d)
  // The left corner clears the tall bookcase beside the fireplace.
  shade(tv,3,2,148,79)
  for(const sign of [-1,1]){
    for(const z of [-10,17]){
      const x=3+sign*43
      rod(tv,'tvVeneer',stile,[x,0,z],[x-sign*1.3,15,z],6.8)
      rod(tv,'tvTrim',0x75614a,[x,0,z],[x,2,z],7)
    }
    plank(3+sign*47,(top+8)/2,3,4,top-18,34,walnut)
    const x=3+sign*22.5
    plank(x,39,19,44.2,43,3.5,stile)
    plank(x,39,21,39.6,38.4,1.75,walnut)
    const handleX=3+sign*6
    for(const dy of [0,9])rod(tv,'tvTrim',0x957451,[handleX,42+dy,21.5],[handleX,42+dy,24],1.3)
    rod(tv,'tvTrim',0xceab78,[handleX,41,24],[handleX,52,24],1.65)
  }
  plank(3,(top+12)/2,-13,94,top-19,3,stile)
  for(const y of [14.5,63.5])plank(3,y,3,99.5,5,36,walnut)
  piece(tv,eased(104,5,39,.85),'tvVeneer',0x875638,3,top-2.5,3,1,1,1)
  plank(3,top-4.3,22.5,102,.75,.4,edge)
  // Recessed shelf. A little set-top receiver and paper cases under it
  // leave the left side visually quiet behind the armchair.
  plank(3,80,-10,90,28,2,0x301c11)
  for(const [i,c] of [0x424b46,0x9e7551,0x5d3930].entries()){
    const x=29+i*5
    beam(tv,'tvShell',c,x,77.2,3,4.75,22.4,19)
    for(const y of [70.4,85])beam(tv,'tvTrim',0xc9af87,x,y,12.6,4.4,.69,.3)
  }
  shade(tv,-7,4,81,42,66.11)
  for(const x of [-27,13])beam(tv,'tvShell',0x0d0e12,x,66.35,4,3,.72,16)
  beam(tv,'tvShell',0x1b1b1f,-7,70.7,4,48,8,21)
  beam(tv,'tvTrim',0x656363,-7,74.75,4,47.6,.48,20.8)
  beam(tv,'tvShell',0x101117,-6,70.6,14.65,29,3.7,.42)
  for(let i=0;i<3;i++)beam(tv,'tvTrim',0xafa89e,10+i*2.1,70.6,14.7,1.2,1.1,.46)
}

function handset(a,tv,top){
  const remote=group(tv,39,top+1.32,8)
  remote.rotation.y=-.32
  a.shade(remote,0,.1,14,46,-1.19)
  a.piece(remote,eased(6.4,2.62,23,1),'tvShell',0x25262a,0,0,0,1,1,1)
  for(const x of [-1.8,0,1.8])for(const z of [-6.6,-4.7,-2.8,5.6,7.3])
    a.beam(remote,'tvTrim',0x888984,x,1.42,z,1.2,.36,.94)
  a.oval(remote,'tvShell',0x9b3630,-1.6,1.41,-8.6,.8,.33,.8)
  a.oval(remote,'tvTrim',0x8d9096,0,1.32,1.25,2.18,.38,2.18)
  a.oval(remote,'tvShell',0x242629,0,1.59,1.25,1.22,.27,1.22)
}

// A first-generation flat panel with a central swivel plinth, inset
// display, speaker slots and tactile keys along the lower edge.
function receiver(a,tv,h,top){
  const {piece,beam,oval}=a
  const graphite=0x22252a,silver=0x959798
  const plinth=new T.LatheGeometry([[0,0],[21,0],[22,.5],[22,1.35],[20.8,2.22],[14,2.7],[0,2.82]]
    .map(([x,y])=>new T.Vector2(x,y)),48)
  a.shade(tv,1,4,91,48,top+.13)
  a.shade(tv,1,5,68,36,top+.15)
  piece(tv,plinth,'tvShell',graphite,1,top,4,1,1,.56)
  piece(tv,plinth,'tvTrim',0x777879,1,top+.62,4,1.008,.48,.566)
  beam(tv,'tvShell',0x26282a,1,top+8,2,15,12,6)
  beam(tv,'tvTrim',0x64666a,1,top+7,5.1,13.4,10,.47)
  beam(tv,'tvTrim',0x999c9f,1,top+3.22,5.42,14.2,.43,.65)
  const plate=(w,height,d,r,color,y,z,kind='tvShell')=>
    piece(tv,eased(w,height,d,r),kind,color,1,y,z,1,1,1)
  plate(82,47,8,2.9,0x303137,h-.6,1)
  plate(94.8,57.9,5.7,1.88,0x343539,h-.83,6.35)
  plate(94.45,57.56,2.34,1.06,silver,h-.83,8.77,'tvTrim')
  plate(93.7,56.8,1.94,.89,graphite,h-.83,9.35)
  for(let i=-11;i<=11;i++)beam(tv,'tvShell',0x131317,1+2.9*i,h+23.05,1,1.43,.38,2)
  // A narrow black reveal separates the glass from the brushed border.
  beam(tv,'tvShell',0x0a0c11,1,h,10.27,89.7,51.2,.6)
  piece(tv,new T.PlaneGeometry(88,49.5),'tvPanel',0xffffff,1,h,10.61,1,1,1)
  const bar=h-27.08
  beam(tv,'tvTrim',0x545861,1,bar,10.41,92.3,2.98,.46)
  for(const side of [-1,1]){
    for(const dy of [-.46,.46])
      beam(tv,'tvShell',0x101216,1+side*25,bar+dy,10.72,31,.38,.24)
  }
  beam(tv,'tvTrim',0xb4b2a9,1,bar,10.81,6,.81,.29)
  for(let i=0;i<5;i++)beam(tv,'tvShell',0x43444b,25+i*3,h-29.42,8.9,2.3,.88,1.41)
  oval(tv,'tvShell',0x080b10,44,bar,10.72,1.68,1.04,.48)
  oval(tv,'tvPilot',0xffffff,44.4,bar,11.17,.61,.53,.27)
}

export function parlourTV(a){
  const tv=ground(a.scene,...television.base)
  tv.name='ParlourTV'
  tv.rotation.y=television.yaw
  a.surfaces.tvShell=new T.MeshStandardMaterial({roughness:.43,metalness:.11})
  a.surfaces.tvTrim=new T.MeshStandardMaterial({roughness:.32,metalness:.46})
  const update=display(a.surfaces)
  const h=television.height,top=h-42
  // Leave the projecting bookcase cornice clear. Size the 32-inch set
  // about its foot so the pedestal stays seated and the picture clickable.
  const cabinet=group(tv,2.6,0,0)
  cabinet.scale.x=.96
  consoleTable(a,cabinet,top)
  const size=.915
  const panel=group(tv,1.85,top*(1-size),0)
  panel.scale.setScalar(size)
  receiver(a,panel,h,top)
  handset(a,tv,top)
  return update
}
