import * as T from '/three/three.module.js'
import {mesh,topology,oval} from './sculpt.js'
import {hairRank,hairCore} from './hair-age.js'

// Each tuft follows a cubic spine, lenticular at the root and tapered
// to a fine point. Vary the ridges across a lock, not the whole scalp.
export function hairSculpt(root,id,base){
  const points=[],faces=[],colors=[],strands=[],tints=[]
  const ranks=[],fibres=[]
  const gray=id==='dad',tied=id==='mom',young=id==='zhou',wet=id==='gu'
  const color=new T.Color(base).multiplyScalar(gray?1.12:1.28)
  const v=coords=>new T.Vector3(...coords)
  let index=0
  function tuft(nodes,width,depth,pigment=color,ribbon=false){
    const path=new T.CubicBezierCurve3(...nodes.map(v))
    const shade=(gray?.78:1.03)+.28*Math.sin(++index*17)
    const steps=15,count=12
    const hairs=9,previous=[]
    for(let j=0;j<=steps;j++){
      const t=j/steps
      const p=path.getPoint(t),forward=path.getTangent(t)
      const across=forward.clone().cross(v([p.x,(p.y-117)*.9,p.z+12])).normalize()
      const normal=across.clone().cross(forward).normalize()
      const size=(1-t*t)*(.69+.31*Math.sin(t*5))+.012
      // Fine strands sit on the outer half of the lock. Lift strays at
      // the ends and vary the taper along its own tangent, never by time.
      for(let k=0;k<hairs;k++){
        const phase=5.63*k+index*2.66
        const a=(k-4)*.27+.32*Math.sin(phase+t*4)+.15*Math.cos(phase*2)
        const light=.64+.42*Math.sin(phase*7)+.14*Math.cos(phase+t*6)
        const lifted=Math.sin(t*3.1)*(k%3===0?3.6:1.5)
        const point=p.clone().addScaledVector(across,Math.sin(a)*width*size+2*t*Math.sin(phase))
          .addScaledVector(normal,Math.cos(a)*(depth*size+lifted)+.95)
          .addScaledVector(forward,t*t*5.2*Math.sin(phase))
        if(j){
          strands.push(...previous[k].toArray(),...point.toArray())
          const rank=ribbon?-1:hairRank(index*hairs+k)
          fibres.push(rank,rank)
          const sheen=light*(gray?.17:tied?.054:.023)
          const r=pigment.r*.48+sheen,g=pigment.g*.48+sheen*.85,b=pigment.b*.48+sheen*.78
          tints.push(r,g,b,r,g,b)
        }
        previous[k]=point
      }
      for(let k=0;k<count;k++){
        const a=k*Math.PI*2/count
        const h=Math.cos(a)
        const pos=p.clone().addScaledVector(across,Math.sin(a)*width*size)
          .addScaledVector(normal,h*depth*size)
        points.push(...pos.toArray())
        ranks.push(ribbon?-1:hairRank(index))
        const grain=(.87+.23*Math.cos(k*7.45+index)+.25*h+.14*Math.sin(t*7+index))*shade
        colors.push(pigment.r*grain,pigment.g*grain,pigment.b*grain)
        const m=points.length/3-1,n=k===count-1?m+1-count:m+1
        if(j)faces.push(m-count,m,n,n,n-count,m-count)
      }
    }
  }
  if(tied){
    hairCore(oval(root,base,0,68,-110,60,53,54))
    for(let i=0;i<23;i++){
      const theta=i*2.4,s=Math.sin(theta),c=Math.cos(theta)
      tuft([[21*s,72+16*c,-104],[86*s,68+75*c,-101],
        [67*s-22*c,68+63*c+22*s,-174],[11*s,68+9*c,-164]],12,5)
    }
    oval(root,0x8c3824,0,96,-108,62,12,48)
    for(const s of [-1,1]){
      tuft([[s*12,93,-137],[s*52,107,-166],[s*74,57,-178],[s*55,11,-167]],11,6,new T.Color(0xa94326),true)
      tuft([[s*5,191,54],[s*69,200,67],[s*105,120,53],[s*78,103,10]],12,6,new T.Color(0xb5a397))
    }
  }
  // Brush short silver hair back at the temples. The visitor's part is
  // broken up by longer waves that trail behind the ear.
  if(gray||tied||wet)for(let i=-14;i<=14;i++){
    const a=i/14,x=a*82,r=Math.sin(i*13.21)
    const part=wet?-20:gray?4:22
    const y=157-28*a*a+4*r
    const spread=gray?10:19
    tuft([[x,y,77-42*a*a],[x+(x-part)*.31,230-48*a*a+7*r,83-55*a*a],
      [x+spread*Math.sin(a*2)-8,246-70*a*a+9*r,-34],
      [x*.78-10,wet?68+12*r:130+12*r,-92+44*a*a]],wet?10:8,gray?5:4)
  }
  for(const s of [-1,1]){
    const len=tied?4:7
    for(let i=0;i<len;i++){
      const z=45-i*19
      const out=(gray?84:93)-z*z*.002+3*Math.cos(i*2)
      const lift=16*Math.cos(i*4+s)
      const end=(tied?99:gray?98:88)+lift
      const side=out-(z<0?z*z*.003:0)
      tuft([[s*42,182,z+9],[s*side,174+lift,z+10],[s*(side+6),121+lift,z-7],[s*(side-9),end,z-36]],15,6)
      if(young){
        tuft([[s*53,156,z],[s*(out-4),125,z],[s*side,120+lift,z],[s*(side+7),111+lift,z-30]],13,7)
      }
      if(wet){
        // Longer, damp hair falls past the ears instead of flaring up.
        tuft([[s*56,152,z],[s*(side+6),142,z+8],[s*(side-3),86,z-13],
          [s*(side-17+lift*.33),43+lift,z-31]],11,6)
        if(i<3)tuft([[s*42,163,61],[s*92,155,60],[s*78,80,61],[s*(61+i*9),38+lift,63]],7,5)
      }
    }
  }
  for(let i=0;i<13;i++){
    const x=76*Math.sin(i*2.4),r=15*Math.cos(i*2.6)
    const y=215-x*x*.006
    tuft([[x*.62,y-30,38],[x-23,y+10,20+r],[x+24,y+12,-62],[x+r,gray?99:86,-103+x*x*.005]],22,10)
    if(wet){
      tuft([[x*.78,y-19,-7],[x+12,157,-117],[x+6,71,-103+x*x*.006],[x-7,16+r,-87+x*x*.006]],17,8)
      continue
    }
    if(tied||gray)continue
    tuft([[x*.78,y-7,-9],[x+18,y-16,-79],[x-7,144+r,-117+x*x*.004],[x-16,61+r,-96+x*x*.006]],20,12)
    tuft([[x*.7,y-33,41],[x-10,y+22,59],[x-18,y+5+r*.4,7],[x-48,y-5+r*.6,14+r]],16,11)
  }
  // The occipital locks follow the curvature behind the ears. Their
  // roots sit inside the crown, so there is no seam as the head turns.
  for(let i=0;i<21&&!gray&&!tied;i++){
    const a=(i-10)*.115+.044*Math.sin(i*1.38),x=Math.sin(a),z=-Math.cos(a)
    const bend=Math.sin(i*1.87),nape=wet?18:48
    const tip=nape+12*bend+18*x*x
    tuft([[68*x,190,62*z],[113*x-19,166+13*bend,123*z],[98*x+9,95,118*z],
      [65*x+7*bend,tip,(wet?94:74)*z]],13,6)
    tuft([[55*x,180,72*z],[118*x+8,128+12*bend,128*z],[99*x-12,89,121*z],
      [85*x+13*bend,tip-5,95*z]],7,4)
  }
  if(young||wet){
    const fringe=young?[
      [[22,179,37],[8,251,72],[-76,172,104],[-107,148,62]],
      [[22,196,41],[-24,181,99],[-38,176,93],[-60,105,81]],
      [[-9,195,54],[-40,167,95],[-30,149,98],[-23,116,91]],
      [[18,207,43],[-20,167,96],[-5,134,98],[9,118,90]],
      [[8,195,54],[53,210,90],[35,169,92],[66,119,71]],
      [[31,183,35],[74,200,64],[73,146,75],[98,131,44]],
      [[17,182,26],[7,239,71],[-70,208,41],[-90,184,12]],
      [[-14,196,31],[-56,176,74],[-93,167,44],[-110,173,31]]
    ]:[
      [[-35,182,42],[0,217,81],[26,172,100],[66,140,76]],
      [[-35,180,44],[21,186,91],[4,151,96],[22,115,83]],
      [[-12,187,38],[-64,192,73],[-37,147,104],[-68,129,70]],
      [[-18,197,38],[-19,165,93],[-35,160,92],[-28,99,85]],
      [[-19,194,50],[-29,154,104],[20,102,93],[3,83,99]],
      [[36,182,41],[71,144,88],[54,122,87],[67,77,69]]
    ]
    for(const [i,row] of fringe.entries())tuft(row,wet?(i<3?11:5):(i%2?10:16),wet?6:8)
  }
  const g=topology(points,faces)
  g.setAttribute('hairRank',new T.Float32BufferAttribute(ranks,1))
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  mesh(root,g,new T.MeshPhongMaterial({vertexColors:true,side:T.DoubleSide,specular:0x100e0c,shininess:27}))
  const detail=new T.BufferGeometry()
  detail.setAttribute('hairRank',new T.Float32BufferAttribute(fibres,1))
  detail.setAttribute('position',new T.Float32BufferAttribute(strands,3))
  detail.setAttribute('color',new T.Float32BufferAttribute(tints,3))
  root.add(new T.LineSegments(detail,new T.LineBasicMaterial({vertexColors:true,transparent:true,opacity:gray?.25:.34,depthWrite:false})))
}
