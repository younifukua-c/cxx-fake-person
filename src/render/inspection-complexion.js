import {Color,MathUtils} from '/three/three.module.js'
import {inspectionCloth} from './inspection-cloth.js'
import {fitObservationScalp} from './inspection-scalp.js'

// Match the low-frequency colour of the daily portraits, without projecting
// the smile, eyes or baked key light of those atlases onto moving features.
// Small linear corrections from paired cheek samples in miniature-portrait.
const reference={
  gu: {tone:[1.13,1.01,.88],iris:0x432d21},
  dad:{tone:[1.04,1.01,.97],iris:0x493525},
  mom:{tone:[1.05,1.04,1.07],iris:0x422d20}
}

// The grip controller can replace the hand mesh after a study is fitted.
// Grade each private skin once and leave handTone and the palm map live.
function handSurfaces(limbs,tone){
  const prepared=new WeakSet()
  function bind(node){
    const mat=node.material
    if(node.userData.part!=='hand'||!mat?.normalMap||prepared.has(mat))return
    prepared.add(mat)
    const compose=mat.onBeforeCompile,key=mat.customProgramCacheKey()
    mat.customProgramCacheKey=()=>key+'-observation-hand-1'
    mat.onBeforeCompile=function(shader,renderer){
      compose.call(this,shader,renderer)
      shader.uniforms.dailyTone={value:tone}
      shader.fragmentShader='uniform vec3 dailyTone;\n'+shader.fragmentShader
        .replace('#include <color_fragment>','#include <color_fragment>\ndiffuseColor.rgb*=dailyTone;')
    }
    mat.needsUpdate=true
  }
  for(const {hand} of limbs){
    hand.children.forEach(bind)
    hand.addEventListener('childadded',event=>bind(event.child))
  }
}

function scanSurface(skin,wet,tone){
  const compose=skin.onBeforeCompile
  const key=skin.customProgramCacheKey()
  skin.customProgramCacheKey=()=>key+'-observation-1'
  skin.onBeforeCompile=function(shader,renderer){
    compose.call(this,shader,renderer)
    shader.uniforms.rainFilm=wet
    shader.uniforms.dailyTone={value:tone}
    shader.fragmentShader='uniform float rainFilm; uniform vec3 dailyTone;\n'+shader.fragmentShader
      // The jaw and neck already carry baked occlusion. Retain the shadow
      // beneath the mandible, without a second dark band at the collar.
      .replace('diffuseColor.rgb*=.32+.68*smoothstep(-123.,-49.,h);',`
        float throat=1.-smoothstep(-63.,-12.,h);
        float openSkin=1.-max(lip,shade);
        diffuseColor.rgb*=mix(vec3(1.),dailyTone,openSkin);
        diffuseColor.rgb*=1.+.26*throat*smoothstep(.14,.49,shadow);
      `)
      .replace('float bead=','float bead=rainFilm*')
      .replace('normal=normalize(normal+normalMatrix*vec3(drop*bead*.74,0.));',`
        bead=clamp(bead,0.,1.)*(1.-max(hair,shade))*(1.-smoothstep(.55,1.6,length(fwidth(grid))));
        normal=normalize(normal+normalMatrix*vec3(drop*bead*.42,0.));
      `)
      .replace('#include <lights_physical_fragment>',`
        // Broaden the reflection of unresolved micro-normals. Mip levels
        // otherwise turn damp pores into sharp points when backing away.
        vec3 nx=dFdx(normal),ny=dFdy(normal);
        float variance=min(.054,.13*(dot(nx,nx)+dot(ny,ny)));
        float drySkin=(1.-max(lip,lidWet))*(1.-hair)*(1.-rainFilm*.68);
        float width=roughnessFactor+.075*drySkin;
        roughnessFactor=min(.98,sqrt(width*width+variance+.022*bead));
        #include <lights_physical_fragment>
      `)
      .replace('#include <opaque_fragment>',`
        // Roll off direct glints only. Keep diffuse colour, pore contrast,
        // the studio scattering controls and dark nasal cavities intact.
        vec3 shine=reflectedLight.directSpecular;
        float peak=max(shine.r,max(shine.g,shine.b));
        float excess=max(0.,peak-.048);
        float limit=.135+.114*bead+.034*rainFilm;
        float loss=excess*excess/((excess+limit)*max(peak,.001));
        outgoingLight=max(vec3(0.),outgoingLight-shine*loss*(1.-hair)*smoothstep(.38,.83,shadow));
        #include <opaque_fragment>
      `)
  }
  skin.needsUpdate=true
}

