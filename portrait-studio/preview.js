import {portrait} from './model.js'
import {closet,originals} from './clothes.js'
import {inspectionPerson as original} from '/src/render/inspection-person.js?base'

// Only the studio preview replaces the stock raincoat print. Keep the game's
// original clickable element, pocket coordinates, state and evidence handlers.
let printObserver
function jacketPrint(sculpt,id){
 printObserver?.disconnect()
 const choices=document.querySelector('#choices')
 const [name]=closet.jacket[id]
 printObserver=new MutationObserver(()=>{
   const print=choices.querySelector('.inspect-print.kit')
   if(!print||!choices.querySelector('[data-do="dress"]'))return
   if(document.querySelector('#stage').dataset.sculpt!==sculpt)return
   const title=choices.querySelector('.head')?.firstChild
   if(title?.nodeType===Node.TEXT_NODE)title.nodeValue=name
   print.dataset.jacket=id
   // Crop the face and hands out of the actual studio render, keeping the
   // two hip pockets over the original left/right search areas.
   print.style.background='url("/studio/wear/'+id+'.webp") center 51% / 149% auto no-repeat,radial-gradient(#463c33,#211c1a)'
 })
 printObserver.observe(choices,{childList:true})
}

export async function inspectionPerson(id,amber){
 if(id!=='gu')return original(id,amber)
 const key=new URLSearchParams(location.search).get('portrait')
 if(!key)return original(id,amber)
 const response=await fetch('/characters/'+key)
 if(!response.ok)throw Error('找不到这份造型')
 const model=await portrait(amber)
 const data=await response.json()
 await model.apply(data)
 jacketPrint(model.origin,data.parts.jacket??originals.jacket)
 document.body.dataset.portrait=key
 return model
}
