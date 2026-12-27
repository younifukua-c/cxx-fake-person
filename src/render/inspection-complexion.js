import {Color,MathUtils} from '/three/three.module.js'
import {inspectionCloth} from './inspection-cloth.js'
import {fitObservationScalp} from './inspection-scalp.js'
import {faceHorizons,faceLight} from './face-light.js'
import {roomLights} from './portrait-lights.js'
import {skinRelief} from './skin-relief.js'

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

function scanSurface(skin,wet,tone,room){
  const compose=skin.onBeforeCompile
  const key=skin.customProgramCacheKey()
  if(room&&!skin.userData.roomSkin){
    skin.normalScale.multiplyScalar(.61)
    skin.userData.roomSkin=true
  }
  skin.customProgramCacheKey=()=>key+(room?'-estate-dermis-2':'-observation-1')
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
        diffuseColor.rgb+=diffuseColor.rgb*vec3(.136,.074,.063)*throat*smoothstep(.14,.49,shadow);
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
        float complexionPlane=mask*(1.-hair)*smoothstep(.34,.84,shadow);
        float nasal=exp(-pow(u/15.,2.)-pow(abs(h-52.)/27.,2.));
        float cheekbone=exp(-pow(abs(u-44.)/19.,2.)-pow(abs(h-57.)/15.,2.));
        float browPlane=exp(-pow(abs(h-112.)/21.,2.)-pow(u/47.,2.));
        float sheen=complexionPlane*(.16*nasal+.092*cheekbone+.078*browPlane);
        float width=clamp(roughnessFactor*.77+.07*drySkin-sheen,.28,.87);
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
    if(room){
      // The walk camera uses smaller world units than the portrait rig.
      // Keep the unit normal basis for pores, creases and rivulets alike.
      shader.fragmentShader=shader.fragmentShader
        .replace('mix(.47,1.06,cavity)','mix(.943,1.008,cavity)')
        .replace('vec3(.16,.023,.0)*upperLip-.7*contrast','vec3(.11,.15,.12)*upperLip-.8*contrast')
        .replace('1.+.074*mottling','1.+.026*mottling')
        .replace('vec3(.31,.42,.41)*fatigue','vec3(.22,.31,.30)*fatigue')
        .replace('vec3(.34,.15,.092)*(.32+rim)','vec3(.22,.11,.065)*(.13+rim)')
        .replace('vec3(.041*channels.r*skinLight.y','vec3(.045*mix(.58,1.,channels.r)*skinLight.y')
        .replace(/normalMatrix\*vec3\((?=-qPore|dp\*gradient|drop\*bead)/g,
          '(normalMatrix/max(.001,length(normalMatrix[0])))*vec3(')
      faceLight(shader)
      skinRelief(shader,'vHead')
    }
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
  roomLights(material)
  const reflect='varying vec2 corneaView; varying vec3 catchColour; varying vec2 catchPosition;\n'
  material.vertexShader=reflect+material.vertexShader.replace('coord=optical;',`
    coord=optical;
    vec3 toLens=normalize(-(modelViewMatrix*vec4(position,1.)).xyz);
    corneaView=vec2(dot(toLens,normalize(normalMatrix[0])),dot(toLens,normalize(normalMatrix[1])));
    vec3 reflectionAxis=normalize(toLens+portraitLight());
    catchPosition=vec2(dot(reflectionAxis,normalize(normalMatrix[0])),dot(reflectionAxis,normalize(normalMatrix[1])));
    catchColour=portraitColour();
  `)
  const declaration=studio?'':'uniform float windowSide;'
  const reflections=studio?/vec2 d=p-vec2\(windowSide[\s\S]*?(?=float film=)/:
    /eye\+=vec3\(\.009,[\s\S]*?(?=eye\+=vec3\(\.035,)/
  material.fragmentShader=reflect+declaration+'\n'+material.fragmentShader
    .replace(reflections,`
      vec2 spot=p-vec2(.45*windowSide,.33)-catchPosition*vec2(2.7,2.15)-corneaView*.51;
      float footprint=clamp(.5*length(fwidth(p)),.12,2.);
      float point=1.-smoothstep(.09,.44+.48*footprint,length(spot*vec2(1.08,.81)));
      float sky=exp(-.71*pow(abs(spot.y-.48+.062*p.x*p.x),2.))*(1.-smoothstep(1.,5.9,r));
      float reflection=smoothstep(.05,.62,shadow)*(1.-.84*smoothstep(.28,.87,lid));
      reflection*=${studio?'catchlight*keyLight*(.24+.76*socketLight)':'1.'};
      float glass=1.-smoothstep(.18,.51+.34*footprint,length(spot-vec2(.78,.12)));
      eye*=mix(vec3(1.),catchColour,.34);
      eye+=reflection*catchColour*(vec3(.93,.91,.86)*(point+.34*glass)/(1.+footprint*footprint)+vec3(.036,.046,.059)*sky);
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
    if(grade)faceHorizons(face.geometry)
    scanSurface(face.material,wet,tone,!!grade)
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
