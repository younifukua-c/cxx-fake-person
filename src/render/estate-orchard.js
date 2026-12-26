import * as T from '/three/three.module.js'
import {orchardTrees,orchardCart} from '../core/orchard.js'
import {depth,ground,group,v} from './estate-craft.js'
import {noise} from './garden-craft.js'
import {appleForm,fruitSkin} from './estate-fruit.js'

const {sin,cos,PI}=Math
const soil=-3,oak=0x936343,grey=0x645d4f,iron=0x423c33
const offset=(o,t,r,h)=>v(o.x+r*sin(t),o.y+h,o.z+r*cos(t))

function geometry(xyz,uv,index){
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geo.setIndex(index)
  geo.computeVertexNormals()
  return geo
}

// A single continuous strip around each limb. Transporting the cross section
// along the bend keeps the grain aligned from the root flare to the last shoot.
function limbs(){
  const xyz=[],uv=[],index=[]
  function grow(path,widths,n){
    let normal=v(1,0,0),length=0
    const grain=(xyz.length*.1357)%1
    for(let j=0;j<path.length;j++){
      const p=path[j],prev=path[j-1]??p
      const t=(path[j+1]??p).clone().sub(prev).normalize()
      if(Math.abs(t.dot(normal))>.98)normal=v(0,1,0)
      const binormal=t.clone().cross(normal).normalize()
      normal=binormal.clone().cross(t)
      length+=p.distanceTo(prev)
      for(let k=0;k<=n;k++){
        const angle=2*PI*k/n
        const radius=widths[j]*(1+.095*cos(angle*3+j*.33)+.052*sin(angle*5))
        const b=p.clone().addScaledVector(normal,radius*cos(angle)).addScaledVector(binormal,radius*sin(angle))
        const i=xyz.length/3
        xyz.push(b.x,b.y,b.z)
        uv.push(grain+.12*k/n,length/117)
        if(j&&k)index.push(i-n-2,i-n-1,i-1,i-1,i-n-1,i)
      }
    }
  }
  return {grow,mesh:()=>geometry(xyz,uv,index)}
}

function orchardCrown(a,grove){
  const {piece,shade,surfaces}=a
  surfaces.pome=fruitSkin()
  surfaces.pipLeaf=new T.MeshStandardMaterial({
    map:a.tile('leaf'),roughness:.67,side:T.DoubleSide
  })
  // A raised midrib, downturned tip and asymmetric shoulders per leaf.
  const leaf=geometry([0,0,0, -.44,.14,.33, 0,.21,.33, .47,.09,.33,
    -.37,.19,.68, 0,.23,.68, .34,.12,.68, .07,-.04,1],
    [.5,0, 0,.33, .5,.33, 1,.33, .06,.68, .5,.68, .94,.68, .5,1],
    [0,1,2,0,2,3, 1,4,2,4,5,2, 2,5,3,5,6,3, 4,7,5,5,7,6])
  const apple=appleForm()
  function fruit(p,size,tint,parent=grove){
    piece(parent,apple,'pome',tint,p.x,p.y,p.z,size,size,size,.11,(p.z+p.x)*.34,-.09)
  }
  function tree(x,y,i){
    const r=noise(3542+i*89),trunk=limbs()
    const base=v(x,soil,y/depth)
    const scale=.91+r()*.19,angle=r()*2*PI
    const bark=0x916b4c
    const hue=i%3===1?0xcba043:0xb94023
    const greens=[0xb6d19c,0xb9c68e,0xd9bd73,0x8cad8b,0xe5d88a]
    const spine=[base.clone().add(v(0,-4,0))]
    for(let j=0;j<6;j++)spine.push(offset(base,angle+j*.52,2+j*3,scale*[9,56,112,155,184,216][j]))
    trunk.grow(spine,[22,16,12.6,11.7,9,6,2.4],12)
    for(let j=0;j<6;j++){
      const t=angle+j*PI/3
      trunk.grow([spine[1],offset(base,t,21,4),offset(base,t+.1,35,1),offset(base,t-.07,52,-2)],
        [9,6.5,3,1],6)
    }
    for(let j=0;j<7;j++){
      const t=angle+j*2.4+r()*.26,stem=spine[3+Math.floor(j/2)]
      const span=scale*(91+r()*18-j*6)
      const height=scale*(39+j*6+r()*22)
      const bend=(r()-.5)*.65
      const arm=[stem,offset(stem,t,span*.21,height*.42),offset(stem,t+bend*.6,span*.49,height*.62),
        offset(stem,t+bend,span*.81,height*.7),offset(stem,t+bend*.8,span,height)]
      trunk.grow(arm,[8.4-j*.45,6,5.1,3.7,2],7)
      for(let k=0;k<4;k++){
        const point=arm[k+1]
        const way=t+(k%2?-1:1)*(.53+r()*.98)
        const fork=offset(point,way,16+r()*9,21+r()*11)
        const end=offset(fork,way+.36,18,8+r()*22)
        trunk.grow([point,fork,end],[3.6,2.3,1],5)
        if(k===(j%4)||k===(j+2)%4){
          const size=5.2+r()*2.8
          const drop=offset(fork,way,4,-size-4)
          trunk.grow([fork,drop],[.72,.44],4)
          fruit(drop,size,new T.Color(hue).multiplyScalar(.73+r()*.69))
        }
        for(let l=0;l<3;l++){
          const start=l===0?fork:end
          const yaw=way+l*2.16+r()*.48
          const tip=offset(start,yaw,19+r()*18,28*r()-8)
          trunk.grow([start,tip],[1.2,.37],4)
          for(let m=0;m<8;m++){
            const origin=start.clone().lerp(tip,(m+1)/8)
            const s=scale*(21+r()*13)
            const tilt=(m%2?1:-1)*(.45+r()*1.1)
            const color=new T.Color(greens[Math.floor(r()*greens.length)])
            color.multiplyScalar(.68+r()*.64+j*.056)
            piece(grove,leaf,'pipLeaf',color,origin.x,origin.y,origin.z,
              s*.59,s,s,r()*.99-.45,yaw+tilt,r()*1.2-.6)
          }
        }
      }
    }
    piece(grove,trunk.mesh(),'bark',new T.Color(bark).multiplyScalar(2.24),0,0,0,1,1,1)
    shade(grove,x,base.z,174,145,soil+.65)
    for(let j=0;j<4;j++)fruit(offset(base,angle+j*2.37,35+r()*62,4.4),5.2,j?0x9e4724:hue)
  }
  orchardTrees.forEach(([x,y],i)=>tree(x,y,i))
  for(let i=0;i<orchardTrees.length;i++){
    const [x,y]=orchardTrees[i],r=noise(732+i)
    for(let j=0;j<27;j++){
      const b=offset(v(x,soil+.48,y/depth),r()*2*PI,29+r()*105,0)
      const size=11+r()*12
      piece(grove,leaf,'pipLeaf',j%3?0xd89953:0xb46c38,b.x,b.y,b.z,size*.64,size*.37,size,.01,r()*6.28)
    }
  }
  return fruit
}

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

