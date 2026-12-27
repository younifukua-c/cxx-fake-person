import * as T from '/three/three.module.js'
import {ground,depth,group} from './estate-craft.js'
import {wallHeight,roofLift} from '../core/home-scale.js'
import {timberForms,finishSurface} from './estate-surfaces.js'
import {chimney} from './estate-brickwork.js'
import {entrance,entryReturnSpan} from './entry-bay.js'
import {slateRoof} from './estate-slate.js'
import {wallIvy} from './estate-ivy.js'
import {casement,dormer,ivory,green,sill,lintel} from './estate-casement.js'
import {homeWindows} from '../core/home-windows.js'
import {noise} from './garden-craft.js'

const sides=[-1,1],brass=0xb48249
const peak=551,half=177,rise=104
const south=Object.values(homeWindows).filter(w=>w.facade)
const windows=south.map(({x,width,count})=>[x,width,count])

// Keep the timber gable, window recesses and both side extensions on the
// same local axes. Only the caller decides when to cut this wall away.
export function facade(a){
  const root=ground(a.scene,150,938)
  root.name='FarmhouseFront'
  root.rotation.y=Math.atan2(209/depth,1086)
  const length=Math.hypot(1086,209/depth)
  const {beam,piece,surfaces}=a,rng=noise(241),painted=timberForms(true)
  surfaces.clapboard=finishSurface('paint')
  surfaces.clapboard.normalScale.setScalar(.34)
  surfaces.clapboard.roughness=.78
  // Opaque paint with the grain showing through, including on the return.
  surfaces.clapboard.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
      vec3 wood=texture2D(map,vMapUv).rgb;
      diffuseColor.rgb*=mix(min(wood,vec3(.22,.15,.11)),vec3(.151,.10,.071),.53);
    `)
  }
  // The paint covers the brown albedo, but preserves scanned grain and wear.
  surfaces.enamel=finishSurface('paint')
  surfaces.enamel.normalScale.setScalar(.19)
  surfaces.enamel.roughness=.71
  surfaces.enamel.color.setRGB(1.22,1.19,1.12)
  surfaces.enamel.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
      float wornWood = dot(texture2D(map,vMapUv).rgb,vec3(.28,.61,.11));
      diffuseColor.rgb *= .79+min(wornWood*2.5,.48);
    `)
  }
  surfaces.casement=surfaces.windowGlass.clone()
  surfaces.casement.setValues({name:'FarmhouseGlass',transparent:true,depthWrite:false,
    opacity:.76,color:0x729aaa,emissive:0x435966,roughness:.13})
  surfaces.muslin=surfaces.linen.clone()
  surfaces.muslin.setValues({color:0xffe3bc,emissive:0x814420,emissiveMap:surfaces.linen.map})
  surfaces.fieldstone=surfaces.stone.clone()
  surfaces.fieldstone.normalScale.setScalar(.88)
  const blocks=Array.from({length:4},()=>{
    const g=new T.BoxGeometry(1,1,1,3,3,3)
    const {position,uv}=g.attributes
    const offset=rng()
    for(let i=0;i<position.count;i++){
      const v=new T.Vector3().fromBufferAttribute(position,i)
      const base=v.clone().clampScalar(-1/6,1/6)
      const n=v.sub(base).normalize()
      const lift=Math.sin(base.x*27+base.y*45+offset*91)*.023
      base.multiplyScalar(2.4).addScaledVector(n,.10+lift)
      position.setXYZ(i,base.x,base.y,base.z)
      uv.setXY(i,offset+uv.getX(i)*.22,offset+uv.getY(i)*.12)
    }
    g.computeVertexNormals()
    return g
  })
  const boards=parent=>(color,x,y,z,w,h,d,rx=0,rz=0,kind='enamel')=>{
    piece(parent,painted(w,h,d,Math.floor(rng()*7)),kind,color,x,y,z,w,h,d,rx,0,rz)
  }
  const board=boards(root)
  const stone=(lo,hi,y,h,row,z)=>{
    const colors=[0xa49179,0x907d69,0x73685d,0x97866c,0x928371,0x7c7060]
    for(let u=lo;u<hi;){
      let w=25+rng()*28
      if(u===lo&&row%2)w*=.58
      if(u+w>hi-16)w=hi-u
      piece(root,blocks[Math.floor(rng()*blocks.length)],'fieldstone',colors[Math.floor(rng()*colors.length)],
        u+w/2,y,z+rng()*1.45,w-.35,h-.15,12+rng()*2,0,0,(rng()-.5)*.043)
      u+=w
    }
  }
  // Leave openings all the way through the wall and its inside lining.
  const bays=[[0,peak-half,windows[0]],[peak-half,peak+half,windows[1]],[peak+half,length,windows[2]]]
  for(const [left,right,[cx,w]] of bays){
    const span=(lo,hi,bottom,top)=>{
      beam(root,'matte',0x39271d,(lo+hi)/2,(bottom+top)/2,4,hi-lo,top-bottom,14)
      const rows=Math.round((top-bottom)/14),step=(top-bottom)/rows
      for(let i=0;i<rows;i++){
        const y=bottom+(i+.5)*step
        for(let u=lo;u<hi;){
          let width=126+rng()*156
          if(u+width>hi-58)width=hi-u
          const sheltered=1-.43*Math.exp((y-wallHeight)/26)-.29*Math.exp((32-y)/24)
          const color=new T.Color(0x97a7a7).multiplyScalar(sheltered*(.91+.13*rng()))
          board(color,u+width/2,y,13,width-.37,step+.81,3.9,-.154,0,'clapboard')
          beam(root,'matte',0x44473e,u+width/2,y-step*.5,15.6,width-.5,.48,.45)
          u+=width
        }
      }
    }
    span(left,right,32,sill)
    span(left,cx-w/2,sill,lintel)
    span(cx+w/2,right,sill,lintel)
    span(left,right,lintel,wallHeight)
  }
  westReturn(a,root,painted,blocks)
  for(let row=0;row<3;row++)stone(0,length,row*18-13,18,row,25)
  const step=rise/8
  for(let i=0;i<8;i++){
    const y=wallHeight+step*(i+.5),w=2*half*(1-i/8)
    board(i%3?0x879696:0x8b9999,peak,y,13,w,step+.85,4,-.154,0,'clapboard')
    beam(root,'matte',0x40332a,peak,y,5,w,step,12)
  }
  chimney(a,root,peak)
  board(0xdcd0b4,length/2,36,25,length,9,21)
  for(const x of [4,peak-half,peak+half,length-4]){
    board(0xded5b9,x,(wallHeight+32)/2,18,12,wallHeight-32,11)
    for(const y of [47,149,wallHeight-36])beam(root,'iron',0x604634,x,y,24,2.3,2.3,1)
  }
  for(const window of south)casement(a,root,board,window,rng)
  porchLight(a,root,length-66)
  wallIvy(a,root,windows,lintel)
  const attic=group(root,0,roofLift,0)
  roof(a,attic,boards(attic),length)
  entryReturn(a,root,boards)
  dormer(a,attic,boards(attic))
  return root
}

