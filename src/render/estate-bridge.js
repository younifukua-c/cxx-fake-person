import * as T from '/three/three.module.js'
import {ground} from './estate-craft.js'
import {noise} from './garden-craft.js'
import {surface,loadSet} from './estate-surfaces.js'

const sides=[-1,1], iron=0x39322c, bronze=0x92643a
const {PI,sin,cos}=Math

// Cross-cut deck boards have worn arrises, a slightly crowned walking
// surface and independent grain. All boards use one instanced oak material.
function plank(index){
  const rng=noise(837+index)
  const shape=[[-.42,.48],[0,.5],[.42,.48],[.5,.36],[.5,-.4],[.4,-.5],[-.4,-.5],[-.5,-.4],[-.5,.36]]
  const positions=[],uv=[],tri=[]
  const count=shape.length
  for(let j=0;j<=8;j++){
    const bend=(rng()-.5)*.036
    for(let i=0;i<count;i++){
      const [z,h]=shape[i],x=j/8-.5
      positions.push(x+(rng()-.5)*.008,h+bend,z+(rng()-.5)*.018)
      uv.push((index+z+.5)/7,x+.5+index*.19)
      if(!j)continue
      const a=j*count+i,b=j*count+(i+1)%count
      tri.push(a-count,b-count,a,b-count,b,a)
    }
  }
  for(let i=1;i<count-1;i++)tri.push(0,i+1,i,8*count,8*count+i,8*count+i+1)
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  g.setIndex(tri)
  g.computeVertexNormals()
  return g
}

function bridgeCraft(a){
  const boards=Array.from({length:7},(_,i)=>plank(i))
  const nail=new T.CylinderGeometry(.61,1,1,8)
  const washer=new T.CylinderGeometry(1,1,1,12)
  const hemp=new T.TorusGeometry(1,.12,5,22)
  const rng=noise(75141)
  function bolt(p,x,h,z,r=1,side=false){
    const angle=side?PI/2:0
    a.piece(p,washer,'iron',iron,x,h,z,r*1.46,.4,r*1.46,angle)
    a.piece(p,nail,'iron',0x786451,x,h+(side?0:.39),z+(side?.39:0),r,.87,r,angle)
  }
  function floor(p,x,z,w,d,h){
    const g=boards[Math.floor(rng()*7)]
    const hue=new T.Color(indexTone(w,z)).multiplyScalar(.75+rng()*.52)
    a.piece(p,g,'wood',hue,x,h,z,w+rng()*1.6,7,d-.47-rng()*.19,0,(rng()-.5)*.003)
    for(const s of sides){
      bolt(p,x+s*(w*.5-8),h+3.51,z,1.1)
      if(w>60){
        bolt(p,x+s*43,h+3.53,z+3.6,.88)
        if(rng()>.54)a.beam(p,'matte',0x3e2a1a,x+s*(w*.5-13),h+3.51,z-3,19,.07,.35,0,rng()*.09)
      }
    }
  }
  function indexTone(w,z){
    if(w<80)return 0xe2d6c7
    return [0xd6d6cd,0xf2dbbf,0xc4cac6,0xe5d4b6,0xf3ede3][Math.abs(Math.round(z/18))%5]
  }
  function lash(p,x,h,z,r){
    for(let k=0;k<4;k++)a.piece(p,hemp,'matte',k%2?0xb5925b:0x947548,
      x,h+k*r*.19,z,r,r,r,PI/2+k*.014)
  }
  function hawser(p,x,h,z,end,sag){
    let point=[x,h,z]
    for(let j=1;j<=16;j++){
      const t=j/16
      const next=[x,h-4*t*(1-t)*sag,z+t*(end-z)]
      a.rod(p,'matte',j%2?0x977346:0xab8759,point,next,3.4)
      point=next
    }
  }
  return {floor,bolt,lash,hawser}
}

function abutment(a,p,x,z,s){
  const {beam,shade}=a
  for(let row=0;row<4;row++){
    const y=row*11-13
    for(let j=0;j<2;j++){
      const w=j?19:25,bias=row%2?1:-1
      beam(p,'stone',row%2?0x756951:0x867e6f,x+bias*(j?12.8:-9.8),y,z,w,10.7,44,0,.018*sin(row*3+j))
    }
  }
  beam(p,'stone',0xa3947a,x,29,z,49,9,49)
  beam(p,'stone',0x736c62,x,15,z+s*28,36,15,17)
  shade(p,x,z,95,121,5)
}