function cornea(material,iris){
  const uniforms=material.uniforms
  if(iris)uniforms.iris.value.setHex(iris)
  // Neither the iris nor the pupil carries a painted reflection. A single
  // key follows the eye surface as the observer changes angle. Hide it
  // under the closing upper lid and attenuate the far eye in profile.
  const key=uniforms.windowSide??={value:1}
  const studio=!!uniforms.opticalShape
  material.vertexShader='varying vec2 corneaView;\n'+material.vertexShader.replace('coord=optical;',`
    coord=optical;
    vec3 toLens=normalize(-(modelViewMatrix*vec4(position,1.)).xyz);
    corneaView=vec2(dot(toLens,normalize(normalMatrix[0])),dot(toLens,normalize(normalMatrix[1])));
  `)
  const declaration=studio?'':'uniform float windowSide;'
  const reflections=studio?/vec2 d=p-vec2\(windowSide[\s\S]*?(?=float film=)/:
    /eye\+=vec3\(\.009,[\s\S]*?(?=eye\+=vec3\(\.035,)/
  material.fragmentShader='varying vec2 corneaView;'+declaration+'\n'+material.fragmentShader
    .replace(reflections,`
      vec2 spot=p-vec2(windowSide*1.64,1.21)-corneaView*vec2(2.15,1.43);
      float footprint=clamp(.5*length(fwidth(p)),.12,2.);
      float point=1.-smoothstep(.09,.44+.48*footprint,length(spot*vec2(1.08,.81)));
      float sky=exp(-.71*pow(abs(spot.y-.48+.062*p.x*p.x),2.))*(1.-smoothstep(1.,5.9,r));
      float reflection=smoothstep(.05,.62,shadow)*(1.-.84*smoothstep(.28,.87,lid));
      reflection*=${studio?'catchlight*keyLight*(.24+.76*socketLight)':'1.'};
      eye+=reflection*(vec3(.46,.425,.376)*point/(1.+footprint*footprint)+vec3(.024,.029,.037)*sky);
    `)
  material.needsUpdate=true
  return key
}

// Called after studio assembly, on the private observation instance only.
// Legacy face projections have no PBR scan; keep their own skin untouched.
export function inspectionComplexion(person,id){
  const wet={value:0}
  const preview=globalThis.location?.pathname==='/play'
  const grade=preview?null:reference[id]
  const fabric=preview?null:inspectionCloth(person,id)
  const face=person.face??person.root.getObjectByName(person.origin??'MH_GuWeidong')
  if(grade)fitObservationScalp(face,id,wet)
  if(face?.material.normalMap){
    const tone=new Color(...(grade?.tone??[1,1,1]))
    scanSurface(face.material,wet,tone)
    if(grade&&person.limbs)handSurfaces(person.limbs,tone)
  }
  const head=person.head??person.neck
  let key
  head?.traverse(node=>{
    if(node.geometry?.attributes.optical)key=cornea(node.material,grade?.iris)
  })
  return (rain=0,side=1,p)=>{
    // Daily skin dries gradually under a roof. Keep the same retained
    // moisture on the portrait and hair instead of resetting at the door.
    wet.value=MathUtils.clamp(p?.clothing?.surface??rain,0,1)
    if(key)key.value=side<0?-1:1
    fabric?.(p)
  }
}
