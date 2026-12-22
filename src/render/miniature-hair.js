import * as T from '/three/three.module.js'
import {mesh,topology,oval} from './sculpt.js'

// Each tuft follows a cubic spine, lenticular at the root and tapered
// to a fine point. Vary the ridges across a lock, not the whole scalp.
export function hairSculpt(root,id,base){
  const points=[],faces=[],colors=[]
  const gray=id==='dad',tied=id==='mom',young=id==='zhou'
  const color=new T.Color(base).multiplyScalar(gray?1.12:1.28)
  const v=coords=>new T.Vector3(...coords)
  let index=0
  function tuft(nodes,width,depth){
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
        const grain=(.86+.19*Math.cos(k*7.45+index)+.31*h+.18*Math.sin(t*7))*shade
        colors.push(color.r*grain,color.g*grain,color.b*grain)
        const m=points.length/3-1,n=k===count-1?m+1-count:m+1
        if(j)faces.push(m-count,m,n,n,n-count,m-count)
      }
    }
  }
  if(tied)oval(root,base,0,73,-103,58,51,52)
  for(const s of [-1,1]){
    const len=tied?4:7
    for(let i=0;i<len;i++){
      const z=45-i*19
      const out=(gray?84:93)-z*z*.002+3*Math.cos(i*2)
      const lift=16*Math.cos(i*4+s)
      const end=(tied?87:gray?91:82)+lift
      tuft([[s*42,182,z+9],[s*out,173+lift,z+10],[s*(out+10),118+lift,z-7],[s*(out-1),end,z-40]],21,9)
      if(!gray&&!tied){
        tuft([[s*53,156,z],[s*(out-4),125,z],[s*out,120+lift,z],[s*(out+12),106+lift,z-36]],12,7)
      }
    }
  }
  for(let i=0;i<13;i++){
    const x=76*Math.sin(i*2.4),r=15*Math.cos(i*2.6)
    const y=215-x*x*.006
    tuft([[x*.62,y-30,38],[x-23,y+10,20+r],[x+24,y+12,-62],[x+r,gray?99:86,-103+x*x*.005]],22,10)
    if(tied||gray)continue
    tuft([[x*.78,y-7,-9],[x+18,y-16,-79],[x-7,144+r,-117+x*x*.004],[x-16,61+r,-96+x*x*.006]],20,12)
    tuft([[x*.7,y-33,41],[x-10,y+22,59],[x-18,y+5+r*.4,7],[x-48,y-5+r*.6,14+r]],16,11)
  }
  if(young||id==='gu'){
    const fringe=young?[
      [[21,179,37],[9,227,78],[-61,186,98],[-96,137,74]],
      [[22,196,41],[-24,181,99],[-38,176,93],[-60,105,81]],
      [[-9,195,54],[-40,167,95],[-30,149,98],[-25,100,91]],
      [[18,204,43],[-20,167,96],[-5,134,98],[9,117,90]],
      [[8,195,54],[53,210,90],[35,169,92],[66,119,71]],
      [[31,183,35],[74,200,64],[73,146,75],[98,131,44]],
      [[-14,196,31],[-56,176,74],[-93,167,44],[-110,173,31]]
    ]:[
      [[-35,182,42],[0,217,81],[26,172,100],[66,140,76]],
      [[-35,180,44],[21,186,91],[4,151,96],[22,115,83]],
      [[-12,187,38],[-64,192,73],[-37,147,104],[-68,129,70]],
      [[-18,197,38],[-19,165,93],[-35,160,92],[-28,119,85]]
    ]
    for(const [i,row] of fringe.entries())tuft(row,i%2?13:19,10)
  }
  const g=topology(points,faces)
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  mesh(root,g,new T.MeshPhongMaterial({vertexColors:true,side:T.DoubleSide,specular:0x211b18,shininess:20}))
}
