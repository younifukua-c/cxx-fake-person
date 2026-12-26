import * as T from '/three/three.module.js'
import {surface} from './estate-surfaces.js'

// The forged scan supplies micro-relief. Keep the alloy colour independent
// of the photographed iron's dark albedo. Window and shelf highlights use
// the reflection vector, so they roll across a curved edge instead of being
// painted into the diffuse map. No extra scene render or global environment.
function finish(name,metal,rough,relief){
  const mat=surface('forged',{normal:relief,rough})
  mat.name=name
  mat.metalness=metal
  mat.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader
      .replace('#include <map_fragment>',`
        vec3 scaleColor=texture2D(map,vMapUv).rgb;
        float grain=texture2D(roughnessMap,vRoughnessMapUv*vec2(2.4,25.3)).g;
        float wear=texture2D(roughnessMap,vRoughnessMapUv).g;
        float patina=smoothstep(.035,.24,scaleColor.r);
        diffuseColor.rgb*=mix(vec3(.74,.71,.64),vec3(1.14,1.16,1.12),patina)+.19*grain;
      `)
      .replace('#include <roughnessmap_fragment>',`
        float roughnessFactor=roughness*(.56+.28*grain+.44*wear+.13*(1.-patina));
      `)
      .replace('#include <opaque_fragment>',`
        vec3 eyeRay=isOrthographic?vec3(0.,0.,1.):normalize(vViewPosition);
        vec3 r=inverseTransformDirection(reflect(-eyeRay,normal),viewMatrix);
        float blur=roughnessFactor*roughnessFactor;
        float sky=smoothstep(-.28-blur,.57+blur,r.y);
        float sill=(1.-smoothstep(0.,.12+blur,abs(r.y-.18)));
        float across=abs(r.x+.28*r.z);
        float pane=(1.-smoothstep(.18,.22+blur,across))*smoothstep(.06,.15+blur,r.y);
        float strip=exp(-abs(r.x-.42*r.z)*6./(.12+blur));
        float bar=1.-smoothstep(.016,.03+blur,across);
        float transom=1.-smoothstep(.012,.025+blur,abs(r.y-.48));
        vec3 env=mix(vec3(.15,.081,.046),vec3(.53,.58,.63),sky);
        env+=vec3(1.,.84,.57)*(.67*sill+strip)+vec3(.74,.85,1.)*pane*(1.44-.68*bar-.52*transom);
        float edge=pow(1.-clamp(dot(eyeRay,normal),0.,1.),4.);
        float power=clamp(.16+dot(reflectedLight.indirectDiffuse+reflectedLight.directDiffuse,vec3(.75,1.,.3)),.13,1.);
        outgoingLight+=power*env*mix(mix(vec3(.04),diffuseColor.rgb,metalness),vec3(.91),edge)*(1.-.64*blur);
        #include <opaque_fragment>
      `)
  }
  return mat
}

export function cookMetals(s){
  s.satin=finish('Hood • satin bronze',.64,.365,.29)
  s.satin.vertexColors=true
  s.brushed=finish('Range • brushed bronze',.58,.39,.14)
  s.nickel=finish('Range • nickel rim',.76,.23,.09)
  s.blackiron=finish('Range • cast iron',.38,.63,.72)
  s.japan=finish('Range • black enamel',.27,.26,.045)
  s.pilot=new T.MeshBasicMaterial({color:0xfff1cb})
}
