import * as T from '/three/three.module.js'
import {faceHorizons,faceLight} from './face-light.js'
import {skinRelief} from './skin-relief.js'

export function registeredSkin(map,tint,geometry){
  faceHorizons(geometry)
  const mat=new T.MeshStandardMaterial({map,roughness:.69})
  if(tint)mat.color.setRGB(...tint)
  mat.userData.damp={value:0}
  return mat
}

// Evaluated in the registered head mesh, never at a fixed screen location.
// Use the outfit's retained water as a dampness estimate after leaving rain.
export function skinLighting(shader,damp){
  faceLight(shader)
  shader.uniforms.faceDamp=damp
  shader.fragmentShader='uniform float faceDamp;\n'+shader.fragmentShader
    .replace('#include <lights_physical_fragment>',`
      float exposedSkin=(1.-hair)*smoothstep(23.,68.,z);
      float bridge=(1.-smoothstep(6.,19.,x))*smoothstep(26.,49.,y)*(1.-smoothstep(90.,109.,y));
      float forehead=smoothstep(94.,119.,y)*(1.-smoothstep(26.,64.,x));
      float lipFilm=exp(-dot(lip,lip));
      float sheenZone=max(max(bridge,forehead*.76),lipFilm);
      float humidity=faceDamp*smoothstep(-.22,.78,dot(normal,viewMatrix[1].xyz));
      float cheeks=exp(-dot(d,d));
      roughnessFactor=.61+.19*hair-exposedSkin*(.18*sheenZone+.087*humidity+.075*cheeks);
      #include <lights_physical_fragment>
      material.specularColor*=mix(.39,.94+.12*humidity,exposedSkin)*clamp(occlusion,.36,1.);
    `)
  skinRelief(shader,'local')
}
