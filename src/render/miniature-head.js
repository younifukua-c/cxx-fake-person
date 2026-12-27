import * as T from '/three/three.module.js'
import {mesh,topology,joint,seam} from './sculpt.js'
import {crownToChin,faceRing} from './miniature-profile.js'
import {hairSculpt} from './miniature-hair.js'

// Registration landmarks measured in half-size portraits. The profile
// is anchored to the ear and bridge so the eye is only projected once.
const fit={
  zhou:{atlas:0,eye:139,chin:264,center:172,ear:444,bridge:570,hair:0x241e1d,scale:.97},
  gu:{atlas:0,eye:434,chin:579,center:174,ear:427,bridge:570,hair:0x33251e,scale:1.05},
  mom:{atlas:1,eye:146,chin:268,center:161,ear:456,bridge:573,hair:0x382823,scale:1.01},
  dad:{atlas:1,eye:451,chin:591,center:161,ear:435,bridge:570,hair:0x352c27,scale:1.05}
}
export function faceData(){
  return Promise.all(['visitor','family'].map(async name=>{
    const img=new Image()
    img.src='/art/'+name+'-sculpts.webp'
    await img.decode()
    const canvas=document.createElement('canvas')
    canvas.width=canvas.height=1254
    const ctx=canvas.getContext('2d')
    ctx.drawImage(img,0,0,1254,1254)
    return ctx.getImageData(0,0,1254,1254).data
  }))
}


const {smoothstep}=T.MathUtils
const falloff=v=>Math.exp(-v*v)
function swatch(data,config){
  const {eye,chin,center,ear,bridge,hair,scale}=config
  const base=new T.Color(hair)
  function sample(col,row){
    const i=4*(1254*Math.round(row*2)+Math.round(col*2))
    const r=data[i],g=data[i+1],b=data[i+2]
    if(Math.min(r,b)-g>13)return base.clone()
    return new T.Color().setRGB(r/255,g/255,b/255,T.SRGBColorSpace)
  }
  return (x,y,z,angle)=>{
    // Keep the eye opening legible at the lodge scale. The brow is
    // registered independently from the nasal root and the eyelashes.
    const orbit=falloff((Math.abs(x)-34)/23)*(1-smoothstep(angle,.78,1.05))
    const aperture=(y-.55)*falloff((y-.55)/.05)
    const brow=(1.5+(34-Math.abs(x))*.11)*falloff((y-.478)/.045)
    const v=(y<.55?eye-130*(1-y/.55):eye+(chin-eye-5)*(y-.55)/.45)+orbit*(brow-aperture*40)
    const f=sample(center+x*scale,v)
    const u=ear+(bridge-ear)*(z+6)/90
    const side=sample(Math.max(345,u),v)
    // Exclude the orange rim light on the edge of the side reference.
    // It would otherwise repeat as a bright spot on either temple.
    const scalp=smoothstep(angle,1.24,1.76)*(1-smoothstep(y,.36,.49))
    side.lerp(base,scalp*smoothstep(side.r-base.r,.045,.17))
    const profile=smoothstep(angle,.92,1.30)
    const color=f.lerp(side,profile)
    // Over the occiput continue the texture of the crown down to the nape.
    const wave=6*Math.sin(.063*x+.027*z)
    const crown=sample(ear+z*.30+wave,eye-104+97*y+6*Math.sin(.10*x+5*y))
    const rear=smoothstep(angle,1.80,2.30)
    const nape=sample(ear+39,chin-9)
    crown.lerp(base,.64).lerp(nape,smoothstep(y+.028*Math.cos(x*.34),.698,.812))
    const underJaw=smoothstep(y,.85,1)*smoothstep(angle,.73,1.68)
    return color.lerp(crown,Math.max(rear,1-smoothstep(y,.08,.19))).multiplyScalar(1-.29*underJaw)
  }
}

