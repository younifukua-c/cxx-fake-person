import * as T from '/three/three.module.js'
import {mesh,topology,joint} from './sculpt.js'
import {hairSculpt} from './miniature-hair.js'

// Registration landmarks measured in half-size portraits. The profile
// is anchored to the ear and bridge so the eye is only projected once.
const fit={
  zhou:{atlas:0,eye:139,chin:264,center:172,ear:444,bridge:570,hair:0x201818,scale:.97},
  gu:{atlas:0,eye:434,chin:579,center:174,ear:427,bridge:570,hair:0x241c1a,scale:1.05},
  mom:{atlas:1,eye:146,chin:268,center:161,ear:456,bridge:573,hair:0x382823,scale:1.01},
  dad:{atlas:1,eye:451,chin:591,center:161,ear:435,bridge:570,hair:0x88766b,scale:1.05}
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


// Fraction below crown, width, front, back, nasal projection.
// The jaw narrows behind the chin and meets the neck under the ears.
const skull=[
  [0,1,0,-3,0],[.035,48,50,-64,0],[.09,71,71,-89,0],
  [.18,90,88,-107,0],[.31,95,88,-110,0],[.42,90,83,-104,0],
  [.49,83,84,-98,1],[.55,79,80,-92,6],[.59,79,81,-89,10],
  [.65,79,82,-82,19],[.69,76,81,-74,21],[.71,75,80,-67,20],
  [.73,74,80,-58,9],[.76,73,81,-50,3],[.79,71,83,-42,1],
  [.82,69,84,-33,0],[.87,65,82,-19,0],[.90,60,81,-8,0],
  [.94,48,82,9,0],[.975,34,81,25,0],[1,17,72,47,0],[1.014,1,60,59,0]
]
const {lerp,smoothstep}=T.MathUtils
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
    const v=y<.55?eye-130*(1-y/.55):eye+(chin-eye-5)*(y-.55)/.45
    const f=sample(center+x*scale,v)
    const u=ear+(bridge-ear)*(z+10)/94
    const side=sample(Math.max(345,u),v)
    const profile=smoothstep(angle,.92,1.30)
    const color=f.lerp(side,profile)
    // Over the occiput continue the texture of the crown down to the nape.
    const crown=sample(ear+z*.28+18*Math.sin(x*.07),eye-94+Math.abs(x)*.34+15*Math.sin(z*.042))
    const rear=smoothstep(angle,1.74,2.35)
    const nape=sample(ear+39,chin-9)
    crown.lerp(base,.70).lerp(nape,smoothstep(y+.018*Math.cos(x*.34),.72,.81))
    return color.lerp(crown,Math.max(rear,1-smoothstep(y,.08,.19)))
  }
}

function cranium(root,id,pixel){
  const points=[],colors=[],faces=[],closed=[],steps=164,slices=158
  const width={zhou:1,gu:1.045,mom:.95,dad:1.025}[id]
  const sly=id==='zhou'||id==='gu'
  for(let j=0;j<=slices;j++){
    const f=j/slices*1.014
    const i=Math.max(1,skull.findIndex(r=>r[0]>=f))
    const low=skull[i-1],high=skull[i]
    const interp=n=>lerp(low[n],high[n],(f-low[0])/(high[0]-low[0]))
    const rx=interp(1),front=interp(2),back=interp(3)
    for(let k=0;k<steps;k++){
      const angle=(k/steps-.5)*Math.PI*2
      const a=Math.cos(angle)
      const auricle=15*falloff((Math.abs(angle)-1.58)/.165)*falloff((f-.65)/.086)
      const x=(rx+auricle)*Math.sin(angle),u=Math.abs(x)
      const relief=(center,w,y,h)=>falloff((u-center)/w)*falloff((f-y)/h)
      const glabella=interp(4)*falloff(x/13)+6*relief(13,7,.71,.021)
      const cheek=6*relief(45,24,.634,.065)-3*relief(55,18,.759,.065)
      const eyes=4*relief(35,25,.49,.025)-6*relief(34,23,.551,.035)+3*relief(35,15,.552,.014)
      const lips=3.6*relief(0,25,.798,.013)+4*relief(0,22,.83,.013)-2*relief(0,19,.863,.016)
      const z=back+(front-back)*(.5+.5*a)+Math.max(0,a)*(glabella+cheek+eyes+lips)
      const lift=sly&&a>0?(x<0?3.4*relief(45,17,.486,.05):3.1*relief(29,12,.81,.043)):0
      const y=220-249*f+lift
      points.push(x*width,y,z+5)
      const c=pixel(x,f,z,Math.abs(angle))
      colors.push(c.r,c.g,c.b)
      const lid=a>.65?Math.max(0,1-((u-35)/17)**2)*falloff((f-.55)/.036):0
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
  return t=>{
    const phase=(t+.38*Math.sin(t*.51))%4.95
    face.morphTargetInfluences[0]=.96*falloff((phase-1.45)/.064)
  }
}
export function headSculpt(head,id,atlas){
  const config=fit[id]
  const root=joint(head,0,0,10)
  const pixel=swatch(atlas[config.atlas],config)
  const animate=cranium(root,id,pixel)
  hairSculpt(root,id,config.hair)
  return animate
}
