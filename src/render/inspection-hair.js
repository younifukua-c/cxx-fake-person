import * as T from '/three/three.module.js'
import {oval} from './sculpt.js'
import {rangerLocks} from './inspection-locks.js'
import {drapeShader,strandFrames} from './inspection-hair-motion.js'
import {earSteps,earClearance,earShader} from './inspection-ear-clearance.js'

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

// A narrow reflection runs across a lock as the viewer walks around it.
// Interpolate the slope between segments so the gleam follows the curl.
function wetHair(material,geometry,drape){
  const p=geometry.attributes.position,tangents=new Float32Array(p.array.length)
  const axis=new T.Vector3(),start=new T.Vector3(),previous=new T.Vector3()
  for(let i=0;i<p.count;i+=2){
    start.fromBufferAttribute(p,i)
    axis.fromBufferAttribute(p,i+1).sub(start).normalize()
    axis.toArray(tangents,i*3);axis.toArray(tangents,(i+1)*3)
    if(i&&previous.fromBufferAttribute(p,i-1).equals(start)){
      axis.add(previous.fromArray(tangents,(i-1)*3)).normalize()
      axis.toArray(tangents,i*3);axis.toArray(tangents,(i-1)*3)
    }
  }
  geometry.setAttribute('flow',new T.BufferAttribute(tangents,3))
  material.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,drape.uniforms)
    shader.vertexShader=drapeShader+'attribute vec3 flow; attribute float along,trailing;\n'+shader.vertexShader
      .replace('#include <begin_vertex>','#include <begin_vertex>\ntransformed=hangingStrand(position,along,trailing);')
      .replace('#include <color_vertex>',`
      #include <color_vertex>
      vec3 point=hangingStrand(position,along,trailing);
      vec3 fiber=normalize(normalMatrix*(hangingStrand(position+flow,along,trailing)-point));
      vec3 pos=(modelViewMatrix*vec4(point,1.)).xyz;
      vec3 view=normalize(-pos);
      vec3 lantern=normalize(mat3(viewMatrix)*vec3(1.,.53,.48)+view);
      vec3 sky=normalize(mat3(viewMatrix)*vec3(-.8,1.,-.82)+view);
      float sun=dot(fiber,lantern);
      float moon=dot(fiber,sky);
      float sheen=smoothstep(54.,188.,position.y);
      float halfLight=smoothstep(-72.,84.,position.x);
      vColor.rgb+=(.18+.82*sheen)*(
        vec3(.036,.022,.011)*exp(-66.*sun*sun)*halfLight+
        vec3(.013,.025,.041)*exp(-49.*moon*moon)*(1.-halfLight));
    `)
  }
}

export function groom(parent,id,surface){
  const points=[],colors=[],along=[],trailing=[]
  const gray=id==='dad',tied=id==='mom'
  const base=new T.Color(gray?0x77726e:tied?0x34251f:0x121316)
  let seed=18
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  function lock(path,color){
    if(path.length<2)return
    const spill=T.MathUtils.smoothstep(-path[path.length-1][1],63,132)
    for(let i=1;i<path.length;i++){
      let a=path[i-1]
      const end=path[i],steps=earSteps(...a,...end)
      for(let k=1;k<=steps;k++){
        const b=k===steps?end:a.map((v,j)=>T.MathUtils.lerp(v,end[j],1/(steps+1-k)))
        points.push(...a,...b)
        if(id==='gu'){
          const from=(i-1+(k-1)/steps)/(path.length-1),to=(i-1+k/steps)/(path.length-1)
          along.push(from,to)
          trailing.push(spill,spill)
          const fade=t=>1-.95*T.MathUtils.smoothstep(t,.62,1)
          colors.push(...color,fade(from),...color,fade(to))
        }else colors.push(...color,...color)
        a=b
      }
    }
  }
  const at=scalp(surface)
  const edge=a=>.196+.45*T.MathUtils.smoothstep(Math.abs(a),.25,2.67)+.123*T.MathUtils.smoothstep(Math.abs(a),1.96,3)
    +(id==='gu'?.15*Math.exp(-(((Math.abs(a)-1.31)*5.1)**2)):0)
  const silver=new T.Color(0x887c70)
  const undercoat=id==='gu'?4100:7100
  for(let i=0;i<undercoat;i++){
    const start=(rand()*2-1)*Math.PI,side=start<0?-1:1
    const f=.004+rand()**1.1*edge(start)
    const length=(gray?.046:tied?.104:.096)*(1+rand()*1.1)
    const depth=(gray?6.3:tied?4.9:12.4)*rand()**1.4
    const tint=(gray||rand()<.042?silver:base).clone().multiplyScalar(.24+rand()**2*2.05)
    const path=[]
    const sweep=(.16+.62*rand())*(gray?.43:id==='gu'?.57:1)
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
  if(id==='gu')rangerLocks(at,lock,rand)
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
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,id==='gu'?4:3))
  const material=new T.LineBasicMaterial({vertexColors:true,transparent:true,opacity:.34,depthWrite:false})
  const hair=new T.LineSegments(geometry,material)
  if(id==='gu'){
    const drape=strandFrames(parent,surface)
    geometry.setAttribute('along',new T.Float32BufferAttribute(along,1))
    geometry.setAttribute('trailing',new T.Float32BufferAttribute(trailing,1))
    wetHair(material,geometry,drape)
    hair.onBeforeRender=drape.update
  }else{
    const ears=earClearance(surface)
    hair.onBeforeRender=ears.update
    material.onBeforeCompile=shader=>{
      Object.assign(shader.uniforms,ears.uniforms)
      shader.vertexShader=earShader+shader.vertexShader.replace('#include <begin_vertex>',
        'vec3 transformed=aroundEar(position,0.);')
    }
  }
  hair.raycast=()=>{}
  parent.add(hair)
}
