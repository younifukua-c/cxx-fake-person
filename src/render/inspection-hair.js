import * as T from '/three/three.module.js'
import {oval} from './sculpt.js'
import {rangerLocks} from './inspection-locks.js'

// Trace horizontal sections of this person's scalp. Sample once on load,
// interpolate between slices at the roots and tips of the individual locks.
function scalp(surface){
  const {position:p}=surface.geometry.attributes,idx=surface.geometry.index.array
  const steps=128,rows=75,tau=Math.PI*2
  const top=Math.max(...p.array.filter((_,i)=>i%3===1))
  const radii=new Float32Array(steps*rows)
  const height=row=>top-.1-240*row/(rows-1)
  const a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3()
  for(let k=0;k<idx.length;k+=3){
    a.fromBufferAttribute(p,idx[k]);b.fromBufferAttribute(p,idx[k+1]);c.fromBufferAttribute(p,idx[k+2])
    const end=Math.min(rows-1,Math.floor((top-.1-Math.min(a.y,b.y,c.y))/240*(rows-1)))
    for(let r=Math.max(0,Math.ceil((top-.1-Math.max(a.y,b.y,c.y))/240*(rows-1)));r<=end;r++){
      const y=height(r),cross=[]
      for(const [v,w] of [[a,b],[b,c],[c,a]]){
        if((v.y>y)===(w.y>y))continue
        const f=(y-v.y)/(w.y-v.y)
        cross.push([v.x+(w.x-v.x)*f,v.z+(w.z-v.z)*f+16])
      }
      if(cross.length!==2)continue
      const [[x,z],[ex,ez]]=cross
      const count=Math.max(1,Math.ceil(Math.hypot(x-ex,z-ez)*1.4))
      for(let j=0;j<=count;j++){
        const u=x+(ex-x)*j/count,v=z+(ez-z)*j/count
        const col=(Math.round(steps*Math.atan2(u,v)/tau)+steps)%steps
        const dist=Math.hypot(u,v),i=r*steps+col
        radii[i]=Math.max(radii[i],dist)
      }
    }
  }
  for(let r=0;r<rows;r++){
    for(let col=0;col<steps;col++){
      const i=r*steps+col
      if(!radii[i])radii[i]=r>0?radii[i-steps]:4
    }
  }
  const lerp=T.MathUtils.lerp
  return (f,t,lift)=>{
    const col=(t/tau+3)%1*steps,r=Math.min(rows-1.01,Math.max(.06,f*(rows-1)))
    const column=Math.floor(col),row=Math.floor(r)
    const radius=i=>lerp(radii[i*steps+column],radii[i*steps+(column+1)%steps],col-column)
    const d=lerp(radius(row),radius(row+1),r-row)+lift*Math.min(1,Math.sqrt(f)*2.7)
    return [d*Math.sin(t),height(r)+lift*Math.max(0,1-f*3.7),d*Math.cos(t)-16]
  }
}

