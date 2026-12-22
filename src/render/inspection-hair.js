import * as T from '/three/three.module.js'
import {faceRing} from './miniature-profile.js'
import {oval} from './sculpt.js'

export function napeDepth(f,a){
  const d=(f-.72)/.116
  return 24*T.MathUtils.smoothstep(Math.abs(a),1.76,2.65)*Math.exp(-d*d)
}

// Follow the actual scalp instead of placing a separate hair cap over it.
export function groom(parent,id){
  const points=[],colors=[]
  const gray=id==='dad',tied=id==='mom'
  const base=new T.Color(gray?0x77726e:tied?0x392822:0x241c1a)
  let seed=18
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  function lock(path,color){
    for(let i=1;i<path.length;i++){
      points.push(...path[i-1],...path[i])
      colors.push(...color,...color)
    }
  }
  const ringCache=new Map()
  function at(f,theta,amount){
    const step=Math.max(2,Math.round(f*1024))
    if(!ringCache.has(step))ringCache.set(step,faceRing(id,step/1024))
    const {x,y,z,width}=ringCache.get(step)(theta)
    const d=1+amount*.009
    return [x*d*width,y+Math.max(0,(.35-f)*2.9)*amount,z*d+5-napeDepth(f,theta)]
  }
  for(let i=0;i<2750;i++){
    const start=rand()*Math.PI*2-Math.PI
    const f=.018+rand()*(.165+.3*Math.sin(start/2)**2)
    const side=start<0?-1:1
    const length=gray?.057+rand()*.042:.09+rand()*.226
    const depth=(gray?2.8:tied?3:6.2)*rand()**2
    const tint=(gray||rand()<.035?new T.Color(0x8b8279):base).multiplyScalar(.48+rand()**2*1.87)
    const path=[]
    const sweep=(.23+.44*rand())*(gray?.48:1)
    for(let j=0;j<=9;j++){
      const t=j/9
      const a=start+side*sweep*t+.063*Math.sin(t*5+i)
      const edge=.22+.52*Math.sin(a*.5)**2
      const y=f+t*length
      const offset=depth*Math.sin(t*2.68)+.36+.77*Math.sin(7*t+i)
      if(y>edge&&Math.abs(a)<1.88)break
      path.push(at(y,a,offset))
    }
    lock(path,tint.toArray())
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
  const hair=new T.LineSegments(geometry,new T.LineBasicMaterial({vertexColors:true,transparent:true,opacity:.25,depthWrite:false}))
  hair.raycast=()=>{}
  parent.add(hair)
}