// The door, jambs and handle are supplied by porchDoor on the same plane.
function entryReturn({beam},p,boards){
  const {x,z,yaw,half}=entrance
  const face=group(p,x,0,z)
  face.name='Entrance siding'
  face.rotation.y=yaw
  const board=boards(face),cx=1340-x
  for(const side of [-1,1]){
    const span=entryReturnSpan(side),{edge,length:run}=span,mid=run/2
    const wall=group(p,span.x,0,span.z)
    wall.rotation.y=span.yaw
    beam(wall,'matte',0x676357,0,140,mid,14,306,run)
    beam(wall,'enamel',ivory,0,284,mid,20,15,run)
    for(let j=0;j<21;j++)
      beam(wall,'clapboard',0x8c9999,side*8,7+14*j,mid,4,14,run)
    const w=Math.abs(edge)-half,u=edge-side*w/2
    beam(face,'matte',0x49493c,u,140,-6,w,316,14)
    for(let j=0;j<19;j++)board(0x89999b,u,40+14*j,2,w,14.7,4,-.16,0,'clapboard')
    for(const y of [-10,6,22])beam(face,'stone',0x908171,u,y,2,w,16,16)
    for(const a of [edge,side*half])board(ivory,a,149,6,11,292,13)
    board(0xcbb99d,u,33,7,w,9,14)
  }
  board(ivory,cx,292,1,421,12,22)
  for(let i=0;i<8;i++){
    const y=303+12*i
    board(0x798788,cx,y,1,2*(402-y-6.5)*226/107,12.5,5,-.14,0,'clapboard')
  }
}

