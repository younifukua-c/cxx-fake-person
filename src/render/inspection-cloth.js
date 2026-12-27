import {wearRain} from './wet-clothing.js'
import {householdWeave} from './inspection-weave.js'
import {threadMap} from './garment-surface.js'
import {trailShell} from './inspection-shell.js'
import {householdTailoring} from './inspection-household.js'

// Same panel scale as registerWeave. Derive the tangent frame from the
// bent surface, so the nap follows a rotating wrist and a flexing knee.
const yarn=`
  float clothRoughness=.68;
  if(textureSize(inspectionTwill,0).x>1){
    vec2 clothCoords=vec2(coatPoint.x+.56*coatPoint.z,coatPoint.y)/360.;
    vec4 yarn=texture2D(inspectionTwill,clothCoords);
    clothRoughness=yarn.a;
    vec3 ix=cross(dFdy(-vViewPosition),normal),iy=cross(normal,dFdx(-vViewPosition));
    vec2 ux=dFdx(clothCoords),uy=dFdy(clothCoords);
    vec3 warp=ix*ux.x+iy*uy.x,weft=ix*ux.y+iy*uy.y;
    float unit=inversesqrt(max(1.e-12,max(dot(warp,warp),dot(weft,weft))));
    vec2 slope=(yarn.xy*2.-1.)*.28;
    normal=normalize(normal+(slope.x*warp+slope.y*weft)*unit);
    diffuseColor.rgb*=1.+.12*(clothRoughness-.68);
  }
  #include <lights_phong_fragment>
`

// The close-up shell carries its own tiny droplets and seam shading. Its
// original "bead" and "rim" names collide with the daily shader. Keep the
// two passes separate and let retained surface water drive the small beads.
function closeWeave(mat,twill){
  const compose=mat.onBeforeCompile,key=mat.customProgramCacheKey()
  mat.customProgramCacheKey=()=>key+'-inspection-weave'
  mat.onBeforeCompile=function(shader,renderer){
    compose.call(this,shader,renderer)
    const {fragmentShader:source}=shader
    const lights=source.indexOf('#include <lights_phong_fragment>')
    if(lights<0||!source.includes('varying vec3 coatPoint;'))return
    shader.uniforms.inspectionTwill=twill
    const dry='uniform sampler2D inspectionTwill;\n'+source.slice(0,lights)
      .replace(/\bbead\b/g,'weaveDrop')
      .replace(/\brim\b/g,'weaveRim')
      .replace('float weaveDrop=','float weaveDrop=rainCloth.x*')
      .replace(/float fiber=(fract\([^;]+\));/,'float fiber=mix(.5,$1,detail);')
    shader.fragmentShader=dry+source.slice(lights)
      .replace('#include <lights_phong_fragment>',yarn)
      .replace('#include <lights_fragment_begin>',`
        material.specularColor*=1.+(.68-clothRoughness)*.48;
        #include <lights_fragment_begin>
      `)
    // Detached sleeves and lapels move in spine space. Keep raindrops on
    // the same panel coordinates while the cloth is in the moving hand.
    shader.vertexShader=shader.vertexShader.replace('clothPanel=vec3(position.xz+position.y',
      'clothPanel=vec3(weavePoint.xz+weavePoint.y')
  }
}

// The shirt under the outer layer is a separate standard material. A wet
// lining darkens it gradually, but the shell's impact rings stay outside.
function innerFabric(source,lining){
  const mat=source.clone(),key=source.customProgramCacheKey()
  const neutral=source.userData.neutralCheck
  mat.customProgramCacheKey=()=>key+'-inspection-lining-'+!!neutral
  mat.onBeforeCompile=function(shader,renderer){
    source.onBeforeCompile.call(this,shader,renderer)
    shader.uniforms.liningWater=lining
    if(neutral)shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
      vec3 cotton=texture2D(map,vMapUv).rgb;
      diffuseColor.rgb*=dot(cotton,vec3(.35,.55,.10));
    `)
    shader.fragmentShader='uniform float liningWater;\n'+shader.fragmentShader
      .replace('#include <lights_physical_fragment>',`
        diffuseColor.rgb*=vec3(1.)-vec3(.36,.31,.27)*liningWater;
        roughnessFactor*=1.-.16*liningWater;
        #include <lights_physical_fragment>
      `)
  }
  return mat
}

export function inspectionCloth(person,id){
  const {root}=person
  const dry={id},lining={value:0}
  const shirt=person.rig?.spine.children.find(o=>o.userData.part==='shirt')?.material
  const shell=person.coat?.userData.trailShell&&person.shirt
  if(shell)trailShell(person.coat,person.shirt,person.limbs)
  const fitted=!shell&&householdTailoring(person)
  if(fitted)root.traverse(node=>{
    if(node.material?.userData.dailyTailoring&&!node.geometry.attributes.tailoring)
      node.geometry.setAttribute('tailoring',node.geometry.attributes.position.clone())
  })
  // Bind before the first pose. The unbuttoning animation creates moving
  // meshes lazily, sharing the already bound materials with the worn coat.
  wearRain(root,dry)
  const patched=new Set(),shirts=new Map()
  const twill={value:null}
  const outer=new Set()
  root.traverse(node=>{
    const mat=node.material
    const attrs=node.geometry?.attributes
    if((shell||fitted)&&mat?.userData.dailyTailoring&&!outer.has(mat)){
      outer.add(mat)
      const render=mat.onBeforeCompile
      mat.onBeforeCompile=function(shader,renderer){
        render.call(this,shader,renderer)
        shader.vertexShader=shader.vertexShader.replace('clothPanel=vec3(position.xz+position.y*vec2(.43,-.59),clothY);',
          'clothPanel=vec3(360.*uv,clothY);')
      }
    }
    if(attrs?.weavePoint&&mat?.isMeshPhongMaterial){
      if(attrs.weavePoint===attrs.position)
        node.geometry.setAttribute('weavePoint',attrs.patternPoint??attrs.position.clone())
      if(!patched.has(mat)){
        closeWeave(mat,twill)
        patched.add(mat)
      }
    }
    if(shirt?.map&&mat?.map===shirt.map&&mat.isMeshStandardMaterial){
      if(!shirts.has(mat))shirts.set(mat,innerFabric(mat,lining))
      node.material=shirts.get(mat)
    }
  })
  // Studio fittings clone one material per panel. Upload the scan once
  // and switch all of those material references together.
  if(person.shirt)person.shirt.userData.panels=[...shirts.values()]
  if(shell||fitted)person.coat.userData.panels=[...outer]
  if(patched.size)threadMap().then(texture=>{twill.value=texture})
  if(!fitted)householdWeave(person)
  return (p=dry)=>{
    lining.value=p.clothing?.lining??0
    wearRain(root,p)
  }
}
