import {inspectionPerson} from '/src/render/inspection-person.js?base'
import {bodyControls,sculptFace} from './sculpt.js'
import {complexion} from './surface.js'
import {attachHair} from './groom.js'
import {sections,validate} from './schema.js'

export async function portrait(amber=false){
 const person=await inspectionPerson('gu',amber)
 const face=person.root.getObjectByName('MH_GuWeidong')
 const head=face.parent,neck=head.parent,spine=neck.parent,pelvis=spine.parent
 const eyes=head.children.find(c=>c.geometry?.attributes.optical)
 const outfit=bodyControls(pelvis,spine,neck,head),hair=attachHair(head)
 const shade=await complexion(face,eyes)
 let previous={}
 async function apply(data){
   const {parts,values}=validate(data)
   const v=Object.fromEntries(Object.entries(values).map(([key,x])=>[key,x/100]))
   const changed=i=>sections[i][2].some(([k])=>v[k]!==previous[k])
   if(changed(0)||changed(1)||changed(2)||v.neck!==previous.neck)sculptFace(face,eyes,v)
   if(changed(5)||v.head!==previous.head)outfit(v)
   shade(parts,v)
   previous=v
   await hair(parts.hair,v)
 }
 return {...person,apply,face,head}
}
