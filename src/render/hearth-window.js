import * as T from '/three/three.module.js'
import {oakWork,panelling} from './hearth-joinery.js'
import {hangCurtains,kitchenBlind} from './hearth-curtains.js'
import {doubleHung} from './window-sash.js'
import {fitWindow} from './window-motion.js'
import {insideGlass} from './hearth-glass.js'
import {group} from './estate-craft.js'
import {surface} from './estate-surfaces.js'
import {noise} from './garden-craft.js'
import {lampTable} from './hearth-lamp.js'

const walnut=0x704126,edge=0xa56d45,dark=0x47291a
const sides=[-1,1]

// A small pressed stoneware pot, saucer and individual cuttings. Stem
// anchors and shadows are measured from the top plane of the sill.
function cuttings({piece,rod,shade,surfaces},parent,x,h,z){
  const pot=group(parent,x,h,z)
  const form=new T.LatheGeometry([[0,0],[9.1,0],[9.83,.42],[10,1.7],[9.4,2.04],[8.9,1.3],
    [6.21,1.3],[8.3,11.4],[8.9,11.8],[8.97,13.5],[7.72,13.62],[7.5,12.9],[0,12.9]]
    .map(v=>new T.Vector2(...v)),36)
  shade(pot,0,0,53,27,.12)
  shade(pot,0,.2,34,24,.14)
  piece(pot,form,'glaze',0x71837a,0,0,0,1,1,1,0,Math.PI)
  const hoop=new T.TorusGeometry(8.86,.28,6,40)
  for(const y of [11.94,13.33])piece(pot,hoop,'glaze',0xd2bc92,0,y,0,1,1,1,Math.PI/2)
  surfaces.potSoil=surface('duff',{rough:1,normal:.69})
  piece(pot,new T.CylinderGeometry(7.48,7.48,.22,36),'potSoil',0xb19679,0,12.94,0,1,1,1)
  // Sample the long leaf island of shrub_02_b at the midrib. The leaf
  // itself is a folded mesh so the edge holds up against the window.
  surfaces.potLeaves=surface('shrub',{prop:true,normal:.43,rough:.84,leaves:true})
  surfaces.potLeaves.color.setRGB(2.26,2.52,1.7)
  surfaces.potLeaves.metalness=0
  // Keep the sample inside the actual leaf, especially at the petiole.
  // Each station is [left edge, vein, right edge, image row] in atlas pixels.
  const blade=[[270,270,270,855],[259,267,275,829],[232,263,288,789],[211,258,301,729],
    [194,254,305,670],[182,250,299,600],[183,247,287,538],[194,245,279,470],
    [214,244,263,405],[233,244,248,351],[244,244,244,316]]
  const leaf=new T.PlaneGeometry(1,1,8,blade.length-1)
  const {position:pos,uv}=leaf.attributes
  for(let i=0;i<pos.count;i++){
    const t=pos.getY(i)+.5,u=pos.getX(i)
    const v=Math.sin(t*Math.PI)**.77
    const [left,vein,right,y]=blade[Math.round(t*(blade.length-1))]
    uv.setXY(i,(vein+u*1.89*(u<0?vein-left:right-vein))/1024,1-y/1024)
    pos.setXYZ(i,u*v*.44,t,v*(Math.abs(u)*.23-.12)+.26*t*t+.03*u*t)
  }
  leaf.computeVertexNormals()
  const rng=noise(782),greens=[0xa1c585,0xd4d487,0xebedab,0xb4d8ac]
  for(let j=0;j<8;j++){
    const theta=j*2.4,r=6+rng()*7
    const px=Math.sin(theta)*r,pz=Math.cos(theta)*r,dy=8+rng()*14
    let from=[px*.17,13,pz*.14]
    for(let k=1;k<=4;k++){
      const t=k/4,at=[px*t,13+dy*t,pz*t*.41]
      rod(pot,'matte',0x576132,from,at,.62-.08*k)
      const yaw=theta+k*2.85
      const size=Math.min(10+rng()*6,z+at[2]-4)
      piece(pot,leaf,'potLeaves',greens[(j+k)%4],...at,size,size,size,.61+rng()*1.18,yaw,.34*(rng()-.5))
      from=at
    }
  }
}

// Sash, sill, shade and the light opening share one wall-local frame.
export function hearthWindow(a,p,window){
  const {id,x,low,high,width:w}=window
  const {rail,finish}=oakWork(a,p,1061)
  const y=(low+high)/2,h=high-low
  const lower=doubleHung(a,p,window)
  const shade=insideGlass(a,lower.parent,0,y,w,h)
  const kitchen=id==='kitchenWindow'
  if(id==='familyWindow'){
    panelling(rail,x,low,w)
    // Keep the original reading table and its saved light position.
    lampTable(a,p,57,60)
    rail(x-34,low-1.2,44,45,3.6,42,walnut)
    cuttings(a,p,x-34,low+.61,54)
  }else if(!kitchen)rail(x,low-2,7,w+18,4,24,edge)
  for(const side of sides){
    const jamb=x+side*w/2
    rail(jamb,y,1,8,h+8,16,walnut)
    rail(jamb+side*4,y,6,5,h+7,12,edge)
    rail(jamb-side*3.3,y,6,2.3,h+5,5,0xbd8456)
    rail(jamb+side*8,y,4.6,2.5,h+9,9,dark)
    rail(x,y+side*(h/2-1.5),3,w,5,9,walnut)
    rail(x,y+side*(h/2-4.4),4.6,w,1.1,2.1,edge)
  }
  for(const [dy,width,z,height,d,c] of [[2,w+22,3,7,15,walnut],[5.8,w+28,4,2.25,18,edge],
    [8,w+31,5,3,22,dark],[10,w+33,4,1.42,23,edge]])
    rail(x,high+dy,z,width,height,d,c)
  finish()
  const roller=kitchen||id==='landingWindow'
  const curtain=roller?kitchenBlind(a,p,x,high+3,w,low):hangCurtains(a,p,x,high+15,w,low)
  fitWindow(a,p,window,lower,curtain,shade)
}
