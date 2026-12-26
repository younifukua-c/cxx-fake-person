import * as T from '/three/three.module.js'
import {orchardCart} from '../core/orchard.js'
import {orchardFloor,orchardPaths} from '../core/orchard-floor.js'
import {attachPlant} from './plant-stands.js'
import {depth,ground,group,v} from './estate-craft.js'
import {orchardCrown,geometry,offset} from './orchard-wood.js'
import {surface} from './estate-surfaces.js'
import {noise} from './garden-craft.js'
import {appleForm,fruitSkin} from './estate-fruit.js'

const {sin,cos,PI}=Math
const soil=-3,oak=0x936343,grey=0x645d4f,iron=0x423c33

function splitRails(a,grove){
  const {beam}=a
  const r=noise(657)
  function fence(x,y,count,length,east){
    const z=y/depth
    for(let i=0;i<=count;i++){
      const u=x+(east?i*length:0),w=z+(east?0:i*length)
      const h=85+r()*12
      const lean=r()*.06-.03
      if(!east||i>0&&i<count){
        beam(grove,'wood',grey,u,h/2-5,w,12,h,12,.02,.04,lean)
        beam(grove,'wood',oak,u,h-5,w,13,3,13,.14,.04,lean)
      }
      if(i===count)continue
      for(const k of [0,1,2]){
        const dx=east?length/2:8,dz=east?8:length/2
        beam(grove,'wood',k===2?0xb4956e:0x8f7b63,u+dx,k*26+17,w+dz,
          length-.75,11,4,0,east?0:-PI/2,.023*sin(i*2.4+k))
        beam(grove,'iron',iron,u+(east?3:10),k*26+17,w+(east?10:3),1.8,1.8,1.8)
      }
    }
  }
  fence(-900,945,10,(1640-945)/(depth*10),false)
  fence(-900,1640,9,1290/9,true)
  fence(390,945,3,(1130-945)/(depth*3),false)
  fence(390,1240,6,(1640-1240)/(depth*6),false)
}

function barrow(a,yard,fruit){
  const {piece,rod,beam,shade}=a
  const [x,y,u,w]=orchardCart
  const p=ground(yard,(x+u)/2,(y+w)/2)
  p.name='Orchard wheelbarrow'
  p.position.y=soil
  shade(p,0,6,226,152,.34)
  const wheel=group(p,-59,19,7)
  piece(wheel,new T.TorusGeometry(16,3,8,24),'iron',0x2b2927,0,0,0,1,1,1)
  piece(wheel,new T.TorusGeometry(13,.95,5,24),'iron',0x9f8b65,0,0,0,1,1,1)
  rod(wheel,'iron',iron,[0,0,-16],[0,0,16],5)
  for(let i=0;i<10;i++){
    const r=i*PI*.2
    rod(wheel,'iron',0xac8861,[0,0,0],[13*cos(r),13*sin(r),0],1.25)
  }
  // Split ash handles carry the tray on a single wheel and two iron feet.
  for(const s of [-1,1]){
    rod(p,'wood',oak,[-64,18,7+s*10],[74,55,7+s*29],5.5)
    rod(p,'wood',0xb88b56,[65,52.5,7+s*28],[84,57,7+s*31],6.4)
    rod(p,'iron',iron,[14,39,7+s*19],[25,1,7+s*24],3.6)
    rod(p,'iron',iron,[36,44,7+s*22],[25,1,7+s*24],3.6)
    for(let j=0;j<3;j++){
      beam(p,'wood',j%2?0x84351f:0xa04c2c,-8,48+j*9,7+s*(25+j*2),
        70+j*5,9.3,3,s*.22)
      beam(p,'wood',oak,-8+s*(34+j*2.5),48+j*9,7,3,9.3,49+j*4,0,0,-s*.27)
    }
    for(const k of [-1,1]){
      rod(p,'iron',grey,[-8+k*32,44,7+s*26],[-8+k*38,70,7+s*32],2.5)
    }
    beam(p,'wood',oak,-36,33,7+s*14,6,16,7)
    beam(p,'iron',iron,-8,70,7+s*30,82,2,4)
  }
  beam(p,'wood',oak,-8,42,7,68,4,51)
  for(let j=0;j<3;j++)for(let i=0;i<5;i++)for(let k=0;k<2;k++){
    const c=[0x9e3020,0xc88b31,0xd74b25][(i+j+k)%3]
    fruit(v(-32+i*12+3*k,50+k*10,-8+j*13+4*k),6,c,p)
  }
  // Slatted field crate behind the handles, with a rake resting against its edge.
  for(let i=0;i<5;i++)beam(p,'wood',oak,23+i*12,2,-43,11.7,4,39)
  for(const s of [-1,1]){
    for(const k of [-1,1])beam(p,'wood',oak,47+26*s,17,-43+16*k,5,34,5)
    for(let j=0;j<3;j++){
      beam(p,'wood',0xc19b68,47,8+j*10,-43+s*19,61,8,2)
      beam(p,'wood',0xba8757,47+s*30,8+j*10,-43,3,8,36)
    }
  }
  rod(p,'wood',oak,[42,5,-17],[72,131,-44],4)
  rod(p,'iron',iron,[42,5,-17],[46,23,-21],5)
  beam(p,'iron',iron,42,6,-17,33,3,4)
  for(let i=0;i<9;i++)rod(p,'iron',grey,[27+i*3.75,6,-17],[27+i*3.75,1,-8],1.4)
}

