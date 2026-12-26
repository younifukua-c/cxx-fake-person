import * as T from '/three/three.module.js'
import {meshBuffer} from './mesh-buffer.js'

// The three portraits share a LOD0 texture layout. UV islands split the
// original vertices at the nape and ears. Copy normals AND morph deltas
// from the welded surface, otherwise a highlight or blink reveals the split.
let atlas
async function loadAtlas(){
  const data=await fetch('/art/inspect-atlas.json')
  if(!data.ok)throw Error('Missing inspection UV chart')
  const decode=s=>meshBuffer(s,Uint16Array)
  const {source,tex,index}=await data.json()
  return {source:decode(source),tex:decode(tex),index:decode(index)}
}

export async function complexion(loader,id){
  atlas??=loadAtlas().catch(e=>{atlas=null;throw e})
  const [layout,color,normal,cavity]=await Promise.all([atlas,...['color','normal','cavity'].map(k=>
    loader.loadAsync('/art/inspect-'+id+'-'+k+'.webp'))])
  if(Math.min(color.image.width,normal.image.width)<2048)throw Error('Incomplete face textures')
  for(const t of [color,normal,cavity])t.anisotropy=8
  color.colorSpace=T.SRGBColorSpace
  return {layout,color,normal,cavity}
}

export function unwrap(geo,{source,index,tex}){
  const remap=attr=>{
    const n=attr.itemSize,values=new Float32Array(source.length*n)
    for(let i=0;i<source.length;i++){
      for(let j=0;j<n;j++)values[i*n+j]=attr.array[source[i]*n+j]
    }
    return new T.BufferAttribute(values,n)
  }
  for(const [name,attr] of Object.entries(geo.attributes))geo.setAttribute(name,remap(attr))
  geo.morphAttributes.position=geo.morphAttributes.position.map(remap)
  geo.setAttribute('uv',new T.BufferAttribute(tex,2,true))
  geo.setIndex(new T.BufferAttribute(index,1))
}

