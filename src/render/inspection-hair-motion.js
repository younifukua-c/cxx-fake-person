import * as T from '/three/three.module.js'
import {earShader,earClearance} from './inspection-ear-clearance.js'

// Measure the worn surface in spine space. Each row holds the depth at
// four distances from the centreline. Take the outer of the two sides so
// a strand stays supported even when a turn takes it across the spine.
const rows=17,step=20,base=100,spacing=44
const fittings=new WeakMap()
export function hairClothing(neck,coat,lining,pack){
  const worn={coat,lining,pack}
  fittings.set(neck,worn)
  return worn
}

function profile(root,space,out,skip){
  const point=new T.Vector3(),relative=new T.Matrix4(),local=space.matrixWorld.clone().invert()
  out.fill(0)
  let top=0
  function sample(o){
    if((o!==root&&!o.visible)||o===skip)return
    if(o.isMesh){
      const p=o.geometry.attributes.position
      relative.multiplyMatrices(local,o.matrixWorld)
      for(let i=0;i<p.count;i++){
        point.fromBufferAttribute(p,i).applyMatrix4(relative)
        const {x,y,z}=point
        if(y<base-step||z>-5||Math.abs(x)>165)continue
        const col=Math.min(3,Math.round(Math.abs(x)/spacing))
        const row=Math.min(rows-1,Math.max(0,Math.round((y-base)/step)))
        const k=row*4+col
        out[k]=Math.max(out[k],-z)
        if(col<3)top=Math.max(top,y)
      }
    }
    for(const child of o.children)sample(child)
  }
  if(root)sample(root)
  // Bridge gaps between cloth rings and ease the approach above a thick
  // lapel. Below a ledge gravity lets a lock fall almost vertically.
  for(let i=4;i<out.length;i++)out[i]=Math.max(out[i],out[i-4]-11)
  for(let i=out.length-5;i>=0;i--)out[i]=Math.max(out[i],out[i+4]-2.5)
  for(let i=0;i<out.length;i+=4){
    for(let j=2;j>=0;j--)out[i+j]=Math.max(out[i+j],out[i+j+1])
    for(let j=1;j<4;j++)out[i+j]=Math.max(out[i+j],out[i+j-1]-16)
  }
  return top
}

// Evaluate in the wearer's frame. Camera orbits never act as a wind force.
// A fixed root and a progressively freer span let wet tips fall behind
// the neck. The soft envelope follows the upper back under the collar.
export const drapeShader=`
  ${earShader}
  uniform mat4 strandToChest,chestToStrand;
  uniform vec3 midLag,tipLag;
  uniform vec4 clothDepth[${rows}];
  uniform float clothTop,bedroll;
  float clearanceAt(vec3 q){
    float h=clamp((q.y-${base}.)/${step}.,0.,${rows-1}.);
    int i=min(int(h),${rows-2});
    vec4 row=mix(clothDepth[i],clothDepth[i+1],h-float(i));
    float u=min(abs(q.x)/${spacing}.,3.);
    int j=min(int(u),2);
    return mix(row[j],row[j+1],u-float(j));
  }
  vec3 garmentDrape(vec3 p,float along,float trailing,float bundle){
    float back=1.-smoothstep(-64.,12.,p.z);
    float side=smoothstep(48.,86.,abs(p.x))*(1.-smoothstep(-6.,41.,p.z));
    float loose=max(back,side)*smoothstep(.02,.31,along);
    float spill=smoothstep(.06,.76,trailing);
    float start=52.+spill*(34.+bundle*12.);
    float drop=max(0.,start-p.y);
    if(drop*loose<.001)return p;
    // Gravity and the two damped rotations act before either contact.
    // A lock leaves the scalp tangentially. Its lighter end settles last.
    float flex=smoothstep(0.,103.,drop)*smoothstep(.06,.78,along);
    float endWeight=smoothstep(.42,1.,along+.07*bundle)*(.4+.6*trailing);
    vec3 lag=mix(midLag,tipLag,endWeight);
    p+=cross(lag,p-vec3(0.,96.,-24.))*flex*loose*(.91+.17*bundle);
    float curl=sin(drop*.034+2.2*bundle);
    p.xz+=vec2(3.6*curl,2.4*bundle)*spill*loose*smoothstep(0.,85.,drop);
    vec3 onBody=(strandToChest*vec4(p,1.)).xyz;
    vec3 axis=strandToChest[1].xyz;
    vec3 up=normalize(vec3(modelMatrix[0].y,modelMatrix[1].y,modelMatrix[2].y));
    vec3 hanging=mat3(strandToChest)*up;
    // Ease the tangent out of the scalp instead of pivoting the entire lock.
    float radius=24.+spill*(23.+8.*bundle);
    float arc=drop-radius*(1.-exp(-drop/radius));
    vec3 bent=onBody+(axis-hanging)*arc*.97;
    vec3 q=mix(onBody,bent,loose);
    // Apply contact *after* the loose/root blend. Scaling a correction by
    // strand length lets shorter layers emerge through the top of the roll.
    // A high collar can reach ear level. Ease into its contact field
    // instead of pulling one end of a temple segment across the ear.
    float reach=smoothstep(0.,46.+spill*(33.+6.*bundle),drop)*
      (1.-smoothstep(clothTop+5.,clothTop+69.+spill*20.,q.y));
    float rear=1.-smoothstep(-29.,14.,p.z);
    float sideFall=side*trailing*(1.-rear);
    float freeEnd=smoothstep(.0,.135,along);
    // Short locks run out of length at the top of the collar. Projecting
    // them all to its back edge used to stretch the nape into a shelf.
    // Let the short ends curl up and only drape long lengths over the roll.
    float backWeight=1.-smoothstep(-47.,17.,p.z);
    float rest=reach*freeEnd*backWeight*(1.-spill);
    float rim=clothTop+4.-.11*abs(q.x)+2.6*sin(.14*p.x+.018*p.y);
    float rise=rim-q.y;
    float support=smoothstep(-31.,8.,q.z+clearanceAt(q));
    float bend=rest*support*.5*(rise+sqrt(rise*rise+196.));
    q.y+=bend;
    q.z-=min(14.,.21*bend);
    float contact=reach*freeEnd*min(1.,rear+sideFall)*spill;
    if(contact>.0001){
      // Side locks first travel around the ear, outside the raised roll,
      // then down over the shoulder. Do not drag the temples straight back.
      float flank=smoothstep(39.,70.,abs(q.x))*(1.-smoothstep(30.,98.,-p.z));
      // Let the back locks narrow again past the shoulder, with a few
      // separate tips rather than a squared-off curtain.
      float tail=smoothstep(.66,1.,along);
      q.x+=sign(p.x)*contact*flank*(16.+4.*bundle-7.*tail);
      float depth=clearanceAt(q)-flank*max(0.,q.y-clothTop+54.)*.57;
      float gap=q.z+depth+6.;
      // Leave air in the curls rather than flattening every point onto
      // the same plane. A soft maximum keeps the tangent continuous.
      q.z-=contact*(.5*(gap+sqrt(gap*gap+64.))+
        (7.+3.*bundle)*smoothstep(0.,64.,gap)+2.*sin(p.x*.12+p.y*.038+bundle));
      // Long tips rest on the bedroll before spilling over its far side.
      float fold=max(0.,371.-q.y)*bedroll*contact;
      float over=min(fold,clamp(211.+q.z,0.,122.));
      q.z-=over;
      q.y+=over;
    }
    return (chestToStrand*vec4(q,1.)).xyz;
  }
  vec3 hangingStrand(vec3 p,float along,float trailing,float bundle){
    return aroundEar(garmentDrape(p,along,trailing,bundle),along);
  }
  vec3 hangingStrand(vec3 p,float along,float trailing){
    return hangingStrand(p,along,trailing,0.);
  }
`

