import {BufferAttribute} from '/three/three.module.js'
import {greyFraction} from '../core/aging.js'

// Rank a root once, independently of game RNG, camera, tessellation and
// weather. The fitted scalp already uses this sequence for its lock phase.
export const hairRank=i=>(Math.imul(i+7,2654435761)>>>0)/4294967296

// Preserve the authored lighting along a fibre, but bound its old baked
// silver highlights. Even the palest old beard must have a dark starting
// pigment. Each root fades over an interval instead of flipping on a day.
export const hairAgeShader=`
  uniform float hairGrey;
  float hairPhase(float rank){
    // Reflect the tails of the fade so even sparse early greys follow
    // the same progression. The end points remain pure dark and silver.
    vec3 fade=smoothstep(-.04,.04,vec3(hairGrey-rank,-hairGrey-rank,hairGrey-2.+rank));
    return fade.x-fade.y+fade.z;
  }
  vec3 hairColour(vec3 source,float phase){
    float light=max(0.,source.r);
    float sheen=light/(.056+light);
    vec3 dark=vec3(.039,.028,.023)*sheen;
    vec3 silver=vec3(.59,.56,.52)*(.28+.72*sheen);
    return mix(dark,silver,phase);
  }
`

// Ribbons use pairs of vertices with a break in the triangle strip between
// roots. The same break determines lockPhase.y on the fitted scalp.
function ribbonRanks(g,ranks){
  const edges=g.index.array
  let root=-1,edge=0
  for(let i=0;i<ranks.length;i+=2){
    if(edges[edge]!==i-2)root++
    else edge+=6
    ranks[i]=ranks[i+1]=hairRank(root)
  }
}

// The interior of a tied bun can show between locks. Isolate its colour
// from the shared furniture/prop paint cache before tinting it.
export function hairCore(mesh){
  mesh.material=mesh.material.clone()
  mesh.material.userData.hairBase={value:mesh.material.color}
}

// Three's built-in colour stage works for both Lambert and basic lines.
// Keep their alpha taper, jaw motion, morphs and existing material hooks.
function strandUniform({material:mat,geometry:g},pattern){
  if(mat.userData.hairGrey)return mat.userData.hairGrey
  if(!g.attributes.hairRank){
    const ranks=new Float32Array(g.attributes.color.count)
    if(pattern==='ribbons')ribbonRanks(g,ranks)
    else for(let i=0;i<ranks.length;i++)ranks[i]=hairRank(Math.floor(i/pattern))
    g.setAttribute('hairRank',new BufferAttribute(ranks,1))
  }
  const grey=mat.userData.hairGrey={value:0}
  const before=mat.onBeforeCompile,key=mat.customProgramCacheKey()
  mat.customProgramCacheKey=()=>key+'-age-hair'
  mat.onBeforeCompile=function(shader,renderer){
    before.call(this,shader,renderer)
    shader.uniforms.hairGrey=grey
    shader.vertexShader=hairAgeShader+'attribute float hairRank;\n'+shader.vertexShader.replace(
      '#include <color_vertex>',
      '#include <color_vertex>\nif(hairRank>=0.)vColor.rgb=hairColour(vColor.rgb,hairPhase(hairRank));')
  }
  mat.needsUpdate=true
  return grey
}

const resolved=new WeakMap()
function collect(root){
  const grey=[],roots=[]
  root.traverse(node=>{
    const mat=node.material
    if(!mat||Array.isArray(mat))return
    if(mat.userData.hairBase)roots.push(mat.userData.hairBase.value)
    if(mat.uniforms?.hairGrey)grey.push(mat.uniforms.hairGrey)
    const width=node.name==='studio-beard'?6:node.name==='studio-brows'?5:node.geometry?.userData.hairStride
    if((width||node.geometry?.attributes?.hairRank)&&node.geometry?.attributes.color)grey.push(strandUniform(node,width))
  })
  const binding={grey,roots}
  if(grey.length||roots.length)resolved.set(root,binding)
  return binding
}

// The roots under a part are an unresolved mixture. Do not animate a
// second grey layer on top of the individual visible hairs.
export function setHairYears(root,years){
  if(!root||!Number.isFinite(years))return
  const state=resolved.get(root)??collect(root)
  if(state.years===years)return
  state.years=years
  const progress=greyFraction(years)
  for(const u of state.grey)u.value=progress
  for(const tone of state.roots)tone.setRGB(.011+.199*progress,.009+.187*progress,.008+.172*progress)
}
