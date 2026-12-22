import * as T from '/three/three.module.js'
import {mesh,topology,oval} from './sculpt.js'

// Each tuft follows a cubic spine, lenticular at the root and tapered
// to a fine point. Vary the ridges across a lock, not the whole scalp.
export function hairSculpt(root,id,base){
  const points=[],faces=[],colors=[]
  const gray=id==='dad',tied=id==='mom',young=id==='zhou',wet=id==='gu'
  const color=new T.Color(base).multiplyScalar(gray?1.12:1.28)
  const v=coords=>new T.Vector3(...coords)
  let index=0
  function tuft(nodes,width,depth,pigment=color){
    const path=new T.CubicBezierCurve3(...nodes.map(v))
    const shade=(gray?.78:1.03)+.28*Math.sin(++index*17)
    const steps=12,count=12
    for(let j=0;j<=steps;j++){
      const t=j/steps
      const p=path.getPoint(t),forward=path.getTangent(t)
      const across=forward.clone().cross(v([p.x,(p.y-117)*.9,p.z+12])).normalize()
      const normal=across.clone().cross(forward).normalize()
      const size=(1-t*t)*(.69+.31*Math.sin(t*5))+.012
      for(let k=0;k<count;k++){
        const a=k*Math.PI*2/count
        const h=Math.cos(a)
        const pos=p.clone().addScaledVector(across,Math.sin(a)*width*size)
          .addScaledVector(normal,h*depth*size)
        points.push(...pos.toArray())
        const grain=(.87+.23*Math.cos(k*7.45+index)+.25*h+.14*Math.sin(t*7+index))*shade
        colors.push(pigment.r*grain,pigment.g*grain,pigment.b*grain)
        const m=points.length/3-1,n=k===count-1?m+1-count:m+1
        if(j)faces.push(m-count,m,n,n,n-count,m-count)
      }
    }
  }
  if(tied){
    oval(root,base,0,68,-110,60,53,54)
    oval(root,0x8c3824,0,96,-108,62,12,48)
    for(const s of [-1,1]){
      tuft([[s*12,93,-137],[s*52,107,-166],[s*74,57,-178],[s*55,11,-167]],11,6,new T.Color(0xa94326))
      tuft([[s*5,191,54],[s*69,200,67],[s*105,120,53],[s*78,103,10]],12,6,new T.Color(0xb5a397))
    }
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
      [[17,182,26],[7,255,71],[-70,223,41],[-99,217,12]],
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
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  mesh(root,g,new T.MeshPhongMaterial({vertexColors:true,side:T.DoubleSide,specular:0x211b18,shininess:20}))
}
