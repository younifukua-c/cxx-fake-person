import {surface} from './estate-surfaces.js'
import {ShaderChunk} from '/three/three.module.js'

// Stations run from the heel of each twig to its tip. Tapered borders
// avoid cones and bare wood in the neighbouring atlas islands.
const upright=[[95,310,14],[91,179,66],[88,23,56]]
const lateral=[[455,332,5],[551,301,61],[666,301,58]]
const uv=(x,y)=>[x/700,1-y/700]
const cells=[upright,lateral].map((strip,i)=>strip.map(([u,v,r])=>
  [-1,0,1].map(side=>i?uv(u,v+side*r):uv(u+side*r,v))))

export function pineMaterial(){
  const mat=surface('pine-sprig',{leaves:true,prop:true,normal:.68,rough:.94})
  mat.name='Pine shoots'
  mat.alphaTest=.31
  mat.metalness=0
  mat.metalnessMap=null
  return mat
}

// Both maps use the very same texture and UV transform. Keep Three's
// lighting equations, reusing the sample already read for roughness.
export function shareNeedleChannels(mat,shader){
  if(!mat.aoMap||mat.aoMap!==mat.roughnessMap)return
  const {aomap_fragment:ao,roughnessmap_fragment:roughness}=ShaderChunk
  if(!roughness.includes('vec4 texelRoughness')||!shader.fragmentShader.includes('#include <roughnessmap_fragment>'))return
  shader.fragmentShader=shader.fragmentShader.replace('#include <aomap_fragment>',
    ao.replace('texture2D( aoMap, vAoMapUv )','texelRoughness'))
}

// Both window shaders use this atlas. The solid cone islands must not
// cover the room when the canopy moves across the glass.
export const reflectedNeedles=`
  vec2 sprigUV(vec2 p){
    vec2 q=fract(p*2.);
    float w=mix(14.,63.,smoothstep(0.,.43,q.y));
    return vec2(94.-6.*q.y+(2.*q.x-1.)*w,390.+287.*q.y)/700.;
  }
`

function spray(leaves,root,yaw,lift,length,roll,cell,tint){
  const dx=Math.sin(yaw),dz=Math.cos(yaw)
  const half=length*(cell?.33:.239)
  for(let i=0;i<3;i++){
    const f=i*.5
    const rise=length*(f*lift+(i===1?.063:0))
    for(let h=-1;h<=1;h++){
      const span=h*half*(i===0?.19:i===1?1:.91)
      const q=root.clone()
      q.x+=dx*length*f+dz*span
      q.z+=dz*length*f-dx*span
      q.y+=rise+span*roll-Math.abs(span)*.21
      const [u,v]=cells[cell][i][h+1]
      const k=leaves.add(q,u,v,tint)
      if(h>-1&&i)leaves.join(k,3)
    }
  }
}

export function branchSprays(leaves,base,elbow,tip,a,tilt,radius,i,tint){
  const {sin,cos,PI}=Math
  const rows=radius>83?12:7
  for(let j=0;j<rows;j++){
    const f=(j+.65)/rows,side=j%2?-1:1
    const p=f<.5?base.clone().lerp(elbow,2*f):elbow.clone().lerp(tip,2*f-1)
    const yaw=a+side*(1.12-.5*f+.18*sin(i*5.7+j))
    const reach=radius*(.29+.18*sin(PI*f))*(.94+.12*cos(i+j*4))
    spray(leaves,p,yaw,tilt*.54+.095+.28*sin(i+j*2.3),reach,side*.44,(i+(j>>1))%2,tint)
  }
  spray(leaves,tip,a,tilt+.3,radius*.27,.3*cos(i),0,tint)
}
