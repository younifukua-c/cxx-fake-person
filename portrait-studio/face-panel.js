import {beardNames,resolveCut,zones,followCut} from './beards.js'
import {lookValues} from './features.js'

function element(box,tag,cls,text){
 const el=document.createElement(tag)
 el.className=cls
 if(text)el.textContent=text
 box.append(el)
 return el
}
function heading(parent,title,note){
 const bar=element(parent,'div','label')
 element(bar,'h3','',title)
 element(bar,'small','',note)
 return bar
}
export function cutShelf(parent,parts,choose,focus){
 const custom=Object.keys(zones).some(key=>parts[key]!=='auto')
 const study=element(parent,'button','patrol-study','雨夜护林')
 element(study,'span','','套用眼型、嘴角和胡须')
 study.title='只调整眼型、唇形和胡须，按 Ctrl+Z 可撤销'
 study.onclick=()=>{choose('patrolLook');focus('portraitDetail')}
 const head=heading(parent,'胡型',Object.keys(beardNames).length+' 款')
 element(head,'span','',custom?'混搭 · '+beardNames[parts.beard]:beardNames[parts.beard])
 const cards=element(parent,'div','beard-cards')
 for(const [id,title] of Object.entries(beardNames)){
   const active=parts.beard===id
   const b=element(cards,'button',active?'on':'')
   b.dataset.id=id;b.title=title
   b.setAttribute('aria-pressed',String(active))
   const image=element(b,'img','')
   image.alt='';image.src='/studio/wear/beard'+id+'.webp'
   element(b,'span','',title)
   if(active&&id!=='clean')b.title+=' · 再点取消胡须'
   b.onclick=()=>choose('beard',active?'clean':id)
 }
 const cut=resolveCut(parts)
 const base=resolveCut({...parts,...followCut})
 const label=heading(parent,'分区混搭','')
 if(custom)element(label,'button','','随当前胡型').onclick=()=>choose('followCut')
 const options=element(parent,'div','zone-grid')
 for(const [key,[title,list]] of Object.entries(zones)){
   const row=element(options,'label','',title)
   const select=element(row,'select','')
   select.setAttribute('aria-label',title+'胡型')
   select.dataset.zone=key
   select.add(new Option('随款 · '+list[base[key]],'auto'))
   for(const [id,name] of Object.entries(list))select.add(new Option(name,id))
   select.value=parts[key]
   select.classList.toggle('edited',parts[key]!=='auto')
   select.onchange=()=>choose(key,select.value)
   select.title=title+' · '+list[cut[key]]
 }
}
export function featureShelf(parent,presets,title,values,choose,group='look',note=''){
 const head=heading(parent,group==='look'?title+'起点':title,note)
 const blank=lookValues(presets,{})
 element(head,'button','','还原'+title).onclick=()=>choose('restore',{values:Object.keys(blank)})
 const grid=element(parent,'div',group==='aperture'?'swatches':'swatches feature-start')
 for(const [name,preset] of Object.entries(presets)){
   const next={...blank,...preset}
   const active=Object.keys(next).every(key=>values[key]===next[key])
   const b=element(grid,'button',active?'on':'',name)
   b.dataset[group]=name
   b.dataset.controls=Object.keys(next).join(' ')
   b.setAttribute('aria-pressed',String(active))
   b.matchesValues=values=>Object.keys(next).every(key=>values[key]===next[key])
   b.onclick=()=>choose('features',next)
 }
 return head
}
