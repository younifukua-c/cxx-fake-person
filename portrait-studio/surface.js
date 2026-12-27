import * as T from '/three/three.module.js'
import {skinGrade,surfaces,relief} from './dermis.js'
import {skinMaps} from './skin-maps.js'
import {eyeSurface} from './eyes.js'

const colors={umber:0x39251c,walnut:0x8a5129,olive:0x64613a,slate:0x466881}
export async function complexion(face,eyes){
 const srmf=await new T.TextureLoader().loadAsync('/cache/head.webp')
 if(srmf.image.width!==2048||srmf.image.height!==2048)throw Error('皮肤贴图尺寸不匹配')
 srmf.anisotropy=8
 const maps=skinMaps(face,srmf)
 const skin=face.material,compose=skin.onBeforeCompile
 const v4=()=>({value:new T.Vector4()})
 const tone=v4(),fiber=v4(),skinLight=v4(),creasesA=v4(),creasesB=v4(),pigment=v4(),roots=v4(),detail=v4()
 const tint=v4(),lesions=v4(),lidShape=v4(),localFinish=v4()
 const hairBase={value:new T.Color()}
 skin.userData.hairBase=hairBase
 const silverRootColor=new T.Color(.21,.196,.18)
 // Chart coordinates and paint masks follow the neutral skin even while
 // the nose, jaw and mouth are sculpted. SRMF is a linear data texture.
 face.geometry.setAttribute('rest',face.geometry.attributes.position.clone())
 face.geometry.setAttribute('lidCorrection',new T.BufferAttribute(new Float32Array(face.geometry.attributes.position.count),1))
 const turtleneck={value:0},collar={value:new T.Vector2()}
 face.userData.turtleneck=turtleneck
 face.userData.collar=collar
 skin.customProgramCacheKey=()=>'portrait-srmf-3'
 skin.onBeforeCompile=shader=>{
   compose(shader)
   shader.uniforms.hairLine=hairBase
   shader.uniforms.localFinish=localFinish
   shader.fragmentShader='uniform vec4 localFinish;\n'+shader.fragmentShader
   Object.assign(shader.uniforms,{srmf:maps.materialMap,tone,fiber,skinLight,creasesA,creasesB,pigment,roots,detail,tint,lesions,lidShape})
   shader.uniforms.collar=collar
   shader.uniforms.closing=eyes.material.uniforms.lid
   shader.vertexShader='attribute vec3 rest; attribute float beardMask,browMask,lidCorrection; varying float whisker,browWeight; uniform float closing; uniform vec2 collar;\n'+shader.vertexShader.replace('vHead=position;', 'vHead=rest; whisker=beardMask; browWeight=browMask;')
     .replace('#include <morphtarget_vertex>',`
        #include <morphtarget_vertex>
        transformed.y+=closing*lidCorrection;
        float coveredNeck=collar.x+collar.y*(1.-smoothstep(-28.,12.,rest.z));
        transformed.xz*=1.-.48*coveredNeck*(1.-smoothstep(-96.,-51.,rest.y));
     `)
   shader.fragmentShader='varying float whisker,browWeight; uniform sampler2D srmf; uniform float closing; uniform vec4 lidShape,tone,fiber,skinLight,creasesA,creasesB,pigment,roots,detail,tint,lesions;\n'+shader.fragmentShader
    .replace('float cavity=texture2D(creases,vMapUv).r;',`
      float soften=clamp(-localFinish.x,0.,1.);
      float cavity=mix(texture2D(creases,vMapUv).r,textureLod(creases,vMapUv,2.3).r,soften);
    `)
    .replace(/float shade=mask\*max\([^;]+;/,`
      float shade=min(.91,max(mask*.76*browWeight*fiber.x*(1.+localFinish.w*.94),(1.-lip)*whisker));
      // Suppress follicle dots from the stock scan under a clean shave.
      // Work in rest space, before applying painted moles and other details.
      float upperLip=exp(-pow(abs(h-18.+.009*u*u)/7.,2.))*(1.-smoothstep(24.,36.,u));
      float chin=smoothstep(-52.,-34.,h)*(1.-smoothstep(-14.,1.+.17*u,h))*(1.-smoothstep(32.,57.,u));
      float bareSkin=fiber.y*max(upperLip,chin)*mask*specAccess*(1.-lip)*(1.-shade);
      cavity=mix(cavity,textureLod(creases,vMapUv,2.5).r,.82*bareSkin);
    `)
    .replace('float fatigue=','float fatigue=min(1.54,detail.x)*')
    .replace('float orbitH=',`
      // Trace the upper rim in the mesh's rest coordinates, so the shading
      // follows the lid through blinks, changes of aperture and head turns.
      float eyeX=u-35.6;
      float lidArc=h-89.65+.016*eyeX*eyeX-.055*eyeX;
      float lidMask=mask*(1.-smoothstep(9.,16.,abs(eyeX)))*(1.-.78*closing);
      float covered=1.-smoothstep(-.91,-.08,lidShape.x);
      float innerCover=1.-smoothstep(-8.,7.,eyeX);
      float creaseDepth=smoothstep(-.86,.81,lidShape.x)*(1.-innerCover*max(0.,lidShape.y*.74+lidShape.z*.64));
      float lash=h-85.35+.016*eyeX*eyeX-.072*eyeX;
      float foldShadow=exp(-1.15*lidArc*lidArc);
      float lashShadow=exp(-1.46*lash*lash);
      cavity=mix(cavity,max(.82,cavity),covered*lidMask*foldShadow);
      diffuseColor.rgb*=1.-lidMask*(.43*creaseDepth*foldShadow+lidShape.w*lashShadow);
      float orbitH=`)
    .replace('float mask=smoothstep',`
      // The fill and edge lights have no shadow map. Apply occlusion to
      // reflections and wrap inside the nostrils as well as to the albedo.
      // The baked visibility moves with each vertex under nose edits.
      float noseRegion=smoothstep(78.,87.,vHead.z)*(1.-smoothstep(16.,22.,u))*
        smoothstep(22.,29.,h)*(1.-smoothstep(45.,53.,h));
      float recess=noseRegion*(1.-smoothstep(.43,.89,shadow));
      float lipShade=smoothstep(76.,87.,vHead.z)*(1.-smoothstep(24.,33.,u))*
         (1.-smoothstep(2.,8.,abs(h-6.)))*(1.-smoothstep(.29,.82,shadow));
      float specAccess=(1.-recess)*(1.-lipShade);
      float mask=smoothstep`)
    .replace('.27*mask*exp(-pow(abs(u-49.', '.27*(1.-creasesB.w)*mask*exp(-pow(abs(u-49.')
    .replace('1.+.39*furrow','1.+.39*furrow*tone.w')
    .replace('*crow*smoothstep','*crow*creasesA.x*smoothstep')
    .replace('*mask*bridge;',`*mask*bridge*creasesA.y;
      float line=u-4.3-.11*(h-100.)+.62*sin(.25*h+.9*sign(vHead.x));
      float knot=exp(-pow(abs(h-103.)/12.,2.))*mask*max(0.,creasesA.y-.68);
      diffuseColor.rgb*=1.+knot*(.065*exp(-pow(abs(line+1.6)/1.3,2.))-.18*exp(-line*line));
    `)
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
    .replace('float bead=','float bead=(1.-recess)*detail.w*')
    .replace('smoothstep(18.,69.,h)','smoothstep(18.-roots.w*23.,69.-roots.w*23.,h)')
    .replace('scruff*(.54','scruff*fiber.w*(.54')
    .replace('float hair=smoothstep',`
      hairHeight+=2.6*sin(angle*18.+.07*vHead.x)+1.3*sin(vHead.x*1.1)+4.*(bristle-.5);
      hairHeight+=roots.x*16.*(1.-smoothstep(.4,1.55,angle))-roots.y*16.*exp(-angle*angle*54.)
         +roots.z*21.*exp(-pow(abs(angle-.78)*4.,2.))-roots.w*18.*temple;
      float hair=fiber.w*smoothstep`)
    .replace('#include <roughnessmap_fragment>',`
      #include <roughnessmap_fragment>
      vec4 channels=mix(texture2D(srmf,vMapUv),textureLod(srmf,vMapUv,2.15),soften*.84);
      vec3 low=textureLod(map,vMapUv,3.6).rgb;
      // Vary scan contrast without erasing the crease, lip or contact shadows.
      vec3 rawColor=texture2D(map,vMapUv).rgb;
      vec3 medium=textureLod(map,vMapUv,2.35).rgb;
      vec3 contrast=clamp((rawColor-medium)/max(rawColor,vec3(.03)),vec3(-.6),vec3(.6));
      diffuseColor.rgb*=1.+bareSkin*(vec3(.13,.037,.013)+
        vec3(.16,.023,.0)*upperLip-.7*contrast);
      diffuseColor.rgb*=1.+localFinish.x*contrast*(1.-hair);
      diffuseColor.rgb=mix(diffuseColor.rgb,low*.9,tint.w*mask*(1.-lip)*(1.-hair)*(1.-shade));
      diffuseColor.rgb*=tint.rgb;
      roughnessFactor=clamp(channels.g+skinLight.x+.02,.31,.91);
      float blushMask=mask*exp(-pow(abs(u-42.)/23.,2.)-pow(abs(h-41.)/25.,2.));
      float tZone=mask*exp(-pow(u/18.,2.)-pow(abs(h-49.)/27.,2.))*specAccess;
      roughnessFactor=clamp(roughnessFactor-.20*(localFinish.y*blushMask+localFinish.z*tZone),.27,.94);
      diffuseColor.rgb*=1.+blushMask*tone.z*vec3(.28,-.17,-.12);
    `)
    .replace('#include <normal_fragment_maps>',`
      vec3 cleanNormal=normal;
      #include <normal_fragment_maps>
      normal=normalize(mix(normal,cleanNormal,bareSkin*fiber.z));
    `)
    .replace('#include <lights_physical_fragment>',`
      ${relief}
      roughnessFactor=mix(roughnessFactor,.86,1.-specAccess);
      #include <lights_physical_fragment>
      material.specularColor=vec3(.041*channels.r*skinLight.y*(1.-.99*hair)*specAccess);
    `)
    .replace('#include <opaque_fragment>',`
      // Warm wrap and grazing fuzz are a local approximation of skin
      // scattering, not the engine's screen-space subsurface pass.
      float rim=pow(1.-max(0.,dot(normal,normalize(vViewPosition))),3.);
      vec3 wrap=diffuseColor.rgb*vec3(.34,.15,.092)*(.32+rim)*skinLight.z;
      outgoingLight-=(1.-specAccess)*(reflectedLight.directSpecular+reflectedLight.indirectSpecular);
      outgoingLight+=(wrap+channels.a*rim*vec3(.047,.038,.031)*skinLight.y)*(1.-hair)*specAccess;
      outgoingLight*=mix(vec3(1.),vec3(.39,.25,.19),recess);
      outgoingLight=mix(outgoingLight, hairLine*(.42+.56*bristle),hair*.86);
      #include <opaque_fragment>
    `)
 }
 // The editable groom now has separate surface-bound brows and beard.
 const fallback=face.children.find(c=>c.isLineSegments)
 face.remove(fallback)
 fallback.geometry.dispose()
 fallback.material.dispose()
 const updateEyes=eyeSurface(eyes.material)
 return (parts,v,sources)=>{
   const [strength,smooth,acne,pits,spots]=surfaces[parts.texture]
   const silverRoots=Math.max(0,v.grey)
   hairBase.value.setRGB(.011,.009,.008).multiplyScalar(2**(v.strand*3.3))
     .lerp(silverRootColor,silverRoots*.86)
   const {rough,light,soft,age,stress,rgb}=skinGrade(parts,v)
   tint.value.set(...rgb,smooth)
   localFinish.value.set(v.skinGrain,v.cheekGlow,v.noseGlow,v.browShade)
   lesions.value.set(acne,pits,spots,0)
   updateEyes(v,colors[parts.iris])
   const lashCover=(1+v.lashDensity)*(.29+.12*v.lashGauge+.05*v.lashShade)
   lidShape.value.set(v.lidFold,v.creaseFan,v.medialVeil,.07+Math.min(.58,lashCover))
   roots.value.set(v.line,v.widow,v.templeHair,v.sideburn)
   const factor=x=>T.MathUtils.clamp(1+stress+x,0,2.65)
   creasesA.value.set(factor(v.crow),factor(v.frown),factor(v.fold),18+11*v.foldLength)
   creasesB.value.set(stress+v.fold,Math.max(-.8,stress+v.marionette),Math.max(-.46,stress+v.foreheadLines),Math.max(0,-v.hollow))
   pigment.value.set(factor(v.freckle*1.65),v.lipTone+.18*v.female,v.sunburn,Math.max(-.5,v.spots+stress*.5))
   detail.value.set(factor(v.shadow),v.pore+.31*stress,Math.max(0,-stress)*.24,1+v.moisture)
   tone.value.set(0,0,v.blush,age*factor(v.age))
   skinLight.value.set(rough+.24*v.rough,light*(1+v.spec*.96),soft*(1+v.soft),0)
   const n=strength*(parts.skin==='silk'?.59:.94)*(1+v.normal*.96)*Math.max(.31,1+stress*.43)
   skin.normalScale.set(n,-n)
   const cleanScan=parts.beard==='clean'&&!sources?.color
   fiber.value.set(1+v.browHair*.73,cleanScan?1:0,sources?.normal?0:.52,parts.hair==='none'?0:1)
   return maps.load(sources)
 }
}
