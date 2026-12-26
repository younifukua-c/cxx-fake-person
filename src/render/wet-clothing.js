import * as T from '/three/three.module.js'
import {clothesLoad} from '../core/clothing-weather.js'
import {draw} from '../core/random.js'

const bindings=new WeakMap()
const declarations=`
  uniform vec4 rainCloth;
  uniform vec4 rainFrame;
  varying vec3 clothPanel;
`
// Local panel coordinates travel with the wearer, even when an NPC turns
// under an awning. Weight pulls the free hem and cuffs in world gravity.
const drape=`
  #include <begin_vertex>
  float clothY=((modelMatrix*vec4(transformed,1.)).y-rainFrame.x)*rainFrame.y;
  clothPanel=vec3(position.xz+position.y*vec2(.43,-.59),clothY);
  float hanging=smoothstep(381.,520.,clothY)*(1.-smoothstep(657.,861.,clothY));
  float folds=1.-smoothstep(-.5,1.,objectNormal.y);
  vec3 gravity=normalize(vec3(modelMatrix[0].y,modelMatrix[1].y,modelMatrix[2].y));
  transformed-=gravity*(.72+4.8*hanging)*rainFrame.z*(.53+.47*folds);
`

// Light follows the atlas, garment normals and real scene lamps. Rain
// darkens fibres in exposed folds and briefly catches the light in beads.
const water=`
  float top=dot(normal,viewMatrix[1].xyz);
  float shoulder=smoothstep(705.,982.,clothPanel.z);
  float skyward=smoothstep(-.19,.8,top);
  float facing=.17+.44*skyward+.39*shoulder;
  float clothLuma=dot(diffuseColor.rgb,vec3(.21,.72,.07));
  float wick=mix(.82,1.,smoothstep(.0,.21,clothLuma));
  float soaked=clamp(rainCloth.y+(rainCloth.x-rainCloth.y)*facing*wick,0.,1.);
  float film=rainCloth.x*skyward;
  float bead=0.;
  float imprint=0.;
  if(rainCloth.z>0.){
    vec2 grid=clothPanel.xy*.018+rainFrame.w;
    vec2 cell=floor(grid);
    vec3 seed=fract(cell.xyx*vec3(.1031,.1030,.0973));
    seed+=dot(seed,seed.yzx+33.33);
    vec3 scatter=fract((seed.xxy+seed.yzz)*seed.zyx);
    float age=fract(rainCloth.w*1.38+scatter.x);
    vec2 delta=fract(grid)-(.23+.54*scatter.yz);
    float radius=length(delta);
    float edge=clamp(fwidth(radius),.014,.16);
    float hit=rainCloth.z*skyward*(.47+.53*shoulder);
    float ring=abs(radius-.035-.73*age);
    bead=hit*(1.-smoothstep(.01,.048+edge,ring))*(1.-smoothstep(.01,.19,age));
    imprint=hit*(1.-smoothstep(.06,.15+edge,radius))*(1.-smoothstep(.08,.67,age));
    normal=normalize(normal+vec3(delta*bead*.68,0.));
  }
  vec3 absorb=vec3(1.)-vec3(.36,.31,.27)*soaked-.22*imprint;
  float gloss=clamp(.24*soaked+.58*film+.44*bead,0.,1.);
`
const finish=`
  #include <lights_phong_fragment>
  ${water}
  material.diffuseColor*=absorb;
  material.specularColor=mix(specular*.81,vec3(.042,.047,.052),gloss);
  material.specularShininess=mix(18.,79.,gloss);
`
// A wet panel darkens before the light pass. Only the sky-facing film
// tightens its highlights. Do not add white rings to the finished frame.
const physical=`
  ${water}
  diffuseColor.rgb*=mix(vec3(1.)-.055*film,absorb,wovenWeight);
  roughnessFactor=max(.46,roughnessFactor-mix(.11,.29,wovenWeight)*gloss);
  #include <lights_physical_fragment>
  material.specularColor*=mix(.57,.94,gloss);
`
const nap=`
  float rim=pow(clamp(1.-abs(normal.z),0.,1.),3.);
  vec3 reflectedCloth=reflectedLight.indirectDiffuse+reflectedLight.directDiffuse;
  outgoingLight+=reflectedCloth*((.12-.06*soaked)*rim+.79*bead);
  #include <opaque_fragment>
`

function tailored(source,uniforms){
  const mat=source.clone()
  // Three's clone omits the outfit's photographic panel projection.
  const cut=source.onBeforeCompile
  const key=source.customProgramCacheKey()+'-rain-cloth-v2'
  mat.customProgramCacheKey=()=>key
  mat.onBeforeCompile=function(shader,renderer){
    cut.call(this,shader,renderer)
    Object.assign(shader.uniforms,uniforms)
    shader.vertexShader=declarations+shader.vertexShader.replace('#include <begin_vertex>',drape)
    const fragment=declarations+shader.fragmentShader
    shader.fragmentShader=source.userData.dailyTailoring?
      fragment.replace('#include <lights_physical_fragment>',physical):
      fragment.replace('#include <lights_phong_fragment>',finish).replace('#include <opaque_fragment>',nap)
  }
  return mat
}

function bind(node,id){
  const uniforms={rainCloth:{value:new T.Vector4()},rainFrame:{value:new T.Vector4()}}
  const materials=new Map()
  node.traverse(mesh=>{
    const src=mesh.material
    if(!mesh.geometry?.hasAttribute('tailoring')||!(src?.isMeshPhongMaterial||src?.userData?.dailyTailoring))return
    if(!materials.has(src))materials.set(src,tailored(src,uniforms))
    mesh.material=materials.get(src)
  })
  const state={uniforms,offset:draw(0,'cloth',id)*129}
  bindings.set(node,state)
  return state
}

// One small uniform block per outfit instance. Never mutate a shared map,
// the original wardrobe material, the skeleton or another person's pose.
export function wearRain(node,p,time=p.elapsed??0){
  const {uniforms,offset}=bindings.get(node)??bind(node,p.id)
  const wet=p.clothing
  uniforms.rainCloth.value.set(wet?.surface??0,wet?.lining??0,p.rainExposure??0,time)
  uniforms.rainFrame.value.set(node.position.y,1/(node.scale.y||1),clothesLoad(p),offset)
}
