import * as T from '/three/three.module.js'
import {surface} from './estate-surfaces.js'
import {meshBuffer} from './mesh-buffer.js'

// Read the same reduced scan when booting the game and in the Node rig tests.
// The glTF UVs and split normals are kept together through simplification.
const asset='art/estate/pome-apple.json'
const path=new URL(import.meta.url.startsWith('file:')?'../../public/'+asset:'/'+asset,import.meta.url)
const {default:scan}=await import(path.href,{with:{type:'json'}})
export function appleForm(){
  const geo=new T.BufferGeometry()
  for(const key of ['position','normal','uv']){
    geo.setAttribute(key,new T.BufferAttribute(meshBuffer(scan[key],Float32Array),key==='uv'?2:3))
  }
  geo.setIndex(new T.BufferAttribute(meshBuffer(scan.indices,Uint16Array),1))
  // The fruit was scanned resting on its side of balance, with its stalk
  // recess towards +Z. Stand the stalk up for the spur and picking socket.
  geo.rotateX(-.41)
  geo.name='Food Apple 01'
  return geo
}

const fruitSkins=new Map()
let pearSkin
export function peelMaterial(color=0xffffff,kind='apple'){
  const mat=surface('pome-apple',{tint:color,rough:.39,normal:.65})
  if(kind==='pear'){
    // Use the pear's own lenticels in the surface relief. The apple atlas
    // has a different UV layout and would introduce seams across the neck.
    if(!pearSkin){
      pearSkin=new T.TextureLoader().load('/art/estate/pome-pear-diff.webp')
      pearSkin.name='/art/estate/pome-pear-diff.webp'
      pearSkin.colorSpace=T.SRGBColorSpace
      pearSkin.anisotropy=8
    }
    mat.map=mat.bumpMap=pearSkin
    mat.bumpScale=.045
    mat.roughnessMap=mat.normalMap=null
    return mat
  }
  // Preserve the photographed red and yellow streaks on ripe red apples.
  // The other cultivars retain luminance, lenticels and the roughness map.
  mat.customProgramCacheKey=()=>kind==='apple'?'apple-peel':'stone-peel'
  mat.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader
      .replace('#include <map_fragment>','vec3 peel=texture2D(map,vMapUv).rgb;')
      .replace('#include <roughnessmap_fragment>',`
        float roughnessFactor=clamp(roughness+texture2D(roughnessMap,vRoughnessMapUv).g-.30,.18,1.);
      `)
      .replace('#include <color_fragment>',`
        #include <color_fragment>
        vec3 tint=diffuseColor.rgb;
        float flecks=dot(peel,vec3(.67,.27,.06));
        vec3 dyed=tint*clamp(.35+flecks*3.35,.35,1.65);
        ${kind==='apple'?`
          float scarlet=smoothstep(.54,.88,(tint.r-tint.g)/max(.001,tint.r));
          vec3 ripe=peel*vec3(1.82,1.25,1.03)*clamp(tint.r*2.22,.35,1.35);
          dyed=mix(dyed,ripe,scarlet);
        `:''}
        diffuseColor.rgb=min(dyed,vec3(.94));
      `)
  }
  return mat
}

export function fruitSkin(color=0xffffff){
  if(fruitSkins.has(color))return fruitSkins.get(color)
  const mat=peelMaterial(color)
  fruitSkins.set(color,mat)
  return mat
}