// A worn route from the back door splits around the wheelbarrow. The
// ruts, grass islands and loose stones follow the same two centre lines.
const paths=orchardPaths.map(pts=>new T.CatmullRomCurve3(pts.map(([x,y])=>v(x,0,y/depth))))
function rutPoint(path,t,side){
  const p=path.getPoint(t),d=path.getTangent(t)
  return [p.x+side*d.z,p.z-side*d.x]
}
function tracks(a,p){
  const r=noise(451)
  const xyz=[],uv=[],index=[],colors=[]
  const {smoothstep}=T.MathUtils
  for(const [turn,path] of paths.entries()){
    for(let i=0;i<=100;i++){
      const t=i/100,bend=sin(7*t)*7+sin(23*t)*3
      const width=(turn?53:69)+sin(t*19)*8+cos(t*41)*5
      for(let j=0;j<=16;j++){
        const s=j/8-1,b=Math.abs(s)
        const side=s*width+(r()-.5)*b*9+bend
        const [x,z]=rutPoint(path,t,side)
        const rut=Math.exp(-((b-.48)**2)*54)
        const rise=(turn?1.29:1.79)-rut*.58+.2*sin(x*.082+z*.043)+r()*.32
        const fade=(1-smoothstep(b,.46,1))*smoothstep(t,0,.1)*(1-smoothstep(t,.88,1))
        const worn=(.35+.4*rut+.23*r())*fade
        const n=xyz.length/3
        xyz.push(x,soil+rise,z)
        colors.push(1,.91,.74,worn)
        uv.push(x/236,z/236)
        if(i&&j)index.push(n-18,n-1,n-17,n-17,n-1,n)
      }
    }
  }
  const geo=geometry(xyz,uv,index)
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,4))
  const material=surface('scree',{normal:.73,rough:.93,tint:0xbaa687})
  material.vertexColors=material.transparent=true
  material.depthWrite=false
  const ruts=new T.Mesh(geo,material)
  ruts.name='Orchard paths'
  ruts.receiveShadow=true
  p.add(ruts)
}

function grassClump(r){
  const xyz=[],uv=[],index=[]
  for(let i=0;i<10;i++){
    const angle=2.4*i
    const foot=offset(v(),angle,.22*r(),0)
    const bend=.2+.53*r(),h=.52+r()*.54
    const mid=offset(foot,angle,bend*.36,h*.71)
    const tip=offset(foot,angle,bend,h*(1.2-bend*.56))
    const side=v(cos(angle),0,-sin(angle)).multiplyScalar(.036+r()*.035)
    const j=xyz.length/3
    for(const pt of [foot,mid]){
      xyz.push(pt.x-side.x,pt.y,pt.z-side.z,pt.x+side.x,pt.y,pt.z+side.z)
    }
    xyz.push(tip.x,tip.y,tip.z)
    uv.push(0,0,1,0,.25,.61,.75,.61,.5,1)
    index.push(j,j+1,j+2,j+2,j+1,j+3,j+2,j+3,j+4)
  }
  return geometry(xyz,uv,index)
}

function meadow(a,p,yard){
  const forms=noise(477),{piece}=a
  const tufts=[grassClump(forms),grassClump(forms),grassClump(forms)]
  const pebble=new T.IcosahedronGeometry(1,0)
  const pollen=new T.OctahedronGeometry(1)
  const stalk=new T.CylinderGeometry(.31,.5,1,4,1,true)
  const petal=geometry([0,0,0,-1,.4,2,1,.4,2,-.75,1,3.2,.82,.7,3.2],
    [.5,0,0,.6,1,.6,0,1,1,1],[0,1,2,1,3,2,2,3,4])
  const greens=[0x51673d,0x697340,0x788245,0x9c894e,0x6c7d4a]
  const blooms=[0xd19437,0xe6d59e,0xa189b2]
  const r=orchardFloor((plant,k,hue,size,tint,yaw,petals)=>{
    const {x,y,height:h}=plant,z=y/depth
    const bind=m=>attachPlant(yard,plant,m,soil)
    bind(piece(p,tufts[k],'foliage',greens[tint],x,soil-1,z,size,size,size,0,yaw))
    if(!petals)return
    bind(piece(p,stalk,'foliage',0x47552a,x,soil+h/2,z,1,h,1))
    bind(piece(p,pollen,'matte',0xd0902e,x,soil+h+.4,z,1.45,1.25,1.45))
    petals.forEach((angle,f)=>bind(piece(p,petal,'foliage',blooms[hue],x,soil+h,z,1,1,1,angle,f*PI*.4,.2)))
  })
  for(let i=0;i<120;i++){
    const size=1+r()*6,side=(i%2?1:-1)*(59+r()*27)
    const [x,z]=rutPoint(paths[i%2],r(),side)
    piece(p,pebble,'slate',i%3?0x6d6557:0x8a7c64,x,soil+.3,z,size,size*.51,size*.83,.3,r()*6)
  }
}

export function orchard(a,yard){
  const p=group(yard)
  p.name='Family orchard'
  tracks(a,p)
  splitRails(a,p)
  a.surfaces.pome=fruitSkin()
  const apple=appleForm(),update=orchardCrown(a,p,apple,soil)
  barrow(a,yard,(point,size,tint,parent)=>{
    a.piece(parent,apple,'pome',tint,...point,size,size,size,.11,(point.z+point.x)*.34,-.09)
  })
  meadow(a,p,yard)
  update({},1)
  return update
}
