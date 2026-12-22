import * as T from '/three/three.module.js'
import {mesh,topology,joint} from './sculpt.js'
import {crownToChin,faceRing} from './miniature-profile.js'
import {hairSculpt} from './miniature-hair.js'

// Registration landmarks measured in half-size portraits. The profile
// is anchored to the ear and bridge so the eye is only projected once.
const fit={
  zhou:{atlas:0,eye:139,chin:264,center:172,ear:444,bridge:570,hair:0x241e1d,scale:.97},
  gu:{atlas:0,eye:434,chin:579,center:174,ear:427,bridge:570,hair:0x33251e,scale:1.05},
  mom:{atlas:1,eye:146,chin:268,center:161,ear:456,bridge:573,hair:0x382823,scale:1.01},
  dad:{atlas:1,eye:451,chin:591,center:161,ear:435,bridge:570,hair:0xa99a8d,scale:1.05}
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
  const points=[],colors=[],faces=[],closed=[],steps=188,slices=174
  for(let j=0;j<=slices;j++){
    const t=j/slices
    const f=(t+.22*t*(1-t))*crownToChin
    const ring=faceRing(id,f)
    for(let k=0;k<steps;k++){
      const radial=(k/steps-.5)*Math.PI*2
      const angle=radial-.45*Math.sin(radial)
      const {x,y,z,width}=ring(angle)
      points.push(x*width,y,z+5)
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
  geo.morphTargetsRelative=true
  geo.morphAttributes.position=[new T.Float32BufferAttribute(closed,3)]
  const surface=new T.MeshPhongMaterial({vertexColors:true,specular:0x17110f,shininess:28})
  const face=mesh(root,geo,surface)
  face.receiveShadow=false
  return t=>{
    const phase=(t+.38*Math.sin(t*.51))%4.95
    face.morphTargetInfluences[0]=.96*falloff((phase-1.45)/.064)
  }
}
export function headSculpt(head,id,atlas){
  const config=fit[id]
  // Scale around the base of the skull. Keep the jaw in front of the
  // collar during turns and leave the shoulders and hand contacts alone.
  const root=joint(head,0,1,13)
  const size=id==='mom'?.875:.855
  root.scale.set(size,size*1.023,size)
  const pixel=swatch(atlas[config.atlas],config)
  const animate=cranium(root,id,pixel)
  hairSculpt(root,id,config.hair)
  return animate
}
