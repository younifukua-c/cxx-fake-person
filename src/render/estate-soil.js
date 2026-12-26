import * as T from '/three/three.module.js'
import {surface} from './estate-surfaces.js'

// Both meshes sample the same patch of leaf litter in yard coordinates,
// including the sloping first section of the track and the moving outer grid.
// Keep the original texel density when extending beyond the old farm pad.
// The outer meadow samples the same UVs at the feathered edge.
export const yardSoil={x:1410,z:320,width:8320,length:9680}

// The path shader handles compacted earth separately. Damp duff absorbs
// the water, whereas standing grass retains more of its dry colour.
export function dampGarden(a,wet){
  const litter=a.surfaces.litter
  const furrows=a.scene.getObjectByName('Furrows')?.material
  for(const mat of [litter,furrows]){
    if(!mat)continue
    const compile=mat.onBeforeCompile
    mat.customProgramCacheKey=()=>mat===litter?'damp forest floor':'damp tilled earth'
    mat.onBeforeCompile=function(shader,renderer){
      compile.call(this,shader,renderer)
      shader.uniforms.groundWet=wet
      shader.fragmentShader='uniform float groundWet;\n'+shader.fragmentShader.replace(
        '#include <color_fragment>',`
          #include <color_fragment>
          float soak=groundWet*(1.-smoothstep(.02,.44,diffuseColor.g));
          diffuseColor.rgb*=1.-soak*${mat===litter?'(.19-.12*verge)':'.14'};
        `)
      if(mat===litter)shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>',`
        #include <roughnessmap_fragment>
        roughnessFactor=mix(roughnessFactor,.61,soak*(1.-.62*verge));
      `)
    }
  }
}
const scale=583,rotation=.18
const dry=new T.Color(0xffe4ac),green=new T.Color(0x91a577),tint=new T.Color()
const cell=(x,y)=>{
  let a=Math.imul(x,1471632863)^Math.imul(y,1886441059)
  a=Math.imul(a^(a>>>15),1500450271)
  return ((a^(a>>>13))>>>0)/4294967296
}
function cover(x,z,pitch){
  const u=x/pitch,v=z/pitch,l=Math.floor(u),t=Math.floor(v)
  const s=T.MathUtils.smoothstep(u-l,0,1),r=T.MathUtils.smoothstep(v-t,0,1)
  const north=cell(l,t)*(1-s)+cell(l+1,t)*s
  const south=cell(l,t+1)*(1-s)+cell(l+1,t+1)*s
  return north*(1-r)+south*r
}

export function meadowPoint(x,z,uv,i,colors){
  uv.setXY(i,(x+rotation*z)/scale,(z-rotation*x)/scale)
  const patch=.62*cover(x,z,617)+.38*cover(x+101,z,173)
  tint.copy(green).lerp(dry,patch)
  tint.multiplyScalar(.9+.71*cover(x,z-381,246)+.24*cover(x+481,z,113))
  if(colors.isBufferAttribute)colors.setXYZ(i,tint.r,tint.g,tint.b)
  else colors.push(tint.r,tint.g,tint.b)
}

// Between paths the grass returns in patches. Keep the worn approaches and
// the very edge of the yard on the same leaf-litter sample as their neighbours.
export function yardGrass(geo,litter,routeEdge){
  const {x,z,width,length}=yardSoil
  const p=geo.attributes.position
  const mask=new T.BufferAttribute(new Float32Array(p.count*3),3)
  for(let i=0;i<p.count;i++){
    const u=p.getX(i)+x,v=z-p.getY(i)
    const mx=width*.5-Math.abs(p.getX(i)),mz=length*.5-Math.abs(p.getY(i))
    const margin=Math.min(mx,mz)
    const reach=140+360*cover(u,v,320)
    const clear=T.MathUtils.smoothstep(margin,24,reach)*T.MathUtils.smoothstep(-routeEdge(u,v),74,181)
    const grass=cover(u,v,425)*.52+cover(u,v,116)*.32+cover(u,v,59)*.16
    const amount=T.MathUtils.smoothstep(grass,.24,.79)*clear
    mask.setXYZ(i,(u+.18*v)/380,(.18*u-v)/380,amount)
  }
  geo.setAttribute('tuft',mask)
  const grass=surface('meadow')
  litter.onBeforeCompile=shader=>{
    shader.uniforms.sward={value:grass.map}
    shader.uniforms.swardNormal={value:grass.normalMap}
    shader.vertexShader='attribute vec3 tuft; varying vec3 marginUV;\n'+
      shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n marginUV = tuft;')
    shader.fragmentShader='uniform sampler2D sward, swardNormal; varying vec3 marginUV;\n'+
      shader.fragmentShader.replace('#include <map_fragment>',`
        #include <map_fragment>
        vec3 moss=texture2D(sward,marginUV.xy).rgb;
        float verge=clamp(marginUV.z*(.68+1.4*moss.g),0.,.95);
        diffuseColor.rgb=mix(diffuseColor.rgb,moss*vec3(.46,.59,.29),verge);
      `).replace('#include <normal_fragment_maps>',`
        vec3 leaves=texture2D(normalMap,vNormalMapUv).rgb;
        vec3 tuftNormal=texture2D(swardNormal,marginUV.xy).rgb;
        vec3 relief=mix(leaves,tuftNormal,verge)*2.-1.;
        relief.xy*=normalScale;
        normal=normalize(tbn*relief);
      `)
  }
}

export function meadow(litter){
  const mat=surface('meadow',{normal:1.18,rough:.88,tint:0xd9d3b6})
  mat.vertexColors=true
  if(!litter)return mat
  const {x,z,width,length}=yardSoil
  const step=scale/(1+rotation*rotation)
  // A late shader compile must not retain a transient close-up bitmap.
  const {map,normalMap,roughnessMap}=litter
  mat.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,{
      groundOrigin:{value:new T.Vector4(x,z,width,length)},
      worldFromUV:{value:new T.Matrix2().set(step,-step*rotation,step*rotation,step)},
      mulch:{value:map},mulchTint:{value:litter.color},mulchRepeat:{value:map.repeat},
      mulchBump:{value:normalMap},mulchRough:{value:roughnessMap}
    })
    shader.fragmentShader=`
      uniform vec4 groundOrigin;
      uniform mat2 worldFromUV;
      uniform sampler2D mulch, mulchBump, mulchRough;
      uniform vec3 mulchTint;
      uniform vec2 mulchRepeat;
    `+shader.fragmentShader.replace('#include <map_fragment>',`
      #include <map_fragment>
      vec2 offset = worldFromUV * vMapUv - groundOrigin.xy;
      vec2 edge = abs(offset) - groundOrigin.zw * .5;
      vec2 leavesUV = (vec2(.5) + offset * vec2(1.,-1.) / groundOrigin.zw) * mulchRepeat;
      vec3 leaves = texture2D(mulch, leavesUV).rgb;
      float fringe = smoothstep(.02,.4,leaves.g + diffuseColor.g);
      float gap = max(edge.x,edge.y);
      float scatter = 1. + .18*sin(offset.x*.016 + offset.y*.009) + .11*cos(offset.y*.022);
      float cover = 1. - smoothstep(12., (330. + 490.*fringe)*scatter, gap);
      diffuseColor.rgb = mix(diffuseColor.rgb, leaves*mulchTint, cover);
    `).replace('#include <roughnessmap_fragment>',`
      #include <roughnessmap_fragment>
      roughnessFactor = mix(roughnessFactor,.8*texture2D(mulchRough,leavesUV).g,cover);
    `).replace('#include <normal_fragment_maps>',`
      vec3 bedNormal = texture2D(normalMap, vNormalMapUv).xyz * 2. - 1.;
      vec3 leafNormal = texture2D(mulchBump, leavesUV).xyz * 2. - 1.;
      leafNormal.xy = vec2(leafNormal.x - .18*leafNormal.y, -leafNormal.y - .18*leafNormal.x);
      vec3 blended = mix(bedNormal,leafNormal,cover);
      blended.xy *= normalScale;
      normal = normalize(tbn * blended);
    `)
  }
  return mat
}
