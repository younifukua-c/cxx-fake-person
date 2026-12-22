import * as T from '/three/three.module.js'
import {skinTint,surfaces,relief} from './dermis.js'

const colors={umber:0x39251c,walnut:0x8a5129,olive:0x64613a,slate:0x466881}
export async function complexion(face,eyes){
 const srmf=await new T.TextureLoader().loadAsync('/cache/head.webp')
 if(srmf.image.width!==2048||srmf.image.height!==2048)throw Error('皮肤贴图尺寸不匹配')
 srmf.anisotropy=8
 const skin=face.material,compose=skin.onBeforeCompile
 const v4=()=>({value:new T.Vector4()})
 const tone=v4(),fiber=v4(),skinLight=v4(),creasesA=v4(),creasesB=v4(),pigment=v4(),roots=v4(),detail=v4()
 const tint=v4(),lesions=v4()
 // Chart coordinates and paint masks follow the neutral skin even while
 // the nose, jaw and mouth are sculpted. SRMF is a linear data texture.
 face.geometry.setAttribute('rest',face.geometry.attributes.position.clone())
 const turtleneck={value:0}
 face.userData.turtleneck=turtleneck
 skin.customProgramCacheKey=()=>'portrait-srmf-1'
 skin.onBeforeCompile=shader=>{
   compose(shader)
   Object.assign(shader.uniforms,{srmf:{value:srmf},tone,fiber,skinLight,creasesA,creasesB,pigment,roots,detail,tint,lesions})
   shader.uniforms.turtleneck=turtleneck
   shader.vertexShader='attribute vec3 rest; uniform float turtleneck;\n'+shader.vertexShader.replace('vHead=position;', 'vHead=rest;')
     .replace('#include <project_vertex>',`
        transformed.xz*=1.-.72*turtleneck*(1.-smoothstep(-124.,-66.,rest.y));
        #include <project_vertex>
     `)
   shader.fragmentShader='uniform sampler2D srmf; uniform vec4 tone,fiber,skinLight,creasesA,creasesB,pigment,roots,detail,tint,lesions;\n'+shader.fragmentShader
    .replace(/float shade=mask\*max\([^;]+;/,
      'float chinSpot=exp(-.017*u*u-.066*pow(abs(h+9.),2.)); float shade=min(.91,mask*max(.76*brow*fiber.x,(1.-lip)*max(.67*moustache*fiber.y,max(.53*beard,.61*chinSpot)*fiber.z)));')
    .replace('float fatigue=','float fatigue=detail.x*')
    .replace('1.+.39*furrow','1.+.39*furrow*tone.w')
    .replace('*crow*smoothstep','*crow*creasesA.x*smoothstep')
    .replace('*mask*bridge;','*mask*bridge*creasesA.y;')
    .replace('*freckle;','*freckle*pigment.x;')
    .replace('1.-.22*mask*exp(-pow(abs(u-36.+h*.41)/2.8,2.)-pow(abs(h-17.)/18.,2.));',`
      1.-min(.74,.22*mask*creasesA.z*exp(-pow(abs(u-36.+h*.41)/2.8,2.)-pow(abs(h-17.)/creasesA.w,2.)));
      float foldPath=u-35.+.44*h+.008*(h-12.)*(h-12.);
      float groove=exp(-pow(abs(foldPath)/1.8,2.)-pow(abs(h-14.)/creasesA.w,2.))*mask;
      float mouthCrease=exp(-pow(abs(u-28.+.18*h)/2.2,2.)-pow(abs(h+5.)/11.,2.))*mask;
      float ridge=h+.004*u*u+.72*sin(u*.25)+.35*sin(vHead.x*.5);
      float forehead=exp(-pow(abs(sin(.32*(ridge-106.)))/.33,2.)-pow(abs(h-126.)/19.,2.)-pow(u/43.,2.))*mask;
      diffuseColor.rgb*=max(.22,1.-.23*(groove*creasesB.x+mouthCrease*creasesB.y+forehead*creasesB.z));
      diffuseColor.rgb*=1.+vec3(.32,-.17,-.13)*lip*pigment.y*mask;
      diffuseColor.rgb*=1.+vec3(.29,-.17,-.18)*pigment.z*mask*exp(-pow(u/21.,2.)-pow(abs(h-38.)/15.,2.));
      float blotch=smoothstep(.66,1.,mottling*.48+bristle*.18+.41)*cheek;
      diffuseColor.rgb*=1.-blotch*vec3(.24,.41,.55)*pigment.w;
      diffuseColor.rgb*=1.+(bristle-.5)*.18*mask*detail.y;
      diffuseColor.rgb=mix(diffuseColor.rgb,sqrt(max(vec3(0.),diffuseColor.rgb))*vec3(.56,.42,.35),detail.z*mask*(1.-lip));
    `)
    .replace('float bead=','float bead=detail.w*')
    .replace('smoothstep(18.,69.,h)','smoothstep(18.-roots.w*23.,69.-roots.w*23.,h)')
    .replace('scruff*(.54','scruff*fiber.w*(.54')
    .replace('float hair=smoothstep',`
      hairHeight+=roots.x*16.*(1.-smoothstep(.4,1.55,angle))-roots.y*16.*exp(-angle*angle*54.)
         +roots.z*21.*exp(-pow(abs(angle-.78)*4.,2.))-roots.w*18.*temple;
      float hair=fiber.w*smoothstep`)
    .replace('#include <roughnessmap_fragment>',`
      #include <roughnessmap_fragment>
      vec4 channels=texture2D(srmf,vMapUv);
      vec3 low=textureLod(map,vMapUv,3.6).rgb;
      diffuseColor.rgb=mix(diffuseColor.rgb,low*.9,tint.w*mask*(1.-lip)*(1.-hair)*(1.-shade));
      diffuseColor.rgb*=tint.rgb;
      roughnessFactor=clamp(channels.g+skinLight.x+.02,.31,.91);
      diffuseColor.rgb*=exp2(tone.x)*vec3(1.+.25*tone.y,1.,1.-.31*tone.y);
      float blushMask=mask*exp(-pow(abs(u-42.)/23.,2.)-pow(abs(h-41.)/25.,2.));
      diffuseColor.rgb*=1.+blushMask*tone.z*vec3(.28,-.17,-.12);
    `)
    .replace('#include <lights_physical_fragment>',`
      ${relief}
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
 const silver={value:0}
 beard.geometry.setAttribute('rest',beard.geometry.attributes.position.clone())
 mat.onBeforeCompile=shader=>{
   shader.uniforms.fiber=fiber;shader.uniforms.silver=silver
   shader.vertexShader='attribute vec3 rest; varying float amount; uniform vec4 fiber;\n'+shader.vertexShader
     .replace('#include <begin_vertex>','#include <begin_vertex>\namount=rest.y>65.?fiber.x:(rest.y>6.&&abs(rest.x)<38.?fiber.y:fiber.z);')
   shader.fragmentShader='varying float amount;uniform float silver;\n'+shader.fragmentShader
     .replace('#include <opaque_fragment>','diffuseColor.a*=amount; outgoingLight=outgoingLight*(1.+min(0.,silver))+.24*max(0.,silver);\n#include <opaque_fragment>')
 }
 const eyesMat=eyes.material
 eyesMat.uniforms.catchlight={value:1}
 const optical=v4()
 eyesMat.uniforms.opticalShape=optical
 eyesMat.fragmentShader='uniform float catchlight;uniform vec4 opticalShape;\n'+eyesMat.fragmentShader
    .replace('p=coord-aim','p=(coord-aim)/opticalShape.x')
    .replace('2.95,3.55,r','2.95,3.55,r/opticalShape.y')
    .replace('mix(lens,white,','mix(lens,white*opticalShape.z*vec3(1.+opticalShape.w*.65,1.-opticalShape.w*.34,1.-opticalShape.w*.27),')
    .replaceAll('eye+=vec3','eye+=catchlight*vec3')
 return (parts,v)=>{
   const [strength,smooth,acne,pits,spots]=surfaces[parts.texture]
   tint.value.set(...skinTint[parts.pigment],smooth)
   lesions.value.set(acne,pits,spots,0)
   optical.value.set(1+v.irisSize*.23,1+v.pupil*.52,1+v.white*.68,v.redEye)
   silver.value=v.beardGrey
   roots.value.set(v.line,v.widow,v.templeHair,v.sideburn)
   const stress=.75*v.years+.55*v.wear-.38*v.female
   const factor=x=>T.MathUtils.clamp(1+stress+x,0,2.65)
   creasesA.value.set(factor(v.crow),factor(v.frown),factor(v.fold),18+11*v.foldLength)
   creasesB.value.set(stress+v.fold,Math.max(-.8,stress+v.marionette),Math.max(-.46,stress+v.foreheadLines),0)
   pigment.value.set(factor(v.freckle*1.65),v.lipTone+.18*v.female,v.sunburn,Math.max(-.5,v.spots+stress*.5))
   detail.value.set(factor(v.shadow),v.pore+.31*stress,Math.max(0,-stress)*.24,1+v.moisture)
   const color=eyesMat.uniforms.iris.value
   color.setHex(colors[parts.iris]).multiplyScalar(2**(v.iris*1.75))
   eyesMat.uniforms.catchlight.value=1+.95*v.glint
   const [rough,light,soft,age,warm]={
     natural:[0,1,1,1,0],dew:[-.106,1.41,.78,1,-.14],
     field:[.09,.84,.45,1.49,.38],silk:[.011,.86,1.48,.46,.08]
   }[parts.skin]
   tone.value.set(.84*v.tone-.15*stress,v.warm+warm,v.blush,age*factor(v.age))
   skinLight.value.set(rough+.24*v.rough,light*(1+v.spec*.96),soft*(1+v.soft),0)
   const n=strength*(parts.skin==='silk'?.59:.94)*(1+v.normal*.96)*Math.max(.31,1+stress*.43)
   skin.normalScale.set(n,-n)
   const b=parts.beard,d=1+v.beard*.68
   fiber.value.set(1+v.browHair*.73,b==='clean'||b==='chin'?0:d,b==='clean'||b==='lip'?0:d,parts.hair==='none'?0:1)
 }
}