export function visitorSkin({color,normal,cavity}){
  const mat=new T.MeshStandardMaterial({map:color,normalMap:normal,roughness:.55})
  mat.normalScale.set(.91,-.91)
  mat.onBeforeCompile=shader=>{
    shader.uniforms.creases={value:cavity}
    shader.uniforms.hairLine={value:new T.Color(0x171413)}
    shader.vertexShader='attribute vec4 sides; varying float shadow; varying vec3 vHead;\n'+shader.vertexShader
      .replace('#include <uv_vertex>','#include <uv_vertex>\nshadow=sides.w; vHead=position;')
    shader.fragmentShader='uniform sampler2D creases; uniform vec3 hairLine; uniform mat3 normalMatrix; varying float shadow; varying vec3 vHead;\n'+shader.fragmentShader
    .replace('#include <normal_fragment_maps>',`
      #include <normal_fragment_maps>
        // Sparse beads on the temples and cheekbones. Use mesh coordinates
        // so the reflection moves with the light while the water stays put.
        vec2 grid=vec2(vHead.x+.23*vHead.z,vHead.y)/vec2(5.6,6.9);
        vec2 cell=floor(grid);
        vec3 hash=fract(sin(vec3(dot(cell,vec2(41.3,19.7)),dot(cell,vec2(-7.5,83.2)),dot(cell,vec2(13.8,65.2))))*2143.3);
        vec2 drop=(fract(grid)-.25-.50*hash.xy)*vec2(7.2,6.1);
        float bead=(1.-smoothstep(.32,1.,dot(drop,drop)))*step(.73,hash.z)
          *smoothstep(33.,65.,vHead.z)*smoothstep(22.,38.,vHead.y)
          *(1.-smoothstep(136.,153.,vHead.y))*smoothstep(8.,18.,abs(vHead.y-82.));
        normal=normalize(normal+normalMatrix*vec3(drop*bead*.74,0.));
        roughnessFactor=mix(roughnessFactor,.14,bead);
    `)
    .replace('#include <roughnessmap_fragment>',`
      #include <roughnessmap_fragment>
      float lidWet=exp(-.072*pow(abs(vHead.y-79.),2.))*smoothstep(60.,74.,vHead.z);
      float lipWet=exp(-.024*pow(abs(vHead.y-7.),2.))*smoothstep(81.,92.,vHead.z);
      roughnessFactor=clamp(roughnessFactor-.16*lidWet-.10*lipWet,.29,.8);
    `)
    .replace('#include <color_fragment>',`
      #include <color_fragment>
      float cavity=texture2D(creases,vMapUv).r;
      float u=abs(vHead.x), h=vHead.y;
      float mask=smoothstep(40.,74.,vHead.z);
      float brow=exp(-.036*pow(abs(h-99.+.009*pow(abs(u-39.),2.)-sign(vHead.x)),2.))*smoothstep(8.,18.,u)*(1.-smoothstep(47.,60.,u));
      float lip=1.-smoothstep(.25,1.,length(vec2(u/30.,(h-6.)/8.)));
      float moustache=exp(-.025*pow(abs(h-17.8+.009*u*u),2.))*smoothstep(1.,6.,u)*(1.-smoothstep(25.,36.,u));
      float beard=(1.-smoothstep(-33.+u*.13,-16.+u*.49,h))*(1.-smoothstep(43.,70.,u))*smoothstep(-53.,-35.,h);
      float tuft=exp(-.017*u*u-.066*pow(abs(h+9.),2.));
      float bristle=fract(sin(dot(floor(vHead*2.1),vec3(5.42,23.13,71.47)))*3571.);
      float shade=mask*max(.76*brow,(1.-lip)*max(.67*moustache,max(.53*beard,.61*tuft)));
      float orbitH=h-.021*pow(abs(u-34.),2.)-.07*(u-34.);
      float fatigue=exp(-.005*pow(abs(orbitH-67.),2.)-.0023*pow(abs(u-34.),2.));
      float furrow=exp(-.6*pow(abs(orbitH-68.),2.))+.58*exp(-.4*pow(abs(orbitH-57.),2.));
      float mottling=sin(h*.23+1.2*cos(u*.28))*cos(u*.38+.8*sin(h*.15));
      diffuseColor.rgb*=vec3(.93,.99,.93)*mix(.47,1.06,cavity)*shadow*(1.+.074*mottling);
      diffuseColor.rgb*=1.-mask*vec3(.31,.42,.41)*fatigue*(1.+.39*furrow);
      // Fine creases fan out from the corners without darkening the lid.
      float fan=h-80.+.35*sin(u*.83)+.21*sin(h*1.37);
      float crow=exp(-1.4*pow(abs(fan+.42*(u-45.)),2.))
                +.86*exp(-1.1*pow(abs(fan+.11*(u-45.)+1.),2.))
                +.63*exp(-1.5*pow(abs(fan+.65*(u-44.)+2.),2.));
      diffuseColor.rgb*=1.-.25*exp(-pow(abs(u-56.)/7.4,2.))*crow*smoothstep(24.,49.,vHead.z);
      float bridge=exp(-.048*pow(abs(u-5.+.16*(h-109.)),2.)-.008*pow(abs(h-107.),2.));
      diffuseColor.rgb*=1.-.21*mask*bridge;
      float cheek=mask*exp(-pow(abs(u-42.)/23.,2.)-pow(abs(h-41.)/25.,2.));
      vec2 spots=vec2(vHead.x+.39*vHead.z,h)/4.8;
      vec2 spotCell=floor(spots);
      vec3 spotHash=fract(sin(vec3(dot(spotCell,vec2(51.31,21.5)),dot(spotCell,vec2(73.24,89.1)),dot(spotCell,vec2(87.16,71.44))))*1569.1);
      float freckle=smoothstep(.57,1.,spotHash.z)*(1.-smoothstep(.01,.09+.12*spotHash.x,length(fract(spots)-.22-.56*spotHash.xy)));
      diffuseColor.rgb*=1.-cheek*vec3(.38,.54,.56)*freckle;
      diffuseColor.rgb*=1.-.27*mask*exp(-pow(abs(u-49.)/14.,2.)-pow(abs(h-21.)/20.,2.));
      diffuseColor.rgb*=1.-.22*mask*exp(-pow(abs(u-36.+h*.41)/2.8,2.)-pow(abs(h-17.)/18.,2.));
      diffuseColor.rgb*=1.-.22*mask*lip;
      diffuseColor.rgb*=1.-shade*(.78+.27*bristle);
      diffuseColor.rgb*=.32+.68*smoothstep(-123.,-49.,h);
      float angle=abs(atan(vHead.x,vHead.z+16.));
      float temple=exp(-pow(abs(angle-1.31)*5.1,2.));
      float scruff=smoothstep(1.01,1.25,angle)*(1.-smoothstep(1.43,1.66,angle))*smoothstep(18.,69.,h);
      diffuseColor.rgb*=1.-scruff*(.54+.42*bristle);
      float templeEdge=22.*exp(-pow(abs(angle-.85)*4.4,2.));
      float hairHeight=150.-105.*smoothstep(.22,2.67,angle)-29.*smoothstep(1.96,3.,angle)-37.*temple-templeEdge;
      float hair=smoothstep(hairHeight-12.,hairHeight+14.,h);
      diffuseColor.rgb=mix(diffuseColor.rgb,hairLine*(.84+.16*cavity),hair);
    `)
  }
  return mat
}
