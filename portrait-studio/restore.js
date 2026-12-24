import {sections,validate} from './schema.js'
import {beardKeys,followCut} from './beards.js'
import {restoreLayer} from './detail-data.js'
import {originals} from './clothes.js'
import {noAccessories} from './ornaments.js'

// Keep a single generation of appearance, without story, timestamps or ancestors.
export function snapshot(doc,id){
 const {story,...shape}=validate(doc,id)
 return shape
}

export function shave(doc){
 Object.assign(doc.parts,followCut,{beard:'clean'})
 restoreLayer(doc,undefined,true)
}

// Each operation is committed once by the editor. Left and right parts
// read their own initial values, even when controlled by one slider.
export function restoreFields(doc,base,{values=[],parts=[],slots=[],adjustment}){
 for(const key of values)doc.values[key]=base.values[key]
 for(const key of parts)doc.parts[key]=base.parts[key]
 for(const slot of slots){
   if(adjustment)doc.fitting[slot][adjustment]=base.fitting[slot][adjustment]
   else doc.fitting[slot]={...base.fitting[slot]}
 }
}

export function restoreSection(doc,base,index,beard){
 const names=sections[index]?.[2].map(([key])=>key)??[]
 if(index===sections.length)return restoreFields(doc,base,{parts:Object.keys(originals)})
 if(index===sections.length+1)return restoreFields(doc,base,{parts:Object.keys(noAccessories),slots:Object.keys(base.fitting)})
 if(index===3){
   if(beard)restoreLayer(doc,base,true)
   const parts=beard?['beard',...Object.keys(followCut)]:['hair']
   const values=names.filter(key=>beardKeys.includes(key)===beard&&key!=='browHair')
   return restoreFields(doc,base,{parts,values})
 }
 if(index===1)names.push('browHair')
 if(index===4){
   restoreLayer(doc,base,false)
   if(base.maps)doc.maps={...base.maps}
   else delete doc.maps
 }
 if(index===7)names.push('palmSeed')
 restoreFields(doc,base,{values:names,parts:({1:['iris'],4:['skin','pigment','texture']})[index]})
}
