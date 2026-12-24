import {faceMesh} from '/src/render/inspection-mesh.js'
import {MathUtils} from '/three/three.module.js'
import {regions} from './anatomy.js'
import {profileFields} from './face-fields.js'
import {palmSeed} from './palm-pattern.js'

let studyData
async function loadContours(){
 const response=await fetch('/art/study-contours.json')
 if(!response.ok)throw Error('分区轮廓未加载')
 const {rounded,angular,count}=await response.json()
 return [rounded,angular].map(text=>{
   const channels=new Int16Array(Uint8Array.from(atob(text),c=>c.charCodeAt(0)).buffer)
   if(count!==24049||channels.length!==count*3)throw Error('分区轮廓版本不匹配')
   return channels
 })
}

function regionWeights(x,y,z){
 const u=Math.abs(x),smooth=MathUtils.smoothstep
 const softBox=(a,b)=>Math.exp(-(a**4+b**4))
 const front=smooth(z,8,61)
 const ear=(1-smooth(z,-17,16))*smooth(u,66,85)*softBox((y-57)/48,(z+31)/44)
 const orbit=front*softBox((u-33)/31,(y-87)/27)
 const nose=front*softBox(x/23,(y-48)/25)
 const lips=front*softBox(x/36,(y-7)/18)
 const jaw=(1-smooth(y,-4,32))*smooth(z,-66,0)
 const cheek=smooth(z,-8,35)*softBox((u-45)/33,(y-42)/39)
 // Peel off each region from the remainder. Weights sum to one even
 // across the crowded boundaries at the bridge and corners of the mouth.
 let rest=1
 function take(weight){const amount=rest*weight;rest-=amount;return amount}
 const e=take(ear),o=take(orbit),n=take(nose),m=take(lips),j=take(jaw),c=take(cheek)
 return [rest,o,c,n,m,j,e]
}

