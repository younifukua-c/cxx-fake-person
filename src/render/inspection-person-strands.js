import * as T from '/three/three.module.js'
import {dailyHair} from './miniature-strands.js'
import {earSteps} from './inspection-ear-clearance.js'
import {drapeShader} from './inspection-hair-motion.js'

// Keep the part, fringe, colour streaks and individual flyaways of the
// daily cut. Each pair of ribbon edges supplies a centre and half-width.
// The GPU fans out individual filaments without copying the entire guide.
export function closeStrands(id){
  const {positions,colors,indices}=dailyHair(null,id)
  const points=positions.length/6
  const count=points-indices.length/6
  const split=new Uint8Array(points)
  const starts=new Uint32Array(count+1)
  let size=points,strand=0,edge=0
  for(let j=0;j<points;j++){
    const k=j*6
    if(edge===indices.length||indices[edge]!==j*2-2){
      starts[strand++]=j
      split[j]=1
    }else{
      split[j]=earSteps(positions[k-6],positions[k-5],positions[k-4],positions[k],positions[k+1],positions[k+2])
      size+=split[j]-1
      edge+=6
    }
  }
  starts[count]=points
  const position=new Float32Array(size*3),width=new Float32Array(position.length)
  const tangent=new Float32Array(position.length),tint=new Float32Array(position.length)
  const phase=new Float32Array(size*2),index=new Uint32Array((size-count)*2)
  let n=0,m=0
  for(let i=0;i<count;i++){
    const start=starts[i],end=starts[i+1]-1
    const seed=(Math.imul(i+7,2654435761)>>>0)/4294967296
    for(let j=start;j<=end;j++){
      const prev=Math.max(j-1,start)*6,next=Math.min(j+1,end)*6
      for(let step=1;step<=split[j];step++,n++){
        const t=step/split[j]
        for(let a=0;a<3;a++){
          const k=j*6+a,b=prev+a,c=next+a
          const left=T.MathUtils.lerp(positions[b],positions[k],t)
          const right=T.MathUtils.lerp(positions[b+3],positions[k+3],t)
          position[n*3+a]=(left+right)*.5
          width[n*3+a]=(right-left)*.5
          tangent[n*3+a]=(positions[c]+positions[c+3]-positions[b]-positions[b+3])*.5
          tint[n*3+a]=T.MathUtils.lerp(colors[b],colors[k],t)
        }
        phase[2*n]=(j-start-1+t)/(end-start)
        phase[2*n+1]=seed
        if(j>start){index[m++]=n-1;index[m++]=n}
      }
    }
  }
  const geo=new T.InstancedBufferGeometry()
  for(const [name,data] of Object.entries({position,halfWidth:width,hairFlow:tangent,hairTint:tint}))
    geo.setAttribute(name,new T.BufferAttribute(data,3))
  geo.setAttribute('lockPhase',new T.BufferAttribute(phase,2))
  const fibres=9
  const offsets=Float32Array.from({length:fibres},(_,i)=>i/(fibres-1)*2-1)
  geo.setAttribute('fibre',new T.InstancedBufferAttribute(offsets,1))
  geo.instanceCount=fibres
  geo.setIndex(new T.BufferAttribute(index,1))
  return geo
}

// Draw on the studio's living scalp. Reuse its actual ear map, clothing
// clearance and angular spring, including during a change of clothes.
export const strandShader=`
  ${drapeShader}
  attribute vec3 halfWidth,hairFlow,hairTint;
  attribute vec2 lockPhase;
  attribute float fibre;
  uniform float hairWater;
  varying vec4 strand;
  void main(){
    float t=lockPhase.x,seed=lockPhase.y;
    float phase=6.283185*fract(seed*13.7+fibre*.732);
    vec3 dir=normalize(hairFlow+vec3(.0001));
    vec3 n=normalize(position-vec3(0.,106.,-17.));
    float freeTip=smoothstep(.58,1.,t);
    float spread=fibre+.17*sin(t*6.1+phase)+.43*freeTip*cos(phase);
    vec3 offset=spread*halfWidth+n*(.38*sin(phase+3.6*t)+freeTip*.91*cos(phase));
    vec3 p=position+offset*(1.-.23*hairWater);
    float bundle=sin(6.283185*seed);
    p=hangingStrand(liftCrown(p,t,seed),t,0.,bundle);
    vec3 f=normalize(normalMatrix*dir);
    vec3 m=(modelViewMatrix*vec4(p,1.)).xyz;
    vec3 view=normalize(-m);
    vec3 key=normalize(vec3(-.72,.58,.8)+view);
    vec3 rim=normalize(vec3(.83,.34,-.55)+view);
    float a=dot(f,key)+.052*cos(phase),b=dot(f,rim)-.074;
    float facing=.33+.67*smoothstep(-.51,.64,dot(normalMatrix*n,view));
    float variation=.87+.19*cos(phase);
    float gloss=mix(42.,74.,hairWater);
    vec3 sheen=vec3(.031,.028,.023)*exp(-gloss*a*a)+vec3(.013,.017,.024)*exp(-57.*b*b);
    vec3 pigment=hairTint*(1.-.24*hairWater)*(.74+.26*facing);
    float fade=(.55+.45*smoothstep(0.,.12,t))*(1.-.85*freeTip);
    strand=vec4(variation*(pigment+facing*sheen*(1.+.42*hairWater)),.52*fade);
    gl_Position=projectionMatrix*vec4(m,1.);
  }
`
