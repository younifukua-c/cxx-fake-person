import {groups,slots,sides,finishes,pieces,jewelrySets,accessoriesFor} from './ornaments.js'
import {fitFields} from './jewel-fit.js'

const el=id=>document.getElementById(id)
function element(parent,tag,klass){
 const item=document.createElement(tag)
 item.className=klass
 parent.append(item)
 return item
}
function button(parent,title,on,act){
 const b=element(parent,'button',on?'on':'')
 b.textContent=title
 b.setAttribute('aria-pressed',String(on))
 b.onclick=act
 return b
}
const stones=new Set('prism square star daisy clover cluster pave captive crescent teardrop orbit chain cross chime compass lantern leaf comet lotus crest crystal petal stud'.split(' '))

export function accessoryPanel(choose,focus,clearHair,sliderRow,change){
 let category='ear',side='both',hide=false,tuning=false
 const isEar=()=>['ear','cuff'].includes(category)
 function enter(k=category){
   if(k!==category)tuning=false
   category=k
   hide=isEar()
   clearHair(hide)
   const cam=category==='specs'?'frames':category==='nose'?'noseDetail':category==='brow'?'eyes':isEar()?(side==='left'?'leftJewel':'rightJewel'):'face'
   focus(cam)
 }
 function render(data){
   const {parts}=data,shelf=el('assets')
   function move(k){
     enter(k);shelf.replaceChildren();render(data);el('scroll').scrollTop=0
   }
   const bar=element(shelf,'div','accessBar')
   const tabs=element(bar,'div','filters detail')
   for(const [key,label] of Object.entries({...groups,suite:'套组'})){
     const b=button(tabs,label,key===category,()=>move(key))
     b.dataset.category=key
   }
   const suite=category==='suite'
   const targets=suite?[]:slots(category,side)
   const controls=element(bar,'div','filters detail accessoryTools')
   if(!suite&&category!=='specs'){
     for(const [key,label] of Object.entries(sides)){
       const b=button(controls,label,key===side,()=>{side=key;move(category)})
       b.dataset.side=key
     }
   }
   if(!suite){
     const b=button(controls,'摘下',false,()=>choose('jewels',Object.fromEntries(targets.map(t=>[t,'none']))))
     b.disabled=targets.every(t=>parts[t]==='none')
     b.dataset.piece='none'
   }
   const hair=button(controls,hide?'显示头发':'暂隐头发',hide,()=>{
     hide=!hide;clearHair(hide)
     hair.textContent=hide?'显示头发':'暂隐头发'
     hair.classList.toggle('on',hide)
     hair.setAttribute('aria-pressed',String(hide))
   })
   button(controls,'看全脸',false,()=>{if(hide)hair.click();focus('face')})
   const equipped=Object.keys(groups).flatMap(k=>slots(k,'both')).filter(k=>parts[k]!=='none')
   const fitted=targets.filter(k=>parts[k]!=='none')
   if(!fitted.length)tuning=false
   if(!suite){
     const mode=element(bar,'div','filters detail sculptSwitch')
     const toggle=on=>{
       tuning=on;shelf.replaceChildren();render(data);el('scroll').scrollTop=0
     }
     button(mode,'挑款式',!tuning,()=>toggle(false)).dataset.adjust='browse'
     button(mode,'还原'+groups[category],false,()=>choose('restore',{parts:targets,slots:targets})).dataset.restoreSlot=category
     const tune=button(mode,'捏形与大小',tuning,()=>toggle(true))
     tune.dataset.adjust='shape';tune.disabled=!fitted.length
     if(tune.disabled)tune.title='先戴上一件'+groups[category]
   }
   if(tuning){
     const section=element(shelf,'div','fitJewels')
     const label=element(section,'div','label')
     const names=[...new Set(fitted.map(slot=>pieces[category][parts[slot]]))]
     element(label,'h3','').textContent=names.join(' × ')
     button(label,'还原形状',false,()=>choose('restore',{slots:fitted})).dataset.resetFit='true'
     const fields=fitFields(category,parts[fitted[0]]).filter(([k])=>
       fitted.every(t=>fitFields(category,parts[t]).some(([id])=>k===id)))
     for(const [key,...info] of fields){
       const value=data.fitting[fitted[0]][key]
       sliderRow(section,['gem-'+key,...info],value,n=>change(key,n,fitted),'',{slots:fitted,adjustment:key})
     }
     const tips=element(section,'p','wearNote')
     tips.textContent=fitted.length===2?'双侧调整只改动当前滑块。左右数值不同时以左侧显示，可切换单侧精调。':'拖动滑块或输入数值，双击滑块可还原这一项。'
   }
   const showColor=equipped.length>0
   if(!suite&&showColor){
     for(const [key,label] of Object.entries({metal:'金属',stone:'宝石',lens:'镜片'})){
       if(key==='lens'&&parts.specs==='none')continue
       if(key==='stone'&&!equipped.some(k=>stones.has(parts[k])))continue
       const row=element(shelf,'div','finishes')
       element(row,'span','').textContent=label
       for(const [id,[name,color]] of Object.entries(finishes[key])){
         const b=button(row,'',parts[key]===id,()=>choose('jewels',{[key]:id}))
         b.title=name;b.setAttribute('aria-label',name)
         b.dataset.finish=key;b.dataset.tone=id
         b.style.setProperty('--gem',color)
       }
       element(row,'small','').textContent=finishes[key][parts[key]][0]
     }
   }
   const hint=element(shelf,'p','wearNote')
   hint.hidden=tuning
   hint.textContent=suite?'一键替换全部配饰和尺寸，保留发型、五官与衣服。':!fitted.length?'先挑一款戴上，就能调整形状和大小。':isEar()?'左右以角色自身为准。耳夹可与耳饰叠戴。':category==='specs'?'试戴后可以选择镜片颜色。':'金属和宝石配色适用于全身配饰。'
   const grid=tuning?null:element(shelf,'div','outfits jewels'+(category==='specs'||suite?' wide':''))
   if(grid)for(const [id,item] of Object.entries(suite?jewelrySets:pieces[category])){
     const recipe=suite?accessoriesFor(id):Object.fromEntries(targets.map(t=>[t,id]))
     const active=Object.entries(recipe).every(([k,v])=>parts[k]===v)
     const b=button(grid,'',active,()=>{
       if(active)choose('jewels',Object.fromEntries((suite?equipped:targets).map(k=>[k,'none'])))
       else choose(suite?'jewelSet':'jewels',recipe)
     })
     if(active)b.title='再点摘下'
     b.dataset.piece=id
     const name=suite?item[0]:item
     b.innerHTML='<div><img alt="" src="/studio/wear/gem'+category+id+'.webp"></div><strong>'+name+'</strong>'
     if(!suite&&!active&&targets.some(k=>parts[k]===id))element(b,'i','half').textContent=parts[targets[0]]===id?'左':'右'
   }
   el('paramTitle').textContent='佩戴中 · '+equipped.length
   const summary=el('parameters')
   summary.replaceChildren()
   for(const k of equipped){
     const [type,which]=k.split('_')
     const b=button(summary,'',false,()=>choose('jewels',{[k]:'none'}))
     b.className='worn'
     b.innerHTML='<span>'+(which==='left'?'左':which==='right'?'右':'')+groups[type]+'</span>'+pieces[type][parts[k]]+'<small>摘下</small>'
   }
 }
 return {enter,render}
}