// Use compatible MetaHuman vertices, not a substitute texture. Fade out
// at the neckline and hair roots to keep the existing garment and scalp.
export async function identityShape(face){
 const [man,woman,father,atlas]=await Promise.all([faceMesh('gu'),faceMesh('mom'),faceMesh('dad'),
   fetch('/art/inspect-atlas.json').then(r=>r.json())])
 const indices=new Uint16Array(Uint8Array.from(atob(atlas.source),c=>c.charCodeAt(0)).buffer)
 const pos=face.geometry.attributes.position
 if(indices.length!==pos.count||[woman,father].some(m=>m.points.length!==man.points.length))throw Error('基础面部拓扑不匹配')
 const weights=new Float32Array(pos.count*regions.length)
 const shift=new Float32Array(pos.count*3),mom=new Float32Array(shift.length),dad=new Float32Array(shift.length)
 // The game rig has a sculpted expression baked into its rest pose. Recover
 // the neutral surface by matching the original vertex, including UV splits.
 // Preserve the closed-lid target, hairline and the neck inside the coat.
 const neutral=new Float32Array(shift.length)
 const blendMask=new Float32Array(pos.count)
 const lids=face.geometry.morphAttributes.position[0]
 for(let i=0;i<pos.count;i++){
   const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i)
   const k=indices[i]*3
   // The inspection mesh clips the back at z=-79 for the collar. Recover
   // each original point above the nape, including duplicated UV vertices.
   // Blend only on the neck, never across the occipital silhouette.
   const back=man.points[k+2]
   if(back< -33){
     const coverage=MathUtils.smoothstep(y,-67,26)*(1-MathUtils.smoothstep(back,-70,-33))
     const depth=back+(back+10)*.036*MathUtils.smoothstep(man.points[k+1],122,181)
     pos.setZ(i,MathUtils.lerp(z,depth,coverage))
     face.geometry.attributes.rest?.setZ(i,pos.getZ(i))
   }
   const w=MathUtils.smoothstep(y,-75,-29)*(1-MathUtils.smoothstep(y,110,178))
   blendMask[i]=MathUtils.smoothstep(y,-83,-43)*(1-MathUtils.smoothstep(y,106,163))*
     MathUtils.smoothstep(z,-95,-48)
   const faceMask=w*MathUtils.smoothstep(z,1,47)
   const rest=.33+.024*Math.sign(x)
   const lidY=lids.getY(i)*rest/((1-rest)*1.12)
   neutral[i*3]=(man.points[k]-x)*faceMask
   neutral[i*3+1]=(man.points[k+1]+lidY-y)*faceMask
   neutral[i*3+2]=(man.points[k+2]+lids.getZ(i)*(.35/1.8)-z)*faceMask
   weights.set(regionWeights(x,y,z),i*regions.length)
   for(let j=0;j<3;j++){
     mom[i*3+j]=w*(woman.points[k+j]-man.points[k+j])
     dad[i*3+j]=w*(father.points[k+j]-man.points[k+j])
   }
 }
 let last=[],profiles
 function prepare(v){
   if(profiles||!profileFields.some(([key])=>v[key]))return
   studyData??=loadContours().catch(error=>{studyData=undefined;throw error})
   return studyData.then(data=>{profiles=data})
 }
 function blend(v){
   const relaxed=Math.max(MathUtils.smoothstep(-v.years,0,.76),.82*MathUtils.smoothstep(v.adiposity,.04,.95))
   const values=[...regions.map(([key])=>v[key]),...profileFields.map(([key])=>v[key]),relaxed]
   if(values.every((n,i)=>n===last[i]))return relaxed
   last=values
   const left=values.map(n=>Math.max(0,-n)),right=values.map(n=>Math.max(0,n))
   for(let i=0,k=0;i<shift.length;i+=3){
     let a=0,b=0,round=0,angle=0
     for(let j=0;j<regions.length;j++,k++){
       a+=weights[k]*left[j];b+=weights[k]*right[j]
       round+=weights[k]*left[j+regions.length];angle+=weights[k]*right[j+regions.length]
     }
     const index=indices[i/3]*3,mask=blendMask[i/3]
     for(let j=i;j<i+3;j++){
       let delta=neutral[j]*relaxed+mom[j]*a+dad[j]*b
       if(round||angle){
         const src=index+j-i
         delta+=neutral[j]*(1-relaxed)*(round+angle)+
           .01*mask*(profiles[0][src]*round+profiles[1][src]*angle)
       }
       shift[j]=delta
     }
   }
   return relaxed
 }
 const eyeSpacing=[woman,father].map(other=>other.centers[0][0]-man.centers[0][0])
 return {shift,blend,prepare,eyeSpacing,source:{points:man.points,index:man.index.shell,indices},
   origins:{gu:man.origin,dad:father.origin,mom:woman.origin}}
}

export function appearance({parts,values,name}){
 const v=Object.fromEntries(Object.entries(values).map(([key,x])=>[key,x/100]))
 v.palmSeed=values.palmSeed??palmSeed(name)
 const age=(values.years-43)/(values.years<43?25:47),female=+(parts.gender==='female')
 v.years=age
 v.female=female
 const add=(key,delta)=>{v[key]=MathUtils.clamp(v[key]+delta,-1,1)}
 add('browDepth',-.47*female)
 add('brow',.35*female)
 add('jaw',-.42*female)
 add('chinWidth',-.29*female)
 // Fade the automatic bias towards the two manual endpoints. A flat clamp
 // here used to absorb the last 42 slider units on a young female face.
 v.eyeOpen+=(.28*female-age*.14)*(1-v.eyeOpen*v.eyeOpen)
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
 // Distribute soft tissue independently from bone size. Keep local edits
 // useful at both ends of the build slider and leave limb length alone.
 const mass=v.adiposity??0,bulk=mass>0?mass:mass*.54
 for(const [key,weight] of Object.entries({
   body:.95,chest:1.08,waist:1.35,hip:1.04,seat:1.05,back:.87,belly:1.12,
   shoulders:.42,stance:.73,armWidth:.98,forearm:.44,thigh:.93,calf:.46,legWidth:.65,
   neck:1.05,fingerWidth:.34,cheekFat:.96,subchin:1.03,hollow:-.51,malarPad:.36,
   jowl:.52,chinPad:.22,flanks:.74,gut:.96
 })){
   const value=v[key]+weight*bulk
   v[key]=value>1?1+.55*Math.tanh((value-1)/.55):value< -1?-1+.24*Math.tanh((value+1)/.24):value
 }
 return v
}