// Close the west end down to the stone plinth. Its far end runs into the
// existing side wall of the parlour. It shares the front's cutaway switch.
function westReturn({piece,beam},p,painted,blocks){
  const yaw=-Math.PI/2
  const length=345
  beam(p,'matte',0x433f32,9,(wallHeight-26)/2,-length/2,14,wallHeight+16,length)
  const rows=Math.round((wallHeight-32)/13.6),step=(wallHeight-32)/rows
  for(let i=0;i<rows;i++){
    const y=32+(i+.5)*step
    const tint=new T.Color(0x92a1a3).multiplyScalar(1-.35*Math.exp((y-wallHeight)/38))
    piece(p,painted(length,14,4,i),'clapboard',tint,1,y,-length/2,length,14.1,4,-.154,yaw)
    beam(p,'matte',0x505653,-1.45,y-6.6,-length/2,.6,.62,length)
  }
  for(let j=0;j<3;j++)for(let i=0;i<9;i++){
    const z=(i+.5)*length/9
    piece(p,blocks[(i+j)%4],'fieldstone',0x837565,1,j*18-13,-z,length/9-.4,18,10,0,yaw)
  }
  for(const y of [36,wallHeight-16])beam(p,'enamel',ivory,-5,y,-length/2,17,10,length+22)
  for(const z of [3,175,length-8])beam(p,'enamel',ivory,-4,131+roofLift/2,-z,7,196+roofLift,15)
}

function porchLight(a,p,x){
  const {beam,rod,glow,piece}=a
  const iron=0x463629
  beam(p,'iron',iron,x,151,18,13,41,5)
  rod(p,'iron',iron,[x,165,18],[x,165,47],3.5)
  rod(p,'iron',brass,[x,148,18],[x,164,40],2.8)
  rod(p,'iron',iron,[x,152,44],[x,166,44],3)
  for(const y of [118,148]){
    beam(p,'iron',iron,x,y,44,24,4,24)
    beam(p,'iron',brass,x,y+2,44,22,1.5,22)
  }
  piece(p,new T.CylinderGeometry(4,19,9,4),'iron',iron,x,155,44,1,1,1,0,Math.PI/4)
  beam(p,'bulb',0xffdd97,x,133,44,18,27,18)
  for(const s of sides)for(const t of sides)
    rod(p,'iron',iron,[x+s*9,118,44+t*9],[x+s*9,149,44+t*9],2.4)
  glow(p,x,133,58,182,0xff7c28,.53)
  glow(p,x,133,58,64,0xffca71,.85)
}

function roof(a,p,board,length){
  const {beam,piece,rod}=a
  const slope=rise/half,angle=Math.atan(slope)
  slateRoof(a,p,length,peak)
  // Round attic vent with a dark opening, timber slats and a drip ring.
  beam(p,'matte',0x382b22,peak,252,7,61,62,4)
  piece(p,new T.CircleGeometry(24,32),'matte',0x241b15,peak,252,22,1,1,1)
  piece(p,new T.TorusGeometry(24,3,8,32),'enamel',ivory,peak,252,24,1,1,1)
  for(let y=-18;y<=18;y+=6)board(green,peak,252+y,24,2*Math.sqrt(22*22-y*y),4,3,-.5)
  const metal=0x485048
  for(const s of sides){
    const end=s<0?0:length,inner=peak+s*half
    const w=Math.abs(end-inner)+29,mid=(end+inner)/2
    board(ivory,mid,222,52,w,11,8)
    board(ivory,peak+s*95,280,62,225,12,10,0,-s*angle)
    board(0x938569,peak+s*95,274,57,224,4,6,0,-s*angle)
    const x=end-s*21
    rod(p,'iron',metal,[mid-w/2,220,58],[mid+w/2,220,58],8)
    rod(p,'iron',0x897e68,[mid-w/2,224,61],[mid+w/2,224,61],1.8)
    for(let k=0;k<6;k++){
      const u=mid+(k-2.5)*w/6
      board(0x9e9375,u,216,35,6,8,35)
      rod(p,'iron',metal,[u,214,49],[u,222,62],2)
    }
    const path=[[x,220,58],[x,210,58],[x,196,30],[x,22-roofLift,30],[x,3-roofLift,52],[x,-roofLift,62]]
    for(let i=1;i<path.length;i++)rod(p,'iron',metal,path[i-1],path[i],8)
    for(const y of [58-roofLift,164-roofLift/2,193]){
      rod(p,'iron',0x726d56,[x,y-2,30],[x,y+2,30],9.5)
      beam(p,'iron',metal,x,y,23,4,4,10)
    }
  }
}