function cranium(root,id,pixel){
  const points=[],colors=[],faces=[],closed=[],landmarks=[],steps=188,slices=174
  for(let j=0;j<=slices;j++){
    const t=j/slices
    const f=(t+.22*t*(1-t))*crownToChin
    const ring=faceRing(id,f)
    for(let k=0;k<steps;k++){
      const radial=(k/steps-.5)*Math.PI*2
      const angle=radial-.45*Math.sin(radial)
      const {x,y,z,width}=ring(angle)
      points.push(x*width,y,z+5)
      landmarks.push(x,f,Math.abs(angle))
      const c=pixel(x,f,z,Math.abs(angle))
      colors.push(c.r,c.g,c.b)
      const lid=Math.abs(angle)<.87?Math.max(0,1-((Math.abs(x)-35)/17)**2)*falloff((f-.55)/.036):0
      closed.push(0,Math.max(-7,Math.min(5,(f-.557)*280))*lid,0)
      const m=j*steps+k,n=j*steps+(k+1)%steps
      if(j)faces.push(m,n,m-steps,n,n-steps,m-steps)
    }
  }
  const geo=topology(points,faces)
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  geo.setAttribute('landmark',new T.Float32BufferAttribute(landmarks,3))
  geo.morphTargetsRelative=true
  geo.morphAttributes.position=[new T.Float32BufferAttribute(closed,3)]
  const surface=new T.MeshPhongMaterial({vertexColors:true,specular:0x100e0c,shininess:24})
  // Pigment and the eyelid highlight stay registered to the same ring
  // during blinking and turns, including at portrait magnification.
  const blink={value:0}
  surface.onBeforeCompile=shader=>{
    shader.uniforms.blink=blink
    shader.vertexShader='attribute vec3 landmark;varying vec3 feature;\n'+shader.vertexShader
      .replace('#include <begin_vertex>','#include <begin_vertex>\nfeature=landmark;')
    shader.fragmentShader='varying vec3 feature;uniform float blink;\n'+shader.fragmentShader
      .replace('#include <color_fragment>',`
        #include <color_fragment>
        float u=abs(feature.x), h=feature.y;
        float frontal=1.-smoothstep(.81,1.38,feature.z);
        float skin=smoothstep(.32,.55,h)*(1.-smoothstep(1.42,1.98,feature.z));
        vec3 pigment=diffuseColor.rgb;
        float lum=dot(pigment,vec3(.24,.68,.08));
        diffuseColor.rgb=mix(pigment,mix(pigment,vec3(lum),.105)*vec3(.94,1.,1.065),skin);
        vec2 eye=vec2(u-34.,(h-.552)*250.);
        float orbit=frontal*exp(-dot(eye*vec2(.039,.067),eye*vec2(.039,.067)));
        diffuseColor.rgb*=1.-.15*orbit;
        vec2 spot=eye+vec2(sign(feature.x)*2.5,1.4);
        float radius=1.25+min(2.,fwidth(spot.x)*.45);
        float gleam=exp(-dot(spot,spot)/(radius*radius));
        diffuseColor.rgb+=vec3(.23,.195,.159)*gleam*orbit*(1.-blink);
      `)
  }
  const face=mesh(root,geo,surface)
  face.receiveShadow=false
  return t=>{
    const phase=(t+.38*Math.sin(t*.51))%4.95
    blink.value=face.morphTargetInfluences[0]=.96*falloff((phase-1.45)/.064)
  }
}

export function readingGlasses(head,color=0x241f19,gauge=1){
  const metal=new T.MeshStandardMaterial({color,metalness:.27,roughness:.34})
  for(const s of [-1,1]){
    const rim=[]
    for(let j=0;j<=36;j++){
      const t=Math.PI*2*j/36
      const x=37+27*Math.sign(Math.cos(t))*Math.abs(Math.cos(t))**.78
      const y=80+21*Math.sign(Math.sin(t))*Math.abs(Math.sin(t))**.79
      rim.push([s*x,y,105-.006*x*x])
    }
    seam(head,metal,1.64*gauge,rim)
    seam(head,metal,1.52*gauge,[[s*63,86,81],[s*73,89,71],[s*81,90,30],[s*86,84,0],[s*87,76,-12]])
  }
  seam(head,metal,1.84*gauge,[[-11,87,104],[0,90,105],[11,87,104]])
}

// Place short whiskers directly on the fitted cheek, upper lip and chin.
// No flat beard card or silhouette change as the camera turns.
function whiskers(head,id){
  const grey=id==='dad',pos=[],color=[]
  const root=new T.Color(grey?0x504339:0x221915)
  const tip=new T.Color(grey?0xb0a293:0x584334)
  for(let i=0;i<5200;i++){
    const lip=i<1100
    const a=((i*.618033989)%1-.5)*(lip?1.01:2.67)
    const amp=Math.abs(a)
    const pick=(i*.3234171)%1
    const grain=.5+.5*Math.sin(i*2.871+i*i*.7359)
    const f=lip?.751+amp*.059+.025*pick+.012*grain:.876+.113*pick-.122*amp*amp+.018*grain
    if(!lip&&f<.945-.104*amp*amp&&grain<.83)continue
    if(lip&&(amp<.054||amp>.365+.082*grain))continue
    if(grain<(lip?.27+.36*amp:grey?.42:.71))continue
    const {x,y,z,width}=faceRing(id,f)(a)
    const light=tip.clone().lerp(root,.15+.79*(i*.7567%1))
    const length=(grey?6:4)*(.44+.75*grain)
    pos.push(x*width+.8*Math.sin(a),y,z+5.7,x*width+(lip?5:1.9)*Math.sin(a*2)+pick,y-length,z+6.3+pick)
    color.push(...root.toArray(),...light.toArray())
  }
  const strands=new T.BufferGeometry()
  strands.userData.hairStride=2
  strands.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  strands.setAttribute('color',new T.Float32BufferAttribute(color,3))
  head.add(new T.LineSegments(strands,new T.LineBasicMaterial({vertexColors:true,opacity:grey?.31:.38,transparent:true,depthWrite:false})))
}
export function headSculpt(head,id,atlas){
  const config=fit[id]
  // Scale around the base of the skull. Keep the jaw in front of the
  // collar during turns and leave the shoulders and hand contacts alone.
  const root=joint(head,0,1,13)
  const size=id==='mom'?.814:.795
  root.scale.set(size,size*1.023,size)
  const pixel=swatch(atlas[config.atlas],config)
  const animate=cranium(root,id,pixel)
  hairSculpt(root,id,config.hair)
  if(id==='dad')readingGlasses(root)
  if(id==='dad'||id==='gu')whiskers(root,id)
  return animate
}
