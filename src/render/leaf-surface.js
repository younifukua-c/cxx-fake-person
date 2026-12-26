import * as T from '/three/three.module.js'
import {scan} from './estate-surfaces.js'
import {leafDetail,veinNormals} from './leaf-detail.js'
import {bindLeaves,sheetShader,sheetColour,sheetNormals} from './leaf-master.js'

const stock=new WeakMap()

// Backlight passes through thin tissue only where the light actually
// reaches the blade. Three has already applied the lamp's shadow here.
const transmission=T.ShaderChunk.lights_physical_pars_fragment.replace(
  'reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );',`
  float underside = max(0., -dot(geometryNormal, directLight.direction));
  vec3 transmitted = underside * vec3(.36,.44,.24) * directLight.color;
  reflectedLight.directDiffuse += (irradiance + transmitted) * BRDF_Lambert(material.diffuseColor);
`)

// Drop centres live on the scanned blade. Use its local tangent frame,
// so turning over a leaf turns its meniscus and highlight with it.
const beadField=`
  uniform float leafWater;
  uniform float leafDetail;
  uniform sampler2D veinAtlas;
  uniform float veinWeight;
  varying vec2 bladePhase;
  vec3 leafBead(vec2 tile,float water,float footprint){
    vec2 cell=floor(tile);
    vec3 salt=fract(cell.xyx*vec3(.1031,.11369,.13787));
    salt+=dot(salt,salt.yzx+19.19);
    vec3 seed=fract((salt.xxy+salt.yzz)*salt.zyx);
    float pool=fract(dot(seed,vec3(13.69,37.51,6.31)));
    vec2 centre=.27+seed.xy*.46;
    vec2 local=(fract(tile)-centre)*vec2(1.,.81+.18*seed.y);
    float radius=(.071+.188*pool*pool)*smoothstep(seed.z*.87,seed.z*.87+.39,water);
    float edge=max(.006,footprint*.52);
    float cover=(1.-smoothstep(radius-edge,radius+edge,length(local)))
               *smoothstep(.75,1.85,radius/max(.0001,footprint));
    return vec3(local/max(.01,radius)*cover,cover);
  }
`

export function leafSurface(a,atlas){
  if(!stock.has(a))stock.set(a,new Map())
  const sheets=stock.get(a)
  if(!sheets.has(atlas)){
    const url='/art/estate/'+atlas+'-leaf-'
    const map=scan(url+'diff.webp'),normalMap=scan(url+'nor_gl.webp')
    map.colorSpace=T.SRGBColorSpace
    map.anisotropy=normalMap.anisotropy=8
    sheets.set(atlas,{map,normalMap,detail:leafDetail(url+'veins.webp')})
  }
  const {map,normalMap,detail}=sheets.get(atlas)
  const mat=new T.MeshStandardMaterial({
    map,normalMap,side:T.DoubleSide,alphaTest:.4,
    normalScale:new T.Vector2(.71,.71),roughness:.67
  })
  const master=bindLeaves(mat,atlas)
  let controls
  mat.onBeforeRender=renderer=>detail.visible(master.sheetActive.value?0:controls?.leafDetail?.value??0,
    performance.now(),renderer.info.render.frame)
  mat.onBeforeCompile=shader=>{
    controls=shader.uniforms
    Object.assign(controls,master)
    controls.veinAtlas=detail.veins
    controls.veinWeight=detail.weight
    // The estate wind pass supplies the current rainfall. Outside that
    // pass a standalone material starts dry. Water collects on top faces.
    shader.uniforms.leafWater??={value:0}
    shader.uniforms.leafDetail??={value:0}
    shader.vertexShader='varying vec2 bladePhase;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      vec3 seedPoint=modelMatrix[3].xyz;
      #ifdef USE_INSTANCING
        seedPoint+=instanceMatrix[3].xyz;
      #endif
      bladePhase=fract(seedPoint.xz*.731+seedPoint.y*.247);
    `)
    shader.fragmentShader=sheetShader+beadField+shader.fragmentShader
      .replace('#include <map_fragment>',sheetColour)
      .replace('#include <normal_fragment_maps>',sheetNormals(veinNormals))
      .replace('#include <lights_physical_pars_fragment>',transmission)
      .replace('#include <lights_physical_fragment>',`
        float beadSky=0.;
        float film=leafWater*smoothstep(-.18,.72,dot(normal,viewMatrix[1].xyz));
        roughnessFactor+=.09*float(!gl_FrontFacing)-.26*film;
        diffuseColor.rgb*=1.-.11*film;
        #ifdef USE_NORMALMAP_TANGENTSPACE
          if(leafDetail>0. && leafWater>.015){
            vec2 leafUv=vMapUv*vec2(3.,1.9)+bladePhase;
            float span=max(length(dFdx(leafUv)),length(dFdy(leafUv)));
            if(film>.015 && span<.045){
              vec3 dome=leafBead(leafUv*5.4,film,span*5.4);
              if(span<.017)dome+=(1.-dome.z)*leafBead(leafUv*17.+.37,film,span*17.);
              float bead=leafDetail*dome.z;
              normal=normalize(normal+(tbn[0]*dome.x+tbn[1]*dome.y)*leafDetail*1.56);
              roughnessFactor=mix(roughnessFactor,.115,bead);
              diffuseColor.rgb*=1.+bead*.085;
              // The outdoor scene uses a hemisphere light with no sky
              // probe. Integrate its upper lobe over the curved water cap.
              vec3 eye=isOrthographic?vec3(0.,0.,1.):normalize(vViewPosition);
              float sky=dot(reflect(-eye,normal),viewMatrix[1].xyz);
              float fresnel=.0204+.9796*pow(1.-clamp(dot(eye,normal),0.,1.),5.);
              beadSky=bead*smoothstep(-.1,.68,sky)*min(.36,fresnel*2.8);
            }
          }
        #endif
        #include <lights_physical_fragment>
      `)
      .replace('#include <lights_fragment_end>',`
        #include <lights_fragment_end>
        #if NUM_HEMI_LIGHTS > 0
          reflectedLight.indirectSpecular+=hemisphereLights[0].skyColor*beadSky;
        #endif
      `)
  }
  return mat
}

export const woodlandLeaf=a=>leafSurface(a,'woodland')

// Petioles are slightly off centre on the three source leaves. Keep
// a transparent gutter at the outer texels of each atlas slot.
const stalk=[.515,.465,.465]
export function woodlandU(slot,t,side){
  const u=side===0?stalk[slot]+(.5-stalk[slot])*t:.5+side*.494
  return (slot+u)/3
}
