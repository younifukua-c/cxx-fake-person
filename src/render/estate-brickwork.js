import * as T from '/three/three.module.js'
import {scan,surface} from './estate-surfaces.js'
import {wallHeight,roofLift} from '../core/home-scale.js'

// Brick Wall 006 covers three metres. Keep the bond continuous above
// and around the opening, and sample every channel in that same space.
const wallSpan=375
export function brickGable(a,p,centre,half,rise,width,sill,lintel){
  const brick=surface('oldbrick',{prop:true,tint:0xeaafb0,normal:1.04,rough:1.04})
  brick.name='Fired brick and mortar'
  brick.displacementMap=scan('/art/estate/oldbrick-disp.webp')
  brick.displacementMap.wrapS=brick.displacementMap.wrapT=T.RepeatWrapping
  brick.displacementScale=2.3
  brick.displacementBias=-1.15
  brick.aoMapIntensity=1.18
  brick.vertexColors=true
  const xyz=[],uv=[],rgb=[],index=[]
  const left=centre-half,right=centre+half,opening=centre-width/2,end=centre+width/2
  // Construct strips on matching vertical intervals. All boundaries of
  // the rectangular window are open and finished with deep jambs.
  function panel(x0,x1,bottom,top,gable=false){
    const n=Math.ceil((x1-x0)/2.7),m=Math.ceil((top-bottom)/2.7)
    for(let j=0;j<=m;j++){
      const y=T.MathUtils.lerp(bottom,top,j/m)
      for(let i=0;i<=n;i++){
        const x=centre+(T.MathUtils.lerp(x0,x1,i/n)-centre)*(gable?1-j/m:1)
        const corner=Math.min(x-left,right-x)
        const drip=wallHeight+rise*(1-Math.abs(x-centre)/half)-y
        const wet=Math.max(0,1-(y-32)/(23+4*Math.sin(x*.18)+3*Math.cos(x*.55)))
        const occlusion=1-.28*Math.exp(-corner/8)-.52*Math.exp(-drip/17)-.27*wet
        rgb.push(occlusion,occlusion,occlusion*(1+.06*wet))
        const k=xyz.length/3
        xyz.push(x,y,18.6)
        uv.push((x-left+5)/wallSpan,(y-32)/wallSpan)
        if(i&&j)index.push(k-n-2,k-n-1,k,k-n-2,k,k-1)
      }
    }
  }
  for(const [x0,x1] of [[left,opening],[opening,end],[end,right]]){
    panel(x0,x1,32,sill)
    if(x0!==opening)panel(x0,x1,sill,lintel)
    panel(x0,x1,lintel,wallHeight)
    panel(x0,x1,wallHeight,wallHeight+rise,true)
  }
  const geometry=new T.BufferGeometry()
  for(const [key,data,n] of [['position',xyz,3],['uv',uv,2],['color',rgb,3]])
    geometry.setAttribute(key,new T.Float32BufferAttribute(data,n))
  geometry.setIndex(index)
  geometry.computeVertexNormals()
  const wall=new T.Mesh(geometry,brick)
  wall.receiveShadow=wall.castShadow=true
  wall.name='Parlour brickwork'
  p.add(wall)
  // Dressed stone drip, lintel and key over the double window.
  const {beam}=a
  beam(p,'stone',0xdac9ad,centre,sill-6,21,width+33,8,34)
  beam(p,'stone',0xdac9ad,centre,lintel+12,16,width+30,13,24)
  beam(p,'stone',0xf3e5c6,centre,lintel+14,22,17,20,18)
  for(const s of [-1,1])beam(p,'stone',0xe5d6bb,centre+s*(width/2+7),lintel+12,21,12,14,16)
  // A small corbelled chimney with continuous courses across its four faces.
  const stack=new T.Group()
  stack.position.y=roofLift
  p.add(stack)
  const body=new T.BoxGeometry(66,185,53,8,18,7)
  const {position,normal,uv:coords}=body.attributes
  for(let i=0;i<position.count;i++){
    const x=position.getX(i),y=position.getY(i),z=position.getZ(i)
    const u=normal.getX(i)?z:x
    coords.setXY(i,.46+u/wallSpan,.43+y/wallSpan)
  }
  const flue=brick.clone()
  flue.vertexColors=false
  flue.displacementMap=null
  const shaft=new T.Mesh(body,flue)
  shaft.name='Chimney stack'
  shaft.castShadow=shaft.receiveShadow=true
  const x=centre+359,z=-193
  shaft.position.set(x,399,z)
  stack.add(shaft)
  for(const [y,w,h] of [[473,72,5],[482,76,6],[492,81,8]])
    beam(stack,'stone',0x95806b,x,y,z,w,h,w-12)
  for(const t of [-1,1]){
    a.rod(stack,'iron',0x765042,[x+t*16,495,z],[x+t*16,517,z],21)
    a.rod(stack,'iron',0x8a5b46,[x+t*16,512,z],[x+t*16,519,z],25)
    a.rod(stack,'matte',0x171514,[x+t*16,518,z],[x+t*16,519.4,z],18)
  }
}
