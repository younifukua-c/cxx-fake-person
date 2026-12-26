import * as T from '/three/three.module.js'

// One immutable linear map for both cameras. Thread relief uses RGB,
// roughness uses alpha. Allow a failed fetch to be retried on next load.
let threads
export function threadMap(){
  return threads??=loadThreads()
}

// The panel photographs remain on UV0, with independent grain on UV1.
async function loadThreads(){
  const t=await new T.TextureLoader().loadAsync('/art/estate/denim-twill.webp')
    .catch(error=>{threads=null;console.warn('Daily weave unavailable',error);return null})
  if(!t)return null
  t.wrapS=t.wrapT=T.RepeatWrapping
  t.anisotropy=8
  t.channel=1
  return t
}

export function registerWeave(g,keeper,panel){
  const p=g.attributes.position
  const uv=[],weights=[]
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
    // Work in local garment units to keep the weave scale independent
    // of portrait projection, sleeve length, pose and screen distance.
    uv.push((x+z*.56)/360,y/360)
    const exposed=keeper&&(panel==='sleeve'||(panel==='body'&&z>0&&y>270&&Math.abs(x)<(y-270)*.34))
    weights.push(exposed?0:1)
  }
  g.setAttribute('uv1',new T.Float32BufferAttribute(uv,2))
  g.setAttribute('woven',new T.Float32BufferAttribute(weights,1))
}

// Direct blue and amber rim light is present in the keeper's turnaround.
// Suppress it on the indigo panels only, preserving the open collar, brass
// fasteners and cuff. All other outfits retain their own fabric colours.
const indigo=`
  float panelTop=smoothstep(.648,.689,vMapUv.y)*wovenWeight;
  float distanceFromPlacket=abs((cloth.x*627.)-(vCut.z>0.?124.:508.));
  float offCentre=smoothstep(15.,29.,distanceFromPlacket);
  float hotEdge=smoothstep(.062,.255,max(clothSample.r,clothSample.b));
  float sideGlare=smoothstep(.043,.26,abs(clothSample.r-clothSample.b));
  float spillWeight=panelTop*offCentre*max(hotEdge,sideGlare);
  float level=dot(clothSample.rgb,vec3(.2126,.7152,.0722));
  vec3 localDye=vec3(.89,.84,1.38)*(.028+.054*level/(.13+level));
  diffuseColor.rgb=mix(diffuseColor.rgb,localDye,spillWeight*.94);
`

export function tailoredPanel(map,normalMap,keeper){
  const mat=new T.MeshStandardMaterial({map,normalMap,side:T.DoubleSide,
    normalScale:new T.Vector2(.28,.28),roughness:.85})
  mat.userData.dailyTailoring=true
  mat.customProgramCacheKey=()=>keeper?'indigo-twill':'household-twill'
  mat.onBeforeCompile=shader=>{
    shader.vertexShader='attribute float woven; varying float wovenWeight;\n'+shader.vertexShader
      .replace('#include <uv_vertex>','#include <uv_vertex>\nwovenWeight=woven;')
    shader.fragmentShader='varying float wovenWeight;\n'+shader.fragmentShader
      .replace('#include <color_fragment>',(keeper?indigo:'')+'\n#include <color_fragment>')
      .replace('#include <normal_fragment_maps>',`
        vec4 fibre=texture2D(normalMap,vNormalMapUv);
        vec3 yarn=fibre.xyz*2.-1.;
        yarn.xy*=normalScale*wovenWeight;
        normal=normalize(tbn*yarn);
        roughnessFactor=mix(.69,roughness+.32*(fibre.a-.68),wovenWeight);
      `)
  }
  return mat
}