// Both tracks share the existing farm soil scan. Rounded wheel ruts, wavering
// verges and buried outer edges are actual elevation changes in the mesh.
function tracks(a,p){
  const r=noise(451)
  const xyz=[],uv=[],index=[]
  for(const east of [false,true]){
    for(let i=0;i<=100;i++){
      const t=i/100,bend=sin(7*t)*16+sin(13*t)*6
      const width=68+sin(t*19)*8+cos(t*41)*5
      for(let j=0;j<=16;j++){
        const s=j/8-1,b=Math.abs(s)
        const side=s*width+(r()-.5)*b*5+bend
        const x=east?-876+t*1277:-415+side
        const z=east?1184/depth+side:(940+t*655)/depth
        const rut=Math.exp(-((b-.48)**2)*107)
        const rise=(east?1.69:2.23)-rut*.68+.35*sin(x*.082+z*.043)+r()*.38
        const wane=3.7*T.MathUtils.smoothstep(b,.68,1)+4*T.MathUtils.smoothstep(t,.955,1)
        const h=soil+rise-wane-(east?4*T.MathUtils.smoothstep(1-t,.95,1):0)
        const n=xyz.length/3
        xyz.push(x,h,z)
        uv.push(x/260,z/260)
        if(i&&j){
          if(east)index.push(n-18,n-17,n-1,n-1,n-17,n)
          else index.push(n-18,n-1,n-17,n-17,n-1,n)
        }
      }
    }
  }
  a.piece(p,geometry(xyz,uv,index),'earth',0xe7d0b1,0,0,0,1,1,1)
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

function meadow(a,p){
  const r=noise(477),{piece}=a
  const tufts=[grassClump(r),grassClump(r),grassClump(r)]
  const pebble=new T.IcosahedronGeometry(1,0)
  const pollen=new T.OctahedronGeometry(1)
  const stalk=new T.CylinderGeometry(.31,.5,1,4,1,true)
  const petal=geometry([0,0,0,-1,.4,2,1,.4,2,-.75,1,3.2,.82,.7,3.2],
    [.5,0,0,.6,1,.6,0,1,1,1],[0,1,2,1,3,2,2,3,4])
  const greens=[0x51673d,0x697340,0x788245,0x9c894e,0x6c7d4a]
  const blooms=[0xd19437,0xe6d59e,0xa189b2]
  for(let j=0;j<42;j++){
    let x,z
    if(j<9){
      const [u,w]=orchardTrees[j]
      x=u+24
      z=w/depth-11
    }else if(j<20){
      x=-872+(j-9)*118
      z=1630/depth-17
    }else if(j<31){
      x=j%2?-865:358
      z=(974+(j-20)*59)/depth
    }else{
      x=-415+(j%2?1:-1)*(75+r()*56)
      z=(990+(j-31)*55)/depth
    }
    for(let i=0;i<10;i++){
      const u=x+r()*68-34,w=z+r()*84-42
      const size=14+r()*28
      piece(p,tufts[i%3],'foliage',greens[Math.floor(r()*5)],u,soil-1,w,size,size,size,0,r()*6.28)
      if(i>2)continue
      const h=size*.75+r()*16
      piece(p,stalk,'foliage',0x47552a,u,soil+h/2,w,1,h,1)
      piece(p,pollen,'matte',0xd0902e,u,soil+h+.4,w,1.45,1.25,1.45)
      for(let f=0;f<5;f++)piece(p,petal,'foliage',blooms[j%3],u,soil+h,w,1,1,1,
        r()*.48-.35,f*PI*.4,.2)
    }
  }
  for(let i=0;i<120;i++){
    const size=1+r()*6,side=(i%2?1:-1)*(59+r()*27)
    const x=i<60?-415+side:-830+r()*1195
    const z=i<60?(975+r()*597)/depth:1184/depth+side
    piece(p,pebble,'slate',i%3?0x6d6557:0x8a7c64,x,soil+.3,z,size,size*.51,size*.83,.3,r()*6)
  }
}

export function orchard(a,yard){
  const p=group(yard)
  p.name='Apple orchard'
  tracks(a,p)
  splitRails(a,p)
  const fruit=orchardCrown(a,p)
  barrow(a,yard,fruit)
  meadow(a,p)
}
