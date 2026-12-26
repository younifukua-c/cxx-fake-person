import * as T from '/three/three.module.js'

export function registeredSkin(map,tint){
  const mat=new T.MeshStandardMaterial({map,roughness:.69})
  if(tint)mat.color.setRGB(...tint)
  mat.userData.damp={value:0}
  return mat
}

// A soft terminator from the lamp already attenuated by its shadow.
// Separate RGB wrap widths keep the effect local to the skin transition.
const skinBRDF=T.ShaderChunk.lights_physical_pars_fragment.replace(
  'reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );',`
  float cosine=dot(geometryNormal,directLight.direction);
  vec3 wrap=vec3(.17,.092,.066);
  vec3 wrapped=max(vec3(0.),cosine+wrap)/((1.+wrap)*(1.+wrap));
  reflectedLight.directDiffuse += directLight.color*wrapped*BRDF_Lambert(material.diffuseColor);
`)

// Evaluated in the registered head mesh, never at a fixed screen location.
// Use the outfit's retained water as a dampness estimate after leaving rain.
export function skinLighting(shader,damp){
  shader.uniforms.faceDamp=damp
  shader.fragmentShader='uniform float faceDamp;\n'+shader.fragmentShader
    .replace('#include <lights_physical_pars_fragment>',skinBRDF)
    .replace('#include <lights_physical_fragment>',`
      float exposedSkin=(1.-hair)*smoothstep(23.,68.,z);
      float bridge=(1.-smoothstep(6.,19.,x))*smoothstep(26.,49.,y)*(1.-smoothstep(90.,109.,y));
      float forehead=smoothstep(94.,119.,y)*(1.-smoothstep(26.,64.,x));
      float lipFilm=exp(-dot(lip,lip));
      float sheenZone=max(max(bridge,forehead*.76),lipFilm);
      float humidity=faceDamp*smoothstep(-.22,.78,dot(normal,viewMatrix[1].xyz));
      roughnessFactor=.69+.13*hair-exposedSkin*(.14*sheenZone+.105*humidity);
      #include <lights_physical_fragment>
      material.specularColor*=mix(.43,.72+.15*humidity,exposedSkin)*clamp(occlusion,.36,1.);
    `)
}