function crossing(a,parent,craft,lights){
  const p=ground(parent,3100,855)
  p.name='Mill bridge'
  const {beam,rod}=a,{floor,bolt,lash,hawser}=craft
  // Ease the ends into the trail. The raised banks have up to 5.6 units
  // of height including the gravel displacement at the spring line.
  for(let j=-15;j<=15;j++){
    const rim=Math.abs(j)
    const rise=rim<=8?1.6:rim===15?1.16:3
    floor(p,0,j*18,186,18,rise)
  }
  for(const s of sides){
    const x=s*89
    beam(p,'wood',0x553928,s*67,-14,0,24,20,566)
    beam(p,'wood',0x836446,x,-8,0,13,22,561)
    for(let j=-3;j<=3;j++){
      const z=j*90,head=Math.abs(j)===3
      if(head){
        const end=Math.sign(z),lit=s===end
        abutment(a,p,x,z,end)
        beam(p,'wood',0x493220,x,72,z,22,80,22)
        for(const y of [39,94,108]){
          beam(p,'iron',iron,x,y,z,24,5,24)
          for(const dx of sides)bolt(p,x+dx*6,y,z+12,1.6,true)
        }
        beam(p,'wood',0x875537,x,114,z,31,6,31)
        beam(p,'iron',iron,x,118,z,33,2,33)
        if(lit)lights.push([p,x,119,z,68])
        else{
          rod(p,'iron',bronze,[x,119,z],[x,124,z],17)
          a.oval(p,'iron',0x967247,x,128,z,7,8,7)
        }
      }else{
        beam(p,'wood',0x765035,x,36,z,16,126,17)
        beam(p,'iron',iron,x,99,z,20,4,21)
        beam(p,'wood',0xa27a52,x,102,z,16,3,17)
        beam(p,'iron',iron,x,7,z,17.5,12,18)
        for(const y of [7,63])bolt(p,x,y,z+9.1,1.85,true)
        lash(p,x,80,z,11)
        beam(p,'wood',0x4b3322,x,-17,z,44,15,18)
        beam(p,'wood',0x725233,x+s*11,22,z,10,72,11,0,0,s*.29)
        beam(p,'iron',iron,x+s*21,-8,z,11,2,13)
      }
      if(j===3)continue
      const mid=z+45
      for(const h of [18,69])beam(p,'wood',0x956b49,x,h,mid,10,9,74)
      for(const dir of sides){
        beam(p,'wood',0x866143,x+dir*2.5,44,mid,5,7,88,dir*.557)
        beam(p,'wood',0x6c492f,x,69,z+90*(dir+1)/2,6,6,20)
      }
      beam(p,'wood',0x986f4a,x,75,mid,15,4,74)
      hawser(p,x,85,z,z+90,6)
    }
  }
}

function landing(a,parent,craft,lights){
  const p=ground(parent,2508,989)
  p.name='Water landing'
  const {beam,rod}=a,{floor,bolt,lash,hawser}=craft
  // Leave the original 60-unit draw slot clear, including the 41-unit
  // bucket's swept volume at the lip when the character leans forward.
  for(let i=0;i<11;i++){
    const z=29-15*i
    if(i<4)floor(p,0,z,134,15,0)
    else for(const s of sides)floor(p,s*48.5,z,37,15,0)
  }
  for(const s of sides){
    const x=60*s
    for(const z of [-120,10]){
      const lit=x<0&&z<0,y=lit?57:33
      rod(p,'wood',0x785537,[x,-42,z],[x,y,z],17)
      rod(p,'iron',iron,[x,y-4,z],[x,y,z],18.4)
      rod(p,'wood',0xab8758,[x,y,z],[x,y+1,z],16.9)
      lash(p,x,16,z,9)
      beam(p,'wood',0x593b2a,x,-8,z,25,9,12)
      bolt(p,x,11,z+8.4,1.45,true)
    }
    hawser(p,x,20,-120,10,12)
    for(const side of sides)beam(p,'wood',0x513927,x-10*s+side*13,-8,-44,7,10,168)
  }
  beam(p,'wood',0x694a31,-60,59,-120,26,3,26)
  lights.push([p,-60,60.5,-120,53])
}

function lanterns(a,lights){
  a.surfaces.lamp??=surface('lamp',{prop:true})
  a.surfaces.bridgeGlass=new T.MeshStandardMaterial({color:0xfce7aa,transparent:true,opacity:.33,
    emissive:0xffa344,roughness:.17,depthWrite:false})
  for(const [p,x,y,z,r] of lights){
    const h=y+r*.52
    const light=new T.PointLight(0xffac57,10*r*r,7.4*r)
    light.position.set(x,h,z+37)
    p.add(light)
    a.glow(p,x,h,z+6,r*2.6,0xff9444,.39)
    a.glow(p,x,h,z+6,r*.92,0xffdf97,.58)
    a.oval(p,'bulb',0xffe5a2,x,h,z,r*.062,r*.14,r*.062)
  }
  loadSet('lamp',([glass,metal,wick])=>{
    for(const [p,x,y,z,r] of lights){
      for(const [mesh,kind] of [[glass,'bridgeGlass'],[metal,'lamp'],[wick,'bulb']])
        a.piece(p,mesh,kind,0xffefda,x,y,z,r,r,r,0,x*.013)
    }
    a.flush()
  })
}

export function footbridge(a,parent){
  const craft=bridgeCraft(a),lights=[]
  crossing(a,parent,craft,lights)
  landing(a,parent,craft,lights)
  lanterns(a,lights)
}
