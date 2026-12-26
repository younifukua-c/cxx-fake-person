import {inspectionPerson} from '/src/render/inspection-person.js?base'
import {bodyControls,sculptFace} from './sculpt.js'
import {complexion} from './surface.js'
import {attachHair} from './groom.js'
import {sections,validate} from './schema.js'
import {appearance,identityShape} from './identity.js'
import {handAssets} from './hands.js'
import {dressPreview} from './wardrobe.js'
import {attachAccessories} from './accessories.js'
import {createBeard} from './whiskers.js'
import {facePaint} from './face-paint.js'
import {attachLashes} from './lashes.js'
import {attachBrows} from './brows.js'
import {browGrowthKeys} from './follicles.js'

// Mesh sources and body textures are immutable across all three inspections.
// The hand geometry, pose and material uniforms remain per wearer.
let handSource
export async function portrait(amber=false,studio=false,resident=false){
 const person=await inspectionPerson('gu',amber)
 const face=person.root.getObjectByName('MH_GuWeidong')
 const head=face.parent,{head:neck,spine,pelvis}=person.rig
 const eyes=head.children.find(c=>c.geometry?.attributes.optical)
 const hair=attachHair(head,face)
 handSource??=handAssets().catch(error=>{handSource=null;throw error})
 const [shade,shape,assets]=await Promise.all([complexion(face,eyes),identityShape(face),handSource])
 const outfit=bodyControls(person.rig,head,assets,studio,person.coat)
 const lashes=attachLashes(face)
 const brows=attachBrows(face)
 const dress=dressPreview(spine,pelvis,neck,person.coat)
 const coat=spine.children.find(c=>c.userData.part==='coat')
 coat.userData.deferFitting=true
 coat.userData.fittingRoom=studio
 let knit=false,backTuck=0
 const jewelry=attachAccessories(face)
 const beard=createBeard(face)
 const paint=facePaint(face)
 let previous={}
 let revision=0
 async function apply(data){
   const turn=++revision
   const checked=validate(data),{parts}=checked
   const v=appearance(checked)
   const ready=shape.prepare(v)
   if(ready)await ready
   if(turn!==revision)return
   dress(parts)
   person.hairFit.cut=parts.jacket
   knit=parts.jacket==='nordic'||parts.jacket==='sailor'
   // The scan includes the ends of the shoulder blades. Seat them
   // inside low stand collars too, especially for wide necks.
   backTuck=['alpine','rescue','storm','polar','ranger','timber','denim','marsh'].includes(parts.jacket)?0:.68
   const changed=i=>sections[i][2].some(([k])=>v[k]!==previous[k])
   const global=['years','female','wear'].some(k=>v[k]!==previous[k])
   const eyeShape=sections[1][2].some(([k])=>!browGrowthKeys.has(k)&&v[k]!==previous[k])
   const reshaped=global||changed(0)||eyeShape||changed(2)||changed(6)||
     ['neck','larynx','larynxY','larynxWidth','fold','foldLength'].some(k=>v[k]!==previous[k])
   if(reshaped)sculptFace(face,eyes,v,shape)
   if(reshaped||changed(1)||v.grey!==previous.grey||v.browHair!==previous.browHair)brows(v)
   if(global||eyeShape)lashes.apply(v)
   beard(parts,v,reshaped,paint(checked.details))
   if(global||changed(5)||changed(7)||v.palmSeed!==previous.palmSeed||v.head!==previous.head||changed(4)||
      previous.pigment!==parts.pigment||previous.texture!==parts.texture||previous.skin!==parts.skin||previous.jacket!==parts.jacket)outfit.apply(v,parts)
   const materials=shade(parts,v,checked.maps)
   jewelry.apply(parts,checked.fitting)
   previous={...v,pigment:parts.pigment,texture:parts.texture,skin:parts.skin,jacket:parts.jacket}
   await Promise.all([materials,hair(parts.hair,v)])
 }
 function pose(p,time,talking,removed,progress=0,attention){
   person.pose(p,time,talking,removed,progress,attention)
   // Only the visitor carries a searchable bag, even in a custom preview.
   coat.userData.noBag=resident||studio&&previous.jacket!=='ranger'
   outfit.pose(removed?1-progress:progress)
   person.settle()
   const cover=face.userData.turtleneck.value?0:1-person.hairFit.release
   face.userData.collar.value.set(knit?cover:0,knit?0:backTuck*cover)
   lashes.pose();jewelry.pose(time)
 }
 function glanceDown(down,side){
   person.glanceDown(down,side)
   lashes.pose()
 }
 return {...person,apply,face,head,pose,glanceDown,fitMotion:outfit.pose,hand:outfit.hand,bodyMaps:assets,origins:shape.origins,
   fitSource:studio?shape.source:undefined}
}
