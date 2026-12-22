import {sections,resources} from './schema.js'
import {icon} from './icons.js'

const el=id=>document.getElementById(id)
const irises=['#473026','#855437','#6f703f','#607489']
const dermis=['#ba8165','#ae7c6f','#92624c','#e0ac90']

export function controls(choose,change,commit,focus){
 let section=3,page=0,last
 const buttons=(group,current)=>group.querySelectorAll('button').forEach(b=>b.classList.toggle('on',b.dataset.id===current))
 for(const [i,[title]] of sections.entries()){
   const button=document.createElement('button')
   button.innerHTML=icon(['shape','eye','lip','hair','skin','body'][i])+title
   button.dataset.id=i
   button.onclick=()=>{
     section=i;focus(i===5?'full':'face');render(last)
   }
   el('tabs').append(button)
 }
 function resourcesFor(key,title){
   const hair=key==='hair'
   const area=document.createElement('div')
   const options=Object.entries(resources[key])
   area.innerHTML='<div class="label"><h3>'+title+'</h3></div><div class="'+(hair?'tiles':'swatches')+'"></div>'
   const head=area.firstChild,grid=area.lastChild
   if(hair){
     head.innerHTML+='<small> 0'+(page+1)+' / 02</small>'
     for(const dir of ['left','right']){
       const btn=document.createElement('button')
       btn.innerHTML=icon(dir);btn.title=dir==='left'?'上一页':'下一页'
       btn.onclick=()=>{page=1-page;render(last,true)}
       head.append(btn)
     }
   }
   for(const [i,[id,name]] of options.entries()){
     if(hair&&Math.floor(i/6)!==page)continue
     const btn=document.createElement('button')
     btn.dataset.id=id
     btn.setAttribute('aria-label',name)
     btn.title=hair&&id.startsWith('Hair_')?'MetaHuman Groom · '+id+' · 26,000 根采样':name
     btn.innerHTML=hair?'<img alt="" src="/thumb/'+id+'.webp"><span>'+name+'</span>':
       (key==='iris'||key==='skin'?'<i style="background:'+(key==='iris'?irises:dermis)[i]+'"></i>':'')+name
     btn.onclick=()=>choose(key,id)
     grid.append(btn)
   }
   buttons(grid,last.parts[key])
   el('assets').append(area)
 }
 function paint(key,val){
   const slider=el('s-'+key),box=el('n-'+key)
   slider.value=val;box.value=val
   slider.style.setProperty('--lo',Math.min(50,50+val/2)+'%')
   slider.style.setProperty('--hi',Math.max(50,50+val/2)+'%')
   slider.parentElement.classList.toggle('changed',val!==0)
 }
 function render(data,stay=false,followHair=false){
   last=data
   const y=stay?el('scroll').scrollTop:0
   const [,label,fields]=sections[section]
   buttons(el('tabs'),String(section))
   el('assets').replaceChildren()
   el('parameters').replaceChildren()
   if(!stay||followHair)page=Math.floor(Object.keys(resources.hair).indexOf(data.parts.hair)/6)
   if(section===3){resourcesFor('hair','发型');resourcesFor('beard','胡须')}
   if(section===1)resourcesFor('iris','虹膜颜色')
   if(section===4)resourcesFor('skin','皮肤材质 · 2K')
   el('paramTitle').textContent=section===3?data.parts.hair.startsWith('Hair_')?'Groom 发丝 · 采样预览':'毛发细节':label
   for(const [key,name,min,max] of fields){
     if(section===3&&!data.parts.hair.startsWith('Hair_')&&!['beard','browHair'].includes(key)&&!(key==='density'&&data.parts.hair==='game'))continue
     const row=document.createElement('div')
     row.className='row';row.title=min+'  ←  '+name+'  →  '+max+'  ·  双击归零'
     row.innerHTML='<label for="s-'+key+'">'+name+'</label><input id="s-'+key+'" type="range" min="-100" max="100"><input id="n-'+key+'" aria-label="'+name+'数值" type="number" min="-100" max="100">'
     el('parameters').append(row)
     const slider=el('s-'+key),box=el('n-'+key)
     paint(key,data.values[key])
     slider.oninput=()=>{change(key,+slider.value);paint(key,+slider.value)}
     slider.onchange=commit
     box.onchange=()=>{const n=Math.round(Math.max(-100,Math.min(100,+box.value||0)));change(key,n);paint(key,n);commit()}
     box.onkeydown=e=>{if(e.key==='Enter')box.blur()}
     row.ondblclick=e=>{if(e.target!==box){change(key,0);paint(key,0);commit()}}
   }
   el('scroll').scrollTop=y
 }
 return {render,section:()=>section}
}
