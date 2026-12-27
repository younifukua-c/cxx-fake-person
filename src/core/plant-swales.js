import {atBarn,atPen,farmTrees,siloBase} from './estate-layout.js'
import {groundRise} from './terrain.js'
import {depth} from './country-space.js'
import {trailHeight} from './valley-space.js'
import {plantNoise} from './plant-sites.js'
import {pathAt} from './yard-tracks.js'
import {doorLocal,porchEntry} from './door-space.js'

const vertical=Math.sqrt(1-depth*depth)
// Measured bounds of public/art/estate/grass.json, in scan order.
const heights=[.138,.174,.284,.231,.081,.110,.045,.044]
const spreads=[.105,.113,.084,.086,.028,.051,.054,.052]
export function scan(place,id,shape,x,y,size,yaw,tint,h=0,width=1){
  const height=Math.max(4,heights[shape]*size-3)
  const radius=Math.max(5,spreads[shape]*size)
  place({id,x,y,height,radius,species:'丛生野草'},shape,size,yaw,tint,h,width)
}

// The fourth value retains the original patch ID when plants are moved
// outside the well paving. Keep both the scan order and the old save keys.
export const islands=[[277,428,93],[313,413,62],[607,359,63],[171,562,64],[53,527,48],
    [548,202,38,620],[750,162,32,726],[814,319,60,766],[1045,170,71],[1145,416,42],[1213,638,52],
    [479,788,58],[100,668,44],[854,799,77],[756,697,51],[1425,474,43]]

export function vergeGrass(place){
  const rng=plantNoise(154)
  for(const [x,y,w,id=x] of islands)for(let i=0;i<16;i++){
    const size=73+rng()*87,u=rng()*6,r=w*(.3+rng()*.42)
    let px=x+Math.sin(u)*r,py=y+Math.cos(u)*r*depth
    // The yard surface is 21 units below the entry floor. Move root and
    // hit together to the outside of the sill, retaining the plant ID.
    const [along,out]=doorLocal('yard','front',px,py-21*vertical)
    if(Math.abs(along)<244&&out<24&&out> -300){
      const offset=30-out+Math.abs(Math.sin(u))*23
      px+=Math.sin(porchEntry.yaw)*offset
      py+=Math.cos(porchEntry.yaw)*offset*depth
    }
    scan(place,'edge:'+id+':'+i,i%8,px,py,
      size,rng()*6,i%3?0xd4e4ab:0xffe0a2)
  }
}

function pasture(){
  const patches=[[1025,91,160],[1211,111,96],[1455,41,94],[1867,-63,147],
    [1983,34,89],[2107,377,76],[2460,428,134],[2632,356,79],[3130,397,140],
    [3650,405,94],[4020,434,148],[4640,214,177],[4570,-502,242],[4163,-325,163],
    [4446,-41,121],[3937,-101,122],[4710,34,116],[...atBarn(474,-225),92],
    [...atBarn(-510,32),90],[...atPen(-295,25),76],[...atPen(265,-43),61]]
  for(const {x,y,scale} of farmTrees){
    patches.push([x,y,183*scale])
  }
  for(let i=0;i<6;i++){
    const theta=i*1.046
    patches.push([siloBase[0]+Math.sin(theta)*210,siloBase[1]+Math.cos(theta)*210*depth,75])
  }
  return patches
}
const patches=pasture()
export function meadowGrass(place,sedge){
  const rng=plantNoise(6193),seed=plantNoise(6201)
  for(const [i,[x,y,r]] of patches.entries()){
    for(let j=0;j<16;j++){
      const a=rng()*6.283,d=r*Math.sqrt(rng())
      const height=(22+rng()*32)*(1-.33*d/r)
      sedge({id:'sedge:'+i+':'+j,x:x+Math.sin(a)*d,y:y+Math.cos(a)*d*depth,
        height,radius:height*.55,species:'莎草'})
    }
    for(let k=0;k<8;k++){
      const theta=seed()*6.283,d=r*Math.sqrt(seed())
      const size=(91+seed()*118)*(1-.4*d/r)
      scan(place,'pasture:'+i+':'+k,k,x+Math.sin(theta)*d,y+Math.cos(theta)*d*depth,
        size,theta,k%3?0xe4e1a3:0xffd58e)
    }
  }
}

const shaded=[0xa4b471,0xbec782,0xc6b973,0xa5ad78]
const clearing=[0xd1c987,0xf3d186,0xcbbb74,0xd9df9d]

// Treat the foot of a tree as a windbreak. Sweeps trail off the sheltered
// side in gaps of different lengths, leaving the root flare open.
export function drift(tree,place){
  const rng=plantNoise(Math.imul(tree.x,27457)^Math.imul(tree.y,81623)^77539)
  const close=tree.x<5000&&tree.x> -1900&&tree.y> -1150&&tree.y<1700
  const count=2+Math.floor(rng()*(close?7:4))+(tree.stump?2:0)
  const dark=tree.kind==='pine'||tree.kind==='cedar'
  const palette=dark&&!tree.stump?shaded:clearing
  const yaw=.76*Math.sin(tree.x*.007+tree.y*.003)+rng()*2.2
  const dx=Math.sin(yaw),dz=Math.cos(yaw)
  const offset=tree.radius+15+rng()*21
  const height=(.74+rng()*.54)*(tree.stump?1.2:dark?.88:1)
  const hero=rng()<(close?.25:.055)
  for(let j=0;j<count;j++){
    const t=j/count,along=t*(64+rng()*58)+offset
    const cross=(rng()-.5)*(35+42*t)+18*Math.sin(4.6*t)
    const x=tree.x+dx*along+dz*cross
    const y=tree.y+depth*(dz*along-dx*cross)
    if(x> -132&&x<585&&y>463&&y<966)continue
    if(x>1650&&Math.abs(y-trailHeight(x))<108)continue
    const h=groundRise(x,y),z=(y+vertical*h)/depth
    if(pathAt(x,z)>.08)continue
    const tall=hero&&j===1
    const shape=tall?2+Math.floor(2*rng()):4+Math.floor(4*rng())
    const size=(tall?119:225)*height*(.82+rng()*.44)*(1-.29*t)
    const tint=palette[Math.floor(rng()*palette.length)]
    scan(place,'grass:'+tree.id+':'+j,shape,x,y,size,rng()*6.28,tint,h,1.16)
  }
}
