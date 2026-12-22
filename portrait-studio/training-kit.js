import * as T from '/three/three.module.js'

// Stable textile coordinates in the undistorted A pose, measured in cm.
// Shirt, cuffs, waistband and pants are opaque throughout. Only the hands
// and feet use the skin maps. The neck opening is closed by a knitted collar.
export function trainingKit({map,normalMap,roughnessMap}){
 const mat=new T.MeshStandardMaterial({map,normalMap,roughnessMap})
 const tone={value:1}
 mat.userData.tone=tone
 mat.onBeforeCompile=shader=>{
   shader.uniforms.handTone=tone
   shader.vertexShader='attribute vec4 tailor;varying vec4 suit;\n'+shader.vertexShader
     .replace('#include <begin_vertex>','#include <begin_vertex>\nsuit=tailor;')
   shader.fragmentShader='uniform float handTone; varying vec4 suit;\n'+shader.fragmentShader
     .replace('#include <map_fragment>',`
      #include <map_fragment>
      float cx=abs(suit.x), cy=suit.y, cz=suit.z, cuff=suit.w;
      if(cy>78.)diffuseColor.rgb*=handTone;
      float border=min(cy-12.5,cuff);
      float edge=max(fwidth(border),.032);
      float textile=smoothstep(-edge,edge,border);
      float top=smoothstep(95.8,96.15,cy+max(0.,cx-18.));
      float seam=abs(cx-9.-.58*(150.-cy)+.014*cz*cz);
      float armSide=smoothstep(-.34,.34,cx-9.-.58*(150.-cy)+.014*cz*cz);
      vec3 cloth=mix(vec3(.021,.030,.044),mix(vec3(.059,.104,.139),vec3(.031,.052,.077),armSide),top);
      float trim=max(1.-smoothstep(.05,.26,seam),1.-smoothstep(.05,.22,abs(seam-.42)))*smoothstep(128.,135.,cy);
      float belt=1.-smoothstep(2.,2.18,abs(cy-94.));
      float rib=max(belt,1.-smoothstep(2.8,3.05,border));
      float band=1.-smoothstep(.065,.18,abs(border-3.43));
      float piping=max(trim,band);
      cloth=mix(cloth,vec3(.012,.021,.035),rib);
      cloth=mix(cloth,vec3(.20,.30,.33),.67*piping);
      float bias=cx*1.31+cz;
      float thread=.5*(sin(39.*bias+cy*5.)+cos(51.*cy-3.*bias));
      float fade=1.-smoothstep(.06,.25,fwidth(bias)+fwidth(cy));
      cloth*=1.+fade*mix(.115*thread,.146*cos(22.*bias),rib);
      diffuseColor.rgb=mix(diffuseColor.rgb,cloth,textile);
     `)
     .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.84,textile);')
     .replace('#include <normal_fragment_maps>','vec3 baseNormal=normal;\n#include <normal_fragment_maps>\nnormal=normalize(mix(normal,baseNormal,textile));')
 }
 return mat
}
