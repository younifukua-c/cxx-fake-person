import {UniformsLib,UniformsUtils} from '/three/three.module.js'

// Corneas and line strands are custom shaders. Read the scene's existing
// lights in view space just like Three's physical skin, including turns.
export function roomLights(material){
  Object.assign(material.uniforms,UniformsUtils.clone(UniformsLib.lights))
  material.lights=true
  material.vertexShader=`
    #if NUM_DIR_LIGHTS > 0
      struct DirectionalLight{vec3 direction;vec3 color;};
      uniform DirectionalLight directionalLights[NUM_DIR_LIGHTS];
    #endif
    vec3 portraitLight(){
      #if NUM_DIR_LIGHTS > 0
        return directionalLights[0].direction;
      #else
        return normalize(vec3(-.62,.58,.74));
      #endif
    }
    vec3 portraitColour(){
      #if NUM_DIR_LIGHTS > 0
        return clamp(vec3(.36)+.31*directionalLights[0].color,vec3(.36),vec3(1.4));
      #else
        return vec3(.84);
      #endif
    }
  `+material.vertexShader
}
