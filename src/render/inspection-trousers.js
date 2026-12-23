import * as T from '/three/three.module.js'
import {form,seam,oval} from './sculpt.js'

// Height relative to the hip, half-width, half-depth, knee deflection,
// then the corresponding row on the ranger's 912-unit turn sheet.
const sections=[
  [-543,41,45,-32,844],[-541,44,48,-32,842],[-535,44,49,-32,838],
  [-521,45,50,-30,829],[-513,49,55,-29,822],[-504,51,56,-28,815],
  [-494,45,48,-27,806],[-485,51,56,-26,797],[-471,47,52,-24,789],
  [-463,53,55,-23,781],[-449,56,57,-22,770],[-424,54,58,-20,751],
  [-380,52,61,-16,722],[-344,50,60,-11,698],[-319,48,52,-7,677],
  [-306,50,55,-5,668],[-294,54,60,-3,661],[-278,52,61,-1,650],
  [-259,55,60,0,638],[-227,59,65,0,612],[-193,62,69,0,588],
  [-135,64,75,-1,544],[-90,66,80,-2,514],[-27,69,81,-5,474],
  [27,64,78,-8,468],[58,51,62,-7,462]
]

// The inspection stance bends at the knee but doesn't step. A continuous
// trouser leg avoids two intersecting end caps exactly where players zoom.
export function hikingTrousers({thigh,shin,boot,sign:s},amber){
  thigh.userData.part=shin.userData.part='leg'
  const upper=thigh.children.find(o=>o.geometry?.attributes.tailoring)
  const lower=shin.children.find(o=>o.geometry?.attributes.tailoring)
  boot.scale.set(.865,1,.934)
  if(amber){
    const {position,uv,tailoring}=upper.geometry.attributes
    for(let i=0;i<position.count;i++){
      const y=position.getY(i)
      if(y<-162)continue
      uv.setY(i,1-(351-.204*(y+162))/627)
      tailoring.setY(i,307/627)
    }
    return
  }
  // Tuck the top of the boot inside the overlapping cuff, including the
  // heel side where the pitched ankle would otherwise clip the fabric.
  const shaft=boot.children.find(o=>o.geometry?.attributes.tailoring).geometry
  const b=shaft.attributes.position
  for(let i=0;i<b.count;i++){
    const fit=1-.32*T.MathUtils.smoothstep(b.getY(i),2,50)
    b.setX(i,b.getX(i)*fit);b.setZ(i,b.getZ(i)*fit)
  }
  shaft.computeVertexNormals()
  thigh.userData.cuff=true
  thigh.remove(upper);shin.remove(lower)
  const count=64
  const cloth=form(thigh,upper.material,sections.map(([y,w,d,z])=>[y,w,d,z]),.026,count)
  const p=cloth.geometry.attributes.position,uv=[],guide=[]
  for(let i=0;i<p.count;i++){
    const [y,,,z,row]=sections[Math.floor(i/count)]
    const a=i*2*Math.PI/count,b=Math.cos(a),l=Math.sin(a)
    const crease=Math.exp(-(((y+293)/42)**2))+.78*Math.exp(-(((y+485)/46)**2))
    const wave=Math.sin(2*a+s*y*.059)+.42*Math.sin(5*a+.05*y)
    const h=y+crease*wave*6.2
    const dx=(1+.031*crease*Math.sin(.147*y+3*a))
    p.setXYZ(i,p.getX(i)*dx,h,z+(p.getZ(i)-z)*dx)
    const t=T.MathUtils.smoothstep(row,483,834)
    const front=164+s*(51+16*t),back=744-s*(48+18*t)
    const depth=439+20*t*t+(row<637?14:4)
    // Narrow the profile sample above the pocket to exclude the hand.
    const side=row<545?469-b*14:depth-b*36
    uv.push((front+l*(34-6*t))/912,1-row/912)
    guide.push((back-l*(31-5*t))/912,side/912,b)
  }
  cloth.geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  cloth.geometry.setAttribute('tailoring',new T.Float32BufferAttribute(guide,3))
  cloth.geometry.computeVertexNormals()
  const trim=new T.MeshStandardMaterial({color:0x352c25,roughness:.88})
  const thread=new T.MeshStandardMaterial({color:0x746047,roughness:1})
  // Follow the actual folds down both sides. Thin piping and the snap on
  // the bellows pocket retain depth when the lens passes the profile.
  for(const edge of [-1,1]){
    const trace=sections.map((row,i)=>{
      const j=i*count+(edge===1?16:48)
      return [p.getX(j),p.getY(j),p.getZ(j)]
    })
    seam(thigh,trim,1.08,trace)
    seam(thigh,thread,.35,trace.map(([x,y,z])=>[x+.25*edge,y,z+2.8]))
  }
  const pocket=form(thigh,upper.material,[[-212,6,35,-2,54*s],[-208,11,44,-2,55*s],
    [-193,12,47,-3,57*s],[-105,10,48,-2,61*s],[-95,14,50,-1,61*s],
    [-90,16,50,0,61*s],[-72,13,48,0,60*s],[-68,7,42,0,60*s]],.02,32)
  const q=pocket.geometry.attributes.position,flap=[],flank=[]
  for(let i=0;i<q.count;i++){
    const u=(434-.56*q.getZ(i))/912,v=1-(540-(q.getY(i)+68)*.45)/912
    flap.push(u,v);flank.push(u,u,1)
  }
  pocket.geometry.setAttribute('uv',new T.Float32BufferAttribute(flap,2))
  pocket.geometry.setAttribute('tailoring',new T.Float32BufferAttribute(flank,3))
  seam(thigh,trim,1.25,[[s*61,-95,-47],[s*72,-99,-27],[s*74,-101,5],[s*71,-99,31],[s*61,-95,47]])
  oval(thigh,new T.MeshStandardMaterial({color:0x968367,metalness:.57,roughness:.61}),76*s,-88,4,1.6,4.9,4.9)
}
