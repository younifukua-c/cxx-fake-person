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

// Mesh sources and body textures are immutable across all three inspections.
// The hand geometry, pose and material uniforms remain per wearer.
let handSource
export async function portrait(amber=false,studio=false,resident=false){
 const person=await inspectionPerson('gu',amber)
 const face=person.root.getObjectByName('MH_GuWeidong')
 const head=face.parent,neck=head.parent,spine=neck.parent,pelvis=spine.parent
 const eyes=head.children.find(c=>c.geometry?.attributes.optical)
 const hair=attachHair(head)
 handSource??=handAssets().catch(error=>{handSource=null;throw error})
 const [shade,shape,assets]=await Promise.all([complexion(face,eyes),identityShape(face),handSource])
 const outfit=bodyControls(pelvis,spine,neck,head,assets,studio,person.coat)
 const lashes=attachLashes(face)
 const dress=dressPreview(spine,pelvis,neck)
 const coat=spine.children.find(c=>c.userData.part==='coat')
 coat.userData.deferFitting=true
 coat.userData.fittingRoom=studio
 let indoor=false,knit=false
 const jewelry=attachAccessories(face)
 const beard=createBeard(face)
 const paint=facePaint(face)
 let previous={}
 async function apply(data){
   const checked=validate(data),{parts}=checked
   const v=appearance(checked)
   dress(parts)
   person.hairFit.cut=parts.jacket
   knit=parts.jacket==='nordic'||parts.jacket==='sailor'
   indoor=knit||parts.jacket==='hearth'||parts.jacket==='plum'
   const changed=i=>sections[i][2].some(([k])=>v[k]!==previous[k])
   const global=['years','female','wear'].some(k=>v[k]!==previous[k])
   const reshaped=global||changed(0)||changed(1)||changed(2)||changed(6)||
     ['neck','larynx','larynxY','larynxWidth','fold','foldLength'].some(k=>v[k]!==previous[k])
   if(reshaped)sculptFace(face,eyes,v,shape)
   if(global||changed(1))lashes.apply(v)
   beard(parts,v,reshaped,paint(checked.details))
   if(global||changed(5)||changed(7)||v.palmSeed!==previous.palmSeed||v.head!==previous.head||changed(4)||
      previous.pigment!==parts.pigment||previous.texture!==parts.texture)outfit.apply(v,parts)
   const materials=shade(parts,v,checked.maps)
   jewelry.apply(parts,checked.fitting)
   previous={...v,pigment:parts.pigment,texture:parts.texture}
   await Promise.all([materials,hair(parts.hair,v)])
 }
 function pose(...args){
   person.pose(...args)
   // Only the visitor carries a searchable bag, even in a custom preview.
   coat.userData.noBag=resident||studio&&indoor
   outfit.pose();person.settle()
   face.userData.collar.value=knit&&!face.userData.turtleneck.value?1-person.hairFit.release:0
   lashes.pose();jewelry.pose(args[1])
 }
 function glanceDown(down,side){
   person.glanceDown(down,side)
   lashes.pose()
 }
 return {...person,apply,face,head,pose,glanceDown,hand:outfit.hand,bodyMaps:assets,origins:shape.origins}
}
