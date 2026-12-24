import * as T from '/three/three.module.js'

// Matte sculpting material with an opaque tiled cover in rest space.
// Keep the real arm, hand and foot shading outside the modelling surface.
// Sample in the same bind space on both sides of the weld. The fine
// variation stays attached to the surface and fades at a distance.
export const sculptSurface=`
 varying vec3 sculptPoint;
 float fineGrain(vec3 p){
   vec3 q=fract(floor(p)*vec3(.1031,.103,.0973));
   q+=dot(q,q.yxz+33.33);
   return fract((q.x+q.y)*q.z)-.5;
 }
 vec3 clayTint(){
   vec3 p=sculptPoint*2.8;
   float res=1.-smoothstep(.84,2.7,length(fwidth(p)));
   float grain=(fineGrain(p)+fineGrain(p*.61)*.48)*res;
   return vec3(.319,.149,.096)*(1.+.16*grain);
 }`
// The upper body follows the same spine as the head. Cancel that transform
// below the waist so feet stay planted, including in the shadow pass.
export function followSpine(model,spine){
 const inverse=new T.Matrix4()
 model.customDepthMaterial=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking})
 for(const material of [model.material,model.customDepthMaterial]){
   const compile=material.onBeforeCompile,key=material.customProgramCacheKey()
   material.customProgramCacheKey=()=>key+'-waist'
   material.onBeforeCompile=function(shader,...args){
     compile.call(this,shader,...args)
     shader.uniforms.undoSpine={value:inverse}
     shader.vertexShader=`uniform mat4 undoSpine;
       attribute vec4 tailor;
       float lowerBody(){return (1.-smoothstep(89.,119.,tailor.y))*(1.-smoothstep(21.,30.,abs(tailor.x)));}
     `+shader.vertexShader.replace('#include <begin_vertex>',`
       #include <begin_vertex>
       transformed=mix(transformed,(undoSpine*vec4(transformed,1.)).xyz,lowerBody());
     `).replace('#include <defaultnormal_vertex>',`
       objectNormal=mix(objectNormal,mat3(undoSpine)*objectNormal,lowerBody());
       #include <defaultnormal_vertex>
     `)
   }
 }
 return ()=>{
   model.quaternion.copy(spine.quaternion)
   model.position.set(0,-spine.position.y,0).applyQuaternion(model.quaternion).add(spine.position)
   model.updateMatrix()
   inverse.copy(model.matrix).invert()
 }
}
export function trainingKit({map,normalMap,roughnessMap}){
 const mat=new T.MeshStandardMaterial({map,normalMap,roughnessMap})
 const tone={value:1}
 mat.userData.tone=tone
 mat.onBeforeCompile=shader=>{
   shader.uniforms.handTone=tone
   shader.vertexShader='varying vec4 suit; varying vec3 sculptPoint;\n'+shader.vertexShader
     .replace('#include <begin_vertex>','#include <begin_vertex>\nsuit=tailor;sculptPoint=position;')
   shader.fragmentShader=sculptSurface+'\nuniform float handTone; varying vec4 suit;\n'+shader.fragmentShader
     .replace('#include <map_fragment>',`
      #include <map_fragment>
      float xFit=abs(suit.x), yFit=suit.y;
      float handFit=(1.-smoothstep(-5.,9.,suit.w))*smoothstep(36.,44.,xFit);
      float armFit=smoothstep(16.,31.,xFit)*smoothstep(89.,105.,yFit);
      float sculpt=1.-max(max(armFit,handFit),1.-smoothstep(7.,16.,yFit));
      diffuseColor.rgb=mix(diffuseColor.rgb*mix(1.,handTone,handFit),clayTint()*diffuse,sculpt);
      // Privacy masks are in rest coordinates. No skin image or transparency
      // under the tiles, even from behind, below or at maximum zoom.
      float hipFit=mix(19.5,10.5,smoothstep(-3.,5.,suit.z));
      float lowerFit=max(abs(yFit-82.)-11.,xFit-hipFit);
      float upperFit=max(max(abs(yFit-128.)-8.,xFit-15.8),3.-suit.z);
      float cover=1.-smoothstep(-.1,.12,min(lowerFit,upperFit));
      vec3 cell=floor(suit.xyz*.36);
      float tile=fract(52.982*fract(dot(cell,vec3(.06711,.00584,.0895))));
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.155,.186,.2)*(.73+.48*tile),cover);
     `)
     .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.8,sculpt);')
     .replace('#include <normal_fragment_maps>','vec3 baseNormal=normal;\n#include <normal_fragment_maps>\nnormal=normalize(mix(normal,baseNormal,sculpt));')
     .replace('#include <opaque_fragment>',`
       outgoingLight=mix(outgoingLight,reflectedLight.directDiffuse+reflectedLight.indirectDiffuse,sculpt);
       #include <opaque_fragment>
     `)
 }
 return mat
}
