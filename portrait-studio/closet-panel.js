import {closet,clothingSlots,ensemble} from './clothes.js'
import {icon} from './icons.js'

const groups={set:'整套',jacket:'外衣',lining:'内搭',trousers:'裤装',boots:'鞋靴'}
const el=id=>document.getElementById(id)
export function closetPanel(choose,focus){
 let selected='set',parts
 function enter(key=selected){
   selected=key
   focus('wear:'+selected)
 }
 function render(data){
   parts=data.parts
   const shelf=el('assets')
   const row=document.createElement('div')
   row.className='filters detail categories'
   for(const [id,name] of Object.entries(groups)){
     const b=document.createElement('button')
     b.textContent=name;b.dataset.slot=id
     b.classList.toggle('on',selected===id)
     b.onclick=()=>{enter(id);shelf.replaceChildren();render(data);el('scroll').scrollTop=0}
     row.append(b)
   }
   const catalog=selected==='set'?closet.jacket:closet[selected]
   const grid=document.createElement('div')
   grid.className='outfits'
   for(const [id,[name,finish,dye]] of Object.entries(catalog)){
     const btn=document.createElement('button')
     const set=selected==='set'
     const recipe=set?ensemble(id):{[selected]:id}
     const on=Object.entries(recipe).every(([key,value])=>parts[key]===value)
     btn.classList.toggle('on',on);btn.dataset.wear=id
     btn.setAttribute('aria-pressed',String(on))
     const art=set?'set'+id:id
     btn.style.setProperty('--swatch',dye)
     const sub=set?closet.trousers[recipe.trousers][0]+' · '+closet.boots[recipe.boots][0]:finish
     btn.innerHTML='<div><img alt="" src="/studio/wear/'+art+'.webp"></div><strong>'+name+'</strong><small>'+sub+'</small>'
     btn.onclick=()=>choose('outfit',recipe)
     grid.append(btn)
   }
   const help=document.createElement('p')
   help.className='wearNote'
   help.textContent=selected==='set'?'整套试穿会一起替换外衣、内搭、裤装和鞋靴。':selected==='lining'?'已暂时脱下外衣，切回外衣时保留内搭。':'单件试穿会保留其他搭配。'
   if(selected!=='set'){
     const restore=document.createElement('button')
     restore.textContent='还原'+groups[selected]
     restore.onclick=()=>choose('restore',{parts:[selected]})
     help.prepend(restore)
   }
   shelf.append(row,help,grid)
   el('paramTitle').textContent='身上穿着'
   const summary=el('parameters')
   summary.replaceChildren()
   for(const key of clothingSlots){
     const b=document.createElement('button')
     b.className='worn'
     b.innerHTML='<span>'+groups[key]+'</span>'+closet[key][parts[key]][0]+icon('coat')
     b.onclick=()=>row.querySelector('[data-slot='+key+']').click()
     summary.append(b)
   }
 }
 return {enter,render}
}
