import {depth} from './country-space.js'
import {trailHeight,riverX} from './valley-space.js'
import {altitude,trailGrid,elevation,valley,ridgeGrid} from './terrain.js'
import {plantNoise} from './plant-sites.js'
import {scan} from './plant-swales.js'

const {sin,cos}=Math,vertical=Math.sqrt(1-depth*depth)
function smoothstep(v,a,b){
  const k=Math.max(0,Math.min(1,(v-a)/(b-a)))
  return k*k*(3-2*k)
}
const away=x=>smoothstep(Math.abs(x-2690),260,780)
export const bend=x=>859+29*sin((x-2000)/270)+9*cos(x*.012)-away(x)*(94+77*cos((x-1890)*.006))
export const width=x=>89+8*sin(x*.021)+4*cos(x*.034)+away(x)*(11+21*sin(x*.009))
export const bed=(x,y)=>{
  const reach=smoothstep(x,1680,1940)
  const d=width(x)*Math.sqrt(reach)-Math.abs(y-bend(x))
  if(x<1680)return -3
  const bank=-3+smoothstep(d,-68,-5)*7-smoothstep(d,-5,26)*37
  // Leave a deep pocket between the two arms of the landing. Its edge
  // falls under the solid planks, never beneath the standing position.
  const pocket=(1-smoothstep(Math.abs(x-2508),35,65))*
    smoothstep(y,914,938)*(1-smoothstep(y,981,995))
  const run=(1-smoothstep(Math.abs(x-2852),58,105))*
    smoothstep(y,871,905)*(1-smoothstep(y,936,949))
  return (1-pocket)*bank-44*pocket-run*13
}

function banks(){
  const rng=plantNoise(173)
  const spots=[]
  // Upstream the channel narrows to a spring in the moss-covered boulders.
  for(let i=0;i<23;i++){
    const x=1710+rng()*147
    const y=bend(x)+(rng()-.5)*136
    spots.push([x,y,45+rng()*59])
  }
  for(let i=0;i<117;i++){
    const x=1810+rng()*2850,s=i%2?1:-1
    if(Math.abs(x-3100)<130||s===1&&x>2390&&x<2910)continue
    const y=bend(x)+s*(width(x)+rng()*50-27)
    spots.push([x,y,rng()*34+14])
  }
  return spots
}
export const bankSpots=banks()
export function riparianSedges(place){
  function tuft(id,x,y,h,height,spread=1){
    place({id,x:riverX(x),y:y-h*vertical,height,radius:.53*height*spread,species:'溪岸莎草'},x,y,h,spread)
  }
  const cluster=plantNoise(1834)
  for(let i=0;i<156;i++){
    const side=i%2?1:-1
    const center=1770+cluster()*2800
    if(Math.abs(center-3100)<145||side>0&&center>2380&&center<2960)continue
    const verge=cluster()*74
    for(let j=0;j<11;j++){
      const x=center+cluster()*109-55
      const y=bend(x)+side*(width(x)+verge+cluster()*48)
      if(side>0&&y>980||side<0&&y<698&&x>2800)continue
      tuft('bank:'+i+':'+j,x,y,bed(x,y),15+cluster()**2*58,.72+cluster()*.39)
    }
  }
  for(let i=0;i<81;i++){
    const x=1730+cluster()*2730,y=1390+cluster()*152+68*cos(x*.004)
    for(let k=0;k<8;k++)tuft('reed:'+i+':'+k,x+cluster()*108,y+cluster()*37,-3,17+cluster()*49)
  }
}
export function riparianGrass(place){
  const r=plantNoise(7113)
  for(const [j,[x,y]] of bankSpots.entries())for(let i=0;i<3;i++){
    const n=r()*174+113
    const u=x+r()*64-32,v=y+depth*(r()*64-32)
    scan(place,'spring:'+j+':'+i,i,riverX(u),v,n,r()*6,i?0xb4c589:0xe1b45e,-3)
  }
  const rng=plantNoise(32005)
  for(let i=0;i<212;i++){
    const x=1720+rng()*2720
    const y=1390+rng()*325+74*sin(x*.005)
    if(x>1910&&x<2450&&y<1390)continue
    const a=rng()
    scan(place,'river:'+i,Math.floor(a*8),riverX(x),y,84+140*a,a*6.28,a<.44?0xc2a469:0x98ab70,-1)
  }
}

export const trailSections=14

// The original ridge ground started at this point of its placement stream.
// Keep it independent from future changes in blade and branch geometry.
export function ridgePlants(grass,log,stone){
  const r=plantNoise(3011701515),tau=2*Math.PI
  for(let i=0;i<215;i++){
    const x=ridgeGrid.west+85+2950*r(),z=(r()*786-191)/depth
    if(Math.abs(x-valley(z*depth))<145)continue
    if(i%9===0){
      const angle=tau*r(),radius=8+8*r(),length=118+97*r()
      const branches=Array.from({length:3},()=>[21+r()*22,16+r()*27])
      log?.(x,z,angle,radius,length,branches)
    }
    if(i%3===0)for(let j=0;j<4;j++){
      const u=x+65*r(),v=z+57*r(),s=8+r()*26,yaw=tau*r()
      stone?.(u,v,s,yaw)
    }
    for(let j=0;j<7;j++){
      const u=x+136*r()-68,v=z+115*r()-58,s=13+r()*26,yaw=r()*tau
      const h=elevation(u,v*depth)
      const shrub=j<2?[r()*tau,r(),r(),r(),r(),r()]:null
      grass({id:'ridge:'+i+':'+j,x:riverX(u),y:v*depth-h*vertical,height:s,radius:s*.73,species:'山坡野草'},
        i,u,v,h,s,yaw,shrub)
    }
  }
}

export function trailSedges(place){
  const {west,east}=trailGrid
  const length=(east-west)/trailSections
  const shrubs=plantNoise(9006)
  for(let strip=0;strip<trailSections;strip++){
    const start=west+strip*length
    for(let n=0;n<24;n++){
      const center=start+shrubs()*length,side=shrubs()<.5?-1:1
      const offset=55+shrubs()**2*183
      for(let j=0;j<5;j++){
        const x=center+shrubs()*86-43
        const y=trailHeight(x)+side*(offset+shrubs()*38)
        const h=altitude(x,y),height=14+shrubs()*32
        place({id:'trail:'+strip+':'+n+':'+j,x,y:y-vertical*h,height,radius:height*.58,species:'林道莎草'},strip,y,h)
      }
    }
  }
}
