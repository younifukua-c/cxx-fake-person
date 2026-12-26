import * as T from '/three/three.module.js'
import {paint,noise} from './garden-craft.js'
import {group,depth} from './estate-craft.js'
import {bladeContact} from './leaf-contact.js'
import {woodlandLeaf} from './leaf-surface.js'
import {groundHerbs} from '../core/plant-sites.js'
import {attachPlant} from './plant-stands.js'
export {kitchenGarden} from './estate-kitchen-garden.js'

function blade(){
  const g=new T.PlaneGeometry(1,1,5,10)
  const {position:p,uv}=g.attributes
  for(let i=0;i<p.count;i++){
    const t=uv.getY(i),u=uv.getX(i)*2-1
    const w=Math.sin(t*Math.PI)**.63
    p.setXYZ(i,u*w*.46,.42*t+.27*Math.sin(3*t)+u*u*w*.18+Math.sin(t*23)*.031,t)
  }
  g.computeVertexNormals()
  return g
}

// Stations along the rib, from the petiole to the drooping tip. The central
// station coincides with the point sampled by both the rain and wind shaders.
const rib=[[0,0],[.10,.16],[.23,.32],[.40,.46],[.58,.53],[.72,.52],[.85,.45],[.94,.34],[1,.23]]
function groundBlade(cell){
  const g=new T.PlaneGeometry(1,1,6,rib.length-1)
  const {position:p,uv}=g.attributes
  const base=[.515,.465,.465][cell],width=[.65,.61,.75][cell],twist=cell-1
  for(let i=0;i<p.count;i++){
    const [t,h]=rib[Math.round(uv.getY(i)*(rib.length-1))]
    const u=uv.getX(i)*2-1,span=Math.sin(t*Math.PI)
    const vein=base+(.5-base)*Math.min(1,t/.58)
    uv.setXY(i,(cell+vein+u*(u<0?vein-.01:.99-vein))/3,.03+t*.94)
    const curl=span*(Math.abs(u)*.087+u*(t-.43)*.19*twist+u*u*.03*Math.sin(11*t+cell))
    // Paired folds flank the rib. Keep the contact sample and petiole anchored.
    const veinFold=.019*span*Math.sin(Math.PI*Math.abs(u)*1.9)
    const edge=.027*Math.abs(u)**3*span*Math.sin(26*t+cell+u*1.2)
    p.setXYZ(i,u*width*.69+twist*t*t*(t-.58)*.23,h+curl+twist*t*(t-.58)*.17+veinFold+edge,t)
  }
  // Positive V points down local Z, so the adaxial face is wound upwards.
  const index=g.index.array
  for(let i=0;i<index.length;i+=3){
    const first=index[i];index[i]=index[i+1];index[i+1]=first
  }
  g.computeVertexNormals()
  return bladeContact(g,.53)
}

// Four sprays share the same cutout atlas. Each shoot has its own colour,
// angle and side branches, with open air between the younger tips.
function needles(){
  const rng=noise(23104)
  return paint(1024,c=>{
    c.lineCap='round'
    const stroke=(x,y,u,v,width,color)=>{
      c.strokeStyle=color;c.lineWidth=width
      c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.stroke()
    }
    function twig(x,y,angle,length,level){
      const u=x+Math.cos(angle)*length,v=y+Math.sin(angle)*length
      stroke(x,y,u,v,[3,4,7][level],level===2?'#916747':'#71805d')
      if(level){
        const count=level===2?18:10
        for(let j=0;j<count;j++){
          const t=(j+.3+rng()*.6)/count,s=j%2?1:-1
          const fork=angle+s*(.7+.7*rng()-.41*t)
          const reach=(level===2?.39:.43)*length*(1-.71*t)*(.65+rng()*.61)
          twig(x+(u-x)*t,y+(v-y)*t,fork,reach,level-1)
        }
      }else{
        const hue=['#7e9360','#8faa69','#65906e','#c0c782','#97b277'][Math.floor(rng()*5)]
        for(let j=0;j<21;j++){
          const t=rng(),s=j%2?1:-1,px=x+t*(u-x),py=y+t*(v-y)
          const b=angle+s*(.33+rng()*.99),r=(8+15*rng())*(1-.52*t)
          stroke(px,py,px+r*Math.cos(b),py+r*Math.sin(b),1.5+rng()*1.9,j%3?hue:'#465e42')
        }
      }
    }
    for(let i=0;i<4;i++){
      c.save();c.translate(i%2*512,Math.floor(i/2)*512)
      c.beginPath();c.rect(6,6,500,500);c.clip()
      twig(256,490,-Math.PI/2+(rng()-.5)*.25,421,2)
      c.restore()
    }
  })
}

export function grove(a,land){
  const {piece,oval,surfaces}=a
  surfaces.leaf=new T.MeshPhongMaterial({map:a.tile('leaf'),side:T.DoubleSide,specular:0x343b28})
  const leaf=bladeContact(blade(),.53),front=group(land)
  front.name='Understory'
  surfaces.underLeaf=woodlandLeaf(a)
  surfaces.underLeaf.userData.windKind='leaf'
  const groundLeaves=[0,1,2].map(groundBlade)
  const roots=(land.getObjectByName('Estate soil')?.position.y??-3)-.7
  const texture=needles()
  texture.anisotropy=4
  surfaces.fir=new T.MeshPhongMaterial({map:texture,side:T.DoubleSide,alphaTest:.3,specular:0x161a14})
  // Tall blades along the fence have a narrow rib and a folded tip.
  // Give them the same root frame and pressure response as the low grass.
  const tuft=new T.BufferGeometry()
  tuft.setAttribute('position',new T.Float32BufferAttribute([
    -.44,0,0, .44,0,0, -.33,.52,.078, .33,.52,.09, -.14,.85,.20, .14,.85,.23, .08,1,.39],3))
  tuft.setIndex([0,1,2,1,3,2,2,3,4,3,5,4,4,5,6])
  tuft.computeVertexNormals()
  surfaces.oat=new T.MeshLambertMaterial({side:T.DoubleSide})
  groundHerbs((site,j,cell,age,tilt,reach,width,pitch,yaw,roll)=>{
    const tint=age>.7?0xc9dcaa:tilt>.5?0xa9c2a1:0x9dbfa8
    const m=piece(front,groundLeaves[cell],'underLeaf',tint,site.x,roots,site.y/depth,
      width,reach,reach,pitch,yaw,roll)
    attachPlant(land,site,m)
  },(site,j,x,z,r,tilt,yaw)=>{
    const m=piece(front,tuft,'oat',j%3?0x777943:0xa59c53,x,-3.2,z,2.1,r,r,tilt,yaw)
    attachPlant(land,site,m)
  },(x,z,r,rx,ry)=>oval(front,'stone',0x505345,x,roots,z,r*.49,r*.26,r*.37,rx,ry))
  return leaf
}