// Small-angle response to a change in head orientation. Solve the damped
// oscillator analytically so the decay does not depend on the frame rate.
function swing(decay,frequency,limit){
  const angle=new T.Vector3(),speed=new T.Vector3(),start=new T.Vector3()
  function advance(delta,dt){
    start.copy(angle).add(delta).clampLength(0,limit)
    const e=Math.exp(-decay*dt),c=e*Math.cos(frequency*dt),s=e*Math.sin(frequency*dt)/frequency
    angle.copy(start).multiplyScalar(c+decay*s).addScaledVector(speed,s)
    speed.multiplyScalar(c-decay*s).addScaledVector(start,-(decay*decay+frequency*frequency)*s)
  }
  function reset(){angle.setScalar(0);speed.setScalar(0)}
  return {angle,advance,reset}
}

export function strandFrames(head,surface){
  const ears=earClearance(surface)
  const forward=new T.Matrix4(),inverse=new T.Matrix4()
  const orientation=new T.Quaternion(),prior=new T.Quaternion(),delta=new T.Quaternion()
  const turn=new T.Vector3(),mid=swing(14,11,.055),tip=swing(8,9,.105)
  const uniforms={...ears.uniforms,strandToChest:{value:forward},chestToStrand:{value:inverse},
    midLag:{value:mid.angle},tipLag:{value:tip.angle},
    clothDepth:{value:new Float32Array(rows*4)},clothTop:{value:0},bedroll:{value:0}}
  const jacket=new Float32Array(rows*4),shirt=new Float32Array(rows*4)
  let lastTime,lastGarment,revision,cut,jacketTop,shirtTop
  function update(){
    ears.update()
    forward.multiplyMatrices(head.parent.matrix,head.matrix)
    inverse.copy(forward).invert()
    const {poseTime,posePaused}=head.parent.userData
    const worn=fittings.get(head.parent)
    if(worn){
      const {coat,lining,pack,training}=worn
      const garment=training?.visible?training:lining
      const stamp=garment?.geometry?.attributes.position.version
      if(garment!==lastGarment||revision!==stamp||cut!==worn.cut){
        jacketTop=profile(coat,coat,jacket,pack)
        shirtTop=profile(garment,head.parent.parent,shirt)
        lastGarment=garment;revision=stamp;cut=worn.cut
      }
      const release=training?.visible?1:worn.release??+!coat.visible
      const depth=uniforms.clothDepth.value
      for(let i=0;i<depth.length;i++)depth[i]=T.MathUtils.lerp(jacket[i],shirt[i],release)
      uniforms.clothTop.value=T.MathUtils.lerp(jacketTop,shirtTop,release)
      uniforms.bedroll.value=pack?.visible?1-release:0
    }
    head.getWorldQuaternion(orientation)
    const dt=poseTime-lastTime
    // Integrate once per simulation tick, including when the renderer
    // submits a second pass. Pausing or seeking must not produce a kick.
    if(!posePaused&&dt>0&&dt<.18){
      delta.copy(orientation).invert().multiply(prior)
      turn.set(delta.x,delta.y,delta.z).multiplyScalar(delta.w<0?-2:2)
      mid.advance(turn,dt);tip.advance(turn,dt)
    }else if(dt!==0||!orientation.equals(prior)){
      mid.reset();tip.reset()
    }
    prior.copy(orientation)
    lastTime=poseTime
  }
  return {uniforms,update}
}
