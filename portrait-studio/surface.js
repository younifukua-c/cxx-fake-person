import * as T from '/three/three.module.js'

const colors={umber:0x39251c,walnut:0x8a5129,olive:0x64613a,slate:0x466881}
export async function complexion(face,eyes){
 const srmf=await new T.TextureLoader().loadAsync('/cache/head.webp')
 if(srmf.image.width!==2048||srmf.image.height!==2048)throw Error('皮肤贴图尺寸不匹配')
 srmf.anisotropy=8
 const skin=face.material,compose=skin.onBeforeCompile
 const v4=()=>({value:new T.Vector4()})
 const tone=v4(),fiber=v4(),skinLight=v4()
 // Chart coordinates and paint masks follow the neutral skin even while
 // the nose, jaw and mouth are sculpted. SRMF is a linear data texture.
 face.geometry.setAttribute('rest',face.geometry.attributes.position.clone())
 skin.customProgramCacheKey=()=>'portrait-srmf-1'
 skin.onBeforeCompile=shader=>{
   compose(shader)
   Object.assign(shader.uniforms,{srmf:{value:srmf},tone,fiber,skinLight})
   shader.vertexShader='attribute vec3 rest;\n'+shader.vertexShader.replace('vHead=position;', 'vHead=rest;')
   shader.fragmentShader='uniform sampler2D srmf; uniform vec4 tone,fiber,skinLight;\n'+shader.fragmentShader
    .replace(/float shade=mask\*max\([^;]+;/,
      'float chinSpot=exp(-.017*u*u-.066*pow(abs(h+9.),2.)); float shade=min(.91,mask*max(.76*brow*fiber.x,(1.-lip)*max(.67*moustache*fiber.y,max(.53*beard,.61*chinSpot)*fiber.z)));')
    .replace('float fatigue=','float fatigue=tone.w*')
    .replace('scruff*(.54','scruff*fiber.w*(.54')
    .replace('float hair=smoothstep','float hair=fiber.w*smoothstep')
    .replace('#include <roughnessmap_fragment>',`
      #include <roughnessmap_fragment>
      vec4 channels=texture2D(srmf,vMapUv);
      roughnessFactor=clamp(channels.g+skinLight.x+.02,.31,.91);
      diffuseColor.rgb*=exp2(tone.x)*vec3(1.+.25*tone.y,1.,1.-.31*tone.y);
      float blushMask=mask*exp(-pow(abs(u-42.)/23.,2.)-pow(abs(h-41.)/25.,2.));
      diffuseColor.rgb*=1.+blushMask*tone.z*vec3(.28,-.17,-.12);
    `)
    .replace('#include <lights_physical_fragment>',`
      #include <lights_physical_fragment>
      material.specularColor=vec3(.041*channels.r*skinLight.y*(1.-.99*hair));
    `)
    .replace('#include <opaque_fragment>',`
      // Warm wrap and grazing fuzz are a local approximation of skin
      // scattering, not the engine's screen-space subsurface pass.
      float rim=pow(1.-max(0.,dot(normal,normalize(vViewPosition))),3.);
      vec3 wrap=diffuseColor.rgb*vec3(.34,.15,.092)*(.32+rim)*skinLight.z;
      outgoingLight+=(wrap+channels.a*rim*vec3(.047,.038,.031)*skinLight.y)*(1.-hair);
      outgoingLight=mix(outgoingLight, hairLine*(.35+.35*bristle),hair*.92);
      #include <opaque_fragment>
    `)
 }
 const beard=face.children.find(c=>c.isLineSegments)
 const mat=beard.material
 beard.geometry.setAttribute('rest',beard.geometry.attributes.position.clone())
 mat.onBeforeCompile=shader=>{
   shader.uniforms.fiber=fiber
   shader.vertexShader='attribute vec3 rest; varying float amount; uniform vec4 fiber;\n'+shader.vertexShader
     .replace('#include <begin_vertex>','#include <begin_vertex>\namount=rest.y>65.?fiber.x:(rest.y>6.&&abs(rest.x)<38.?fiber.y:fiber.z);')
   shader.fragmentShader='varying float amount;\n'+shader.fragmentShader
     .replace('#include <opaque_fragment>','diffuseColor.a*=amount;\n#include <opaque_fragment>')
 }
 const eyesMat=eyes.material
 eyesMat.uniforms.catchlight={value:1}
 eyesMat.fragmentShader='uniform float catchlight;\n'+eyesMat.fragmentShader
    .replaceAll('eye+=vec3','eye+=catchlight*vec3')
 return (parts,v)=>{
   const color=eyesMat.uniforms.iris.value
   color.setHex(colors[parts.iris]).multiplyScalar(2**(v.iris*1.75))
   eyesMat.uniforms.catchlight.value=1+.95*v.glint
   const [rough,light,soft,age,warm]={
     natural:[0,1,1,1,0],dew:[-.106,1.41,.78,1,-.14],
     field:[.09,.84,.45,1.49,.38],silk:[.011,.86,1.48,.46,.08]
   }[parts.skin]
   tone.value.set(.84*v.tone,v.warm+warm,v.blush,age*(1+.95*v.age))
   skinLight.value.set(rough+.24*v.rough,light*(1+v.spec*.96),soft*(1+v.soft),0)
   const n=(parts.skin==='silk'?.59:.94)*(1+v.normal*.96)
   skin.normalScale.set(n,-n)
   const b=parts.beard,d=1+v.beard*.68
   fiber.value.set(1+v.browHair*.73,b==='clean'||b==='chin'?0:d,b==='clean'||b==='lip'?0:d,parts.hair==='none'?0:1)
 }
}