export function groom(parent,id,surface){
  const points=[],colors=[]
  const gray=id==='dad',tied=id==='mom'
  const base=new T.Color(gray?0x77726e:tied?0x34251f:0x121316)
  let seed=18
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  function lock(path,color){
    for(let i=1;i<path.length;i++){
      points.push(...path[i-1],...path[i])
      colors.push(...color,...color)
    }
  }
  const at=scalp(surface)
  const edge=a=>.196+.45*T.MathUtils.smoothstep(Math.abs(a),.25,2.67)+.123*T.MathUtils.smoothstep(Math.abs(a),1.96,3)
    +(id==='gu'?.15*Math.exp(-(((Math.abs(a)-1.31)*5.1)**2)):0)
  const silver=new T.Color(0x887c70)
  for(let i=0;i<7100;i++){
    const start=(rand()*2-1)*Math.PI,side=start<0?-1:1
    const f=.004+rand()**1.1*edge(start)
    const length=(gray?.046:tied?.104:.096)*(1+rand()*1.1)
    const depth=(gray?6.3:tied?4.9:12.4)*rand()**1.4
    const tint=(gray||rand()<.042?silver:base).clone().multiplyScalar(.24+rand()**2*2.05)
    const path=[]
    const sweep=(.16+.62*rand())*(gray?.43:1)
    const wave=rand()*Math.PI*2
    for(let j=0;j<=9;j++){
      const t=j/9
      const a=start+side*sweep*t+(gray?.065:tied?.032:.105)*Math.sin(t*5+wave)
      const y=f+t*length
      if(y>edge(a)+.056*rand()||y>.874)break
      const offset=depth*Math.sin(t*2.65)+.28+.82*Math.sin(6*t+wave)
      path.push(at(y,a,offset))
    }
    lock(path,tint.toArray())
  }
  if(!gray&&!tied){
    rangerLocks(at,lock,rand)
    // Curved bundles pass in front of the forehead and behind each ear.
    // Individual flyaways catch the two contrasting porch lights.
    const fringe=[
      [[-22,184,55],[-30,162,83],[-23,133,97],[-16,106,100],[-20,74,98]],
      [[13,194,32],[5,159,86],[-9,137,96],[-3,115,100],[-9,90,98]],
      [[-29,185,43],[-49,165,68],[-44,136,83],[-39,113,82],[-46,92,79]],
      [[28,184,44],[50,154,76],[53,126,78],[65,101,66],[63,78,65]],
      [[55,156,44],[68,140,53],[78,113,48],[77,83,44],[72,58,42]]
    ]
    for(const knots of fringe){
      for(let h=0;h<38;h++){
        const shift=(rand()-.5)*15
        const curve=new T.CatmullRomCurve3(knots.map(([x,y,z],j)=>
          new T.Vector3(x+shift*(1.3-.21*j)+rand()*5-2,y+rand()*8,z+rand()*4-2)))
        const limit=.36+.63*rand()**1.6
        const path=Array.from({length:24},(_,j)=>curve.getPoint(j*limit/23).toArray())
        lock(path,(h===1?silver:base).toArray())
      }
    }
    for(const s of [-1,1]){
      // Damp, tapered sideburns grow down from the temple in front of the ear.
      for(let k=0;k<680;k++){
        const a=1.12+rand()*.35,from=.24+rand()*.10
        const to=.48+.132*rand()-.092*((a-1.32)/.19)**2
        const path=[]
        for(let j=0;j<=14;j++){
          const t=j/14
          path.push(at(from+(to-from)*t,s*(a-.13*(1-t)+.016*Math.sin(t*6+k)),.8+2.1*Math.sin(t*3)))
        }
        lock(path,(rand()<.013?silver:base).toArray())
      }
      for(let k=0;k<320;k++){
        const a=s*(.62+rand()*.53),start=.08+rand()*.1,end=edge(a)+.10*rand()
        const path=[]
        for(let j=0;j<16;j++){
          const t=j/15
          path.push(at(start+(end-start)*t,a+s*.24*t,1+4*Math.sin(t*3)))
        }
        lock(path,base.clone().multiplyScalar(.65+rand()*.8).toArray())
      }
    }
    for(let i=0;i<650;i++){
      const start=rand()*6.28-3.14,s=start<0?-1:1
      const f=rand()*.74*edge(start),length=.11+rand()*.23,phase=rand()*6.28
      const path=[],lift=5+rand()**2*16
      for(let j=0;j<18;j++){
        const t=j/17,a=start+s*(t*.63+.15*Math.sin(phase+t*6)),v=f+t*length
        if(v>edge(a)+.07)break
        path.push(at(v,a,lift*Math.sin(t*2.9)+1))
      }
      lock(path,(rand()<.09?new T.Color(start<0?0x507387:0x845234):base).toArray())
    }
  }
  if(tied){
    oval(parent,0x231919,0,66,-108,55,48,51)
    for(let k=0;k<450;k++){
      const path=[],start=(rand()-.5)*2.7
      const a=rand()*Math.PI*2
      for(let j=0;j<=14;j++){
        const t=j/14,b=a+t*2.6,c=start+.33*Math.sin(t*3.4)
        path.push([56*Math.sin(b)*Math.cos(c),66+49*Math.sin(c),-108+52*Math.cos(b)*Math.cos(c)])
      }
      lock(path,base.clone().multiplyScalar(.25+rand()**3*2.6).toArray())
    }
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(points,3))
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  const hair=new T.LineSegments(geometry,new T.LineBasicMaterial({vertexColors:true,transparent:true,opacity:.34,depthWrite:false}))
  hair.raycast=()=>{}
  parent.add(hair)
}
