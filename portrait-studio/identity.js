import {faceMesh} from '/src/render/inspection-mesh.js'
import {MathUtils} from '/three/three.module.js'

// Use compatible MetaHuman vertices, not a substitute texture. Fade out
// at the neckline and hair roots to keep the existing garment and scalp.
export async function identityShape(face){
 const [man,woman,atlas]=await Promise.all([faceMesh('gu'),faceMesh('mom'),
   fetch('/art/inspect-atlas.json').then(r=>r.json())])
 const indices=new Uint16Array(Uint8Array.from(atob(atlas.source),c=>c.charCodeAt(0)).buffer)
 const pos=face.geometry.attributes.position
 if(indices.length!==pos.count||man.points.length!==woman.points.length)throw Error('基础面部拓扑不匹配')
 const shift=new Float32Array(pos.count*3)
 const cell=(x,y,z)=>Math.round(x/4)+100*Math.round(y/4)+10000*Math.round(z/4)
 const cells=new Map()
 for(let i=0;i<pos.count;i++){
   const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i)
   const k=indices[i]*3
   const w=MathUtils.smoothstep(y,-75,-29)*(1-MathUtils.smoothstep(y,110,178))
   for(let j=0;j<3;j++)shift[i*3+j]=w*(woman.points[k+j]-man.points[k+j])
   if(z<30)continue
   const key=cell(x,y,z)
   if(!cells.has(key))cells.set(key,[])
   cells.get(key).push(i)
 }
 // Each eyebrow or whisker has four segment endpoints sharing a root.
 const hairs=face.children.find(c=>c.isLineSegments).geometry.attributes.position
 const stubble=new Float32Array(hairs.count*3)
 for(let i=0;i<hairs.count;i+=4){
   const x=hairs.getX(i),y=hairs.getY(i),z=hairs.getZ(i),key=cell(x,y,z)
   let nearest=0,dist=Infinity
   for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++)for(let c=-1;c<=1;c++){
     const group=cells.get(key+a+b*100+c*10000)
     if(!group)continue
     for(const j of group){
       const d=(pos.getX(j)-x)**2+(pos.getY(j)-y)**2+(pos.getZ(j)-z)**2
       if(d<dist){dist=d;nearest=j}
     }
   }
   if(dist<64)for(let j=i;j<i+4;j++)stubble.set(shift.subarray(nearest*3,nearest*3+3),j*3)
 }
 return {shift,stubble}
}

export function appearance({parts,values}){
 const v=Object.fromEntries(Object.entries(values).map(([key,x])=>[key,x/100]))
 const age=(values.years-43)/(values.years<43?25:47),female=+(parts.gender==='female')
 v.years=age
 v.female=female
 const add=(key,delta)=>{v[key]=MathUtils.clamp(v[key]+delta,-1,1)}
 add('browDepth',-.47*female)
 add('brow',.35*female)
 add('jaw',-.42*female)
 add('chinWidth',-.29*female)
 add('eyeOpen',.28*female-age*.14)
 add('lip',.32*female-.19*age)
 add('browHair',-.5*female)
 add('neck',-.62*female)
 add('body',-.48*female)
 add('shoulders',-.52*female)
 add('waist',-.39*female)
 add('hip',.33*female)
 add('bust',.6*female)
 add('armWidth',-.4*female)
 add('hands',-.44*female)
 add('hollow',.45*age+.24*v.wear-.33*female)
 add('bags',.52*age+.43*v.wear-.28*female)
 add('grey',age*.74)
 add('beardGrey',age*.74)
 add('handAge',.67*age+.36*v.wear)
 return v
}
