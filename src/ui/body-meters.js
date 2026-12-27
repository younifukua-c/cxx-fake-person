import {energyLimit} from '../core/stamina.js'
import {clothesLoad} from '../core/clothing-weather.js'
import {icon} from '../icons.js'
import {currentLocale,msg} from '../languages.js'

const symbols={
  health:'heart',energy:'bolt',full:'rice',water:'drop',
  wind:'M12 2v8m-4 4 4-4 4 4M9 6C6 4 2 13 2 18q0 5 7 1c1-.6 1-3 1-4M15 6c3-2 7 7 7 12q0 5-7 1c-1-.6-1-3-1-4',
  fatigue:'M15 6a3 3 0 1 1 6 0 3 3 0 0 1-6 0ZM3 20l4-9q1-3 5-3l5 5v7m-8 0 2-6-3-4m3 4h5',
  sleepiness:'moon',
  bladder:'M5 2v2l2 4m12-6v2l-2 4M10 22v-3C1 16 3 7 12 7s11 9 2 12v3M5 13q3-2 7 0t7 0',
  bowel:'M10 22v-4c0-3 5-1 5-4s-6 0-6-4h6M6 16c-4 2-5-2-3-5-2-4 0-8 4-7q3-3 6 0 4-3 6 0c4 0 4 5 2 8 2 5-1 7-6 7v3',
  cleanliness:'soap',
  wet:'M10 21H6V10l-3 1-2-5 7-3q4 7 8 0l7 3-2 5-3-1M16 12q-7 9 0 10 7-1 0-10Z',
  mood:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM8 10V9m8 1V9M8 14q4 6 8 0',
  strain:'M6 22v-4a8 8 0 1 1 13-7l3 5h-4v4h-4v2M2 4l4 3m-5 4h4m-3 5 4-2M13 7l-3 5h4l-2 4'
}
const increasedNeeds=new Set(['wind','fatigue','sleepiness','bladder','bowel','wet','strain'])
const ids=Object.keys(symbols)
const glyph=key=>key.startsWith('M')?'<svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+key+'"/></svg>':icon(key)

// Only felt conditions belong in this strip. Keep traits and aptitude in the journal.
export function bodyReadings(stats,wind=0){
  const values={...stats,wind:wind*100,wet:clothesLoad(stats)*100}
  return ids.map(id=>{
    const limit=id==='energy'?energyLimit(stats):100
    const value=Math.round(Math.min(limit,Math.max(0,values[id]??0)))
    const percent=Math.round(value*100/limit)
    return {id,value,limit,percent,urgent:increasedNeeds.has(id)?percent>=75:percent<30}
  })
}

function button(id){
  const key='bodyMeter.'+id
  return '<button type="button" class="bodyGauge '+id+'" aria-describedby="sense-'+id+'">'+
    glyph(symbols[id])+'<i aria-hidden="true"></i>'+
    '<span class="bodyTip" role="tooltip" hidden><span class="bodyTitle">'+msg(key)+
    '<span><b></b> / <span class="max"></span></span></span>'+
    '<span id="sense-'+id+'"><span class="effect">'+msg(key+'.more')+'</span>'+
    '<span class="effect">'+msg(key+'.less')+'</span></span></span></button>'
}

function bindTips(root){
  let active
  function show(node){
    if(active===node)return
    if(active)active.querySelector('.bodyTip').hidden=true
    active=node
    if(active)active.querySelector('.bodyTip').hidden=false
  }
  function dismiss(e){
    if(!root.contains(e.target))show(null)
  }
  root.addEventListener('pointerover',e=>{
    if(e.pointerType==='mouse')show(e.target.closest('button'))
  })
  root.addEventListener('pointerleave',e=>{
    if(e.pointerType==='mouse')show(null)
  })
  root.addEventListener('focusin',e=>{
    if(e.target.matches(':focus-visible'))show(e.target.closest('button'))
  })
  root.addEventListener('focusout',()=>show(null))
  root.addEventListener('click',e=>{
    const node=e.target.closest('button')
    if(!node)return
    const tap=e.pointerType==='touch'||e.pointerType==='pen'
    show(tap&&active===node?null:node)
    if(tap)root.ownerDocument.addEventListener('pointerdown',dismiss,{capture:true,once:true})
  })
  root.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&active){
      show(null)
      e.stopPropagation()
    }
    if(e.key===' '||e.key==='Enter')e.stopPropagation()
  })
}

// Retain the hovered or focused control across clock ticks.
export function updateBodyMeters(root,stats,wind){
  if(!root.dataset.language)bindTips(root)
  if(root.dataset.language!==currentLocale()||!root.children.length){
    root.innerHTML=ids.map(button).join('')
    root.dataset.language=currentLocale()
  }
  bodyReadings(stats,wind).forEach(({id,value,limit,percent,urgent},index)=>{
    const node=root.children[index]
    const label=msg('bodyMeter.'+id)+' '+value+' / '+limit
    if(node.getAttribute('aria-label')===label)return
    node.setAttribute('aria-label',label)
    node.style.setProperty('--value',percent+'%')
    node.classList.toggle('urgent',urgent)
    node.querySelector('b').textContent=value
    node.querySelector('.max').textContent=limit
  })
}
