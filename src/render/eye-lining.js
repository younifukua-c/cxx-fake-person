import {surface} from './estate-surfaces.js'
import {depth} from './estate-craft.js'
import {wallHeight} from '../core/home-scale.js'

// A clear cased opening from lounge to dining room. Carry the timber
// down at the existing wall ends only, outside the original walk lane.
export function roomOpening(a,parent,[x,y],[u,v],top){
  const w=Math.hypot(u-x,(v-y)/depth),yaw=-Math.atan2((v-y)/depth,u-x)
  const board=(kind,color,h,t,d)=>a.beam(parent,kind,color,(x+u)*.5,h,(y+v)*.5/depth,w+8,t,d,0,yaw)
  board('plaster',0xc39b6e,(wallHeight+top)/2,top-wallHeight+2,17)
  board('wood',0x6a402b,wallHeight-4,22,27)
  board('wood',0xb08557,wallHeight-11,3,29)
  board('wood',0x66442b,top-7,14,23)
  for(const [px,py] of [[x,y],[u,v]]){
    const post=(color,h,height,size)=>a.beam(parent,'wood',color,px,h,py/depth,size,height,size,0,yaw)
    post(0x74482a,wallHeight/2,wallHeight,19)
    for(const [h,t,d] of [[10,20,24],[22,4,22],[274,4,24],[280,9,27],[286,4,31]])
      post(h===280?0x9c653e:0x65412d,h,t,d)
  }
}

// The wall faces are instanced boxes split into short and long runs. Use
// world dimensions so neither a lintel nor an entire room stretches one
// texture over its width. Sample the fine grain of a limewash scan over a
// lighter fresh coat, without copying the scan's flaking paint in every bay.
export function finishLime(a,top){
  const scan=surface('limewash')
  const {plaster}=a.surfaces
  Object.assign(plaster,{map:scan.map,normalMap:scan.normalMap,roughnessMap:scan.roughnessMap})
  plaster.normalScale.setScalar(.19)
  plaster.color.setRGB(4.23,5.4,6.77)
  plaster.onBeforeCompile=shader=>{
    shader.uniforms.roomHeight={value:top}
    shader.vertexShader='varying vec3 wallAt;\n'+shader.vertexShader.replace('#include <uv_vertex>',`
      #include <uv_vertex>
      mat4 place=modelMatrix;
      #ifdef USE_INSTANCING
        place*=instanceMatrix;
      #endif
      vec3 pos=(place*vec4(position,1.)).xyz;
      vec3 axis=abs(normalize(mat3(place)*normal));
      vec2 plane=axis.y>.9?pos.xz:vec2(axis.x>axis.z?pos.z:pos.x,pos.y);
      wallAt=vec3(plane/415.,pos.y);
      vMapUv=wallAt.xy;
      vNormalMapUv=vMapUv;
      vRoughnessMapUv=vMapUv;
    `)
    shader.fragmentShader='varying vec3 wallAt; uniform float roomHeight;\n'+shader.fragmentShader
      .replace('#include <map_fragment>',`
        // Continuous world UVs avoid mirroring the flakes on either side
        // of every board. Keep the fine relief, not the baked water stains.
        vec2 base=mat2(.961,.275,-.275,.961)*vMapUv+vec2(.14,.38);
        vec3 sampleCoat=texture2D(map,base).rgb;
        vec3 low=textureLod(map,base,5.).rgb;
        vec3 tooth=clamp(sampleCoat-low,vec3(-.031),vec3(.031));
        vec3 clean=mix(vec3(.241,.227,.209),low,.025)+tooth*.39;
        vec2 broad=mat2(.8,.6,-.6,.8)*vMapUv*.52+vec2(.17,.32);
        float lime=dot(texture2D(map,broad).rgb,vec3(.24,.62,.14));
        float falloff=smoothstep(.0,30.,min(roomHeight-wallAt.z,wallAt.z-55.));
        float shadow=wallAt.z>roomHeight-.5?.96:mix(.74,1.,falloff);
        diffuseColor.rgb*=clean*shadow*(.985+.057*lime);
      `)
      .replace('#include <normal_fragment_maps>',`
        vec3 relief=texture2D(normalMap,base).xyz*2.-1.;
        relief.xy=clamp(relief.xy,vec2(-.19),vec2(.19))*normalScale;
        normal=normalize(tbn*relief);
      `)
  }
  plaster.needsUpdate=true
}
