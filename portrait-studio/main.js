import {initial,validate} from './schema.js'
import {createView} from './view.js'
import {controls,clothesTab,jewelTab} from './controls.js'
import {shapeValues} from './jewel-fit.js'
import {icon} from './icons.js'
import {sizeMessage} from './story.js'
import {savePanel} from './story-editor.js'
import {beardKeys,followCut} from './beards.js'
import {patrolFeatures} from './features.js'

import {allRegions,regions} from './anatomy.js'
import {characterLibrary} from './library.js'
import {castKeys} from './portraits.js'
import {detailPanel} from './detail-panel.js'
import {snapshot,restoreFields,restoreSection,shave} from './restore.js'
import {optionalShape,recentFields} from './face-fields.js'

const el=id=>document.getElementById(id)
const bind=(id,act)=>el(id).onclick=act
const cache='pineveil.studio.draft.1'
let timer
function message(text){
 clearTimeout(timer)
 el('toast').textContent=text;el('toast').hidden=false
 timer=setTimeout(()=>el('toast').hidden=true,3400)
}
let compatible,fieldSupport
async function request(id='',data){
 const fractional=data&&Object.values(data.values).some(n=>!Number.isInteger(n))
 if(data&&(fractional||recentFields.some(([k])=>data.values[k]))){
   fieldSupport??=fetch('/studio-fields.json').then(r=>r.ok?r.json():[]).catch(()=>[])
   const fields=await fieldSupport
   if((fractional&&!fields.includes('skinGrain'))||recentFields.some(([k])=>data.values[k]&&!fields.includes(k))){
     fieldSupport=null
     throw Error('此服务无法保存新造型参数，请导出草稿并在 127.0.0.1:2051 导入')
   }
 }
 // A pre-update service can still serve new JS from disk while validating
 // POSTs with its original schema. Never silently drop a brush layer.
 if(data&&(data.maps||data.details||[...optionalShape].some(k=>data.values[k]))){
   compatible??=fetch('/skin-source/color').then(r=>{
     r.body?.cancel()
     return r.ok&&r.headers.get('content-type')==='image/png'
   }).catch(()=>false)
   if(!await compatible){
     compatible=null
     throw Error('此服务版本过旧，请导出草稿并在 127.0.0.1:2051 导入')
   }
 }
 const response=await fetch('/characters'+(id?'/'+id:''),data?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)}:{})
 if(response.status===413)throw Error(sizeMessage)
 if(!response.ok)throw Error('本地角色文件读写失败')
 return response.json()
}

async function start(){
 for(const button of document.querySelectorAll('button[data-icon]'))button.insertAdjacentHTML('afterbegin',icon(button.dataset.icon))
 const view=await createView(el('portrait'))
 // The saved story belongs to the record, never to a shape undo step.
 let data=initial(),id='',saved='',story,comparing=false,basis,restoredRole,draftName
 try{
   const old=JSON.parse(localStorage.getItem(cache))
   if(old){
     const draft=validate({...old.data,story:old.story},old.id)
     ;({story,...data}=draft)
     id=old.id||''
     if(castKeys.includes(old.previewRole))restoredRole=old.previewRole
     if(old.basis)basis=snapshot(old.basis,old.id)
     if(typeof old.draftName==='string')draftName=old.draftName
     if(old.saved)saved=JSON.stringify(validate(JSON.parse(old.saved),old.id))
   }
 }catch{message('载入初始造型')}
 if(id){
   try{
     const file=await request(id)
     story=validate(file,id).story
     basis=file.basis?snapshot(file.basis,id):basis??snapshot(file,id)
   }
   catch{
     id='';saved=''
     message('未能读取角色原档，当前造型已作为独立草稿打开')
   }
 }
 basis??=initial()
 draftName??=basis.name
 const history=[],later=[]
 let checkpoint='',raf
 const apply=()=>{
   cancelAnimationFrame(raf)
   raf=requestAnimationFrame(()=>view.apply(comparing?basis:data).catch(e=>message(e.message)))
 }
 const panel=controls((key,value)=>{
   if(key==='gender'&&value!==data.parts.gender){
     const female=value==='female'
     if(regions.every(([k])=>data.values[k]===(female?0:-100)))Object.assign(data.values,allRegions(female?-100:0))
     if(female)shave(data)
   }
   if(key==='patrolLook'){
     Object.assign(data.parts,followCut,{beard:'patrol'})
     for(const field of beardKeys)data.values[field]=0
     Object.assign(data.values,patrolFeatures)
   }
   else if(key==='restore')restoreFields(data,basis,value)
   else if(key==='followCut')Object.assign(data.parts,followCut)
   else if(key==='beard'&&value==='clean')shave(data)
   else if(key==='beard')Object.assign(data.parts,followCut,{beard:value})
   else if(key==='features')Object.assign(data.values,value)
   else if(key==='outfit'){
     if(el('fit').getAttribute('aria-pressed')==='true')switchFit()
     setCoat(Object.hasOwn(value,'lining')&&!Object.hasOwn(value,'jacket'))
     Object.assign(data.parts,value)
   }
   else if(key==='jewels'||key==='jewelSet'){
     Object.assign(data.parts,value)
     if(key==='jewelSet')data.fitting=shapeValues()
   }
   else data.parts[key]=value
   commit();panel.render(data,true);apply()
 },(key,value,targets)=>{
   if(targets)for(const slot of targets)data.fitting[slot][key]=value
   else data.values[key]=value
   apply()
 },commit,async name=>{
   if(name.startsWith('wear:')){
     if(el('fit').getAttribute('aria-pressed')==='true')await switchFit()
     const slot=name.slice(5)
     setCoat(slot==='lining')
     view.frame(({set:'full',trousers:'pants',boots:'feet'})[slot]||'coatView')
     return
   }
   if(['palm','palmDetail','finger'].includes(name)&&el('fit').getAttribute('aria-pressed')!=='true')await switchFit()
   view.frame(name)
 },view.clearHair,()=>basis,detailPanel(view,apply,commit,message))
 function status(){
   el('state').textContent=saved===JSON.stringify(data)?'已保存':'本地草稿'
   el('compare').title='按住查看底稿「'+basis.name+'」'
   el('reset').title='全部还原到「'+basis.name+'」，保留当前名字和故事'
   el('undo').disabled=!history.length
   el('redo').disabled=!later.length
   try{localStorage.setItem(cache,JSON.stringify({data,id,saved,basis,draftName:id?undefined:draftName,previewRole:el('previewRole').value,story:id?undefined:story}))}
   catch{message('浏览器未能保存草稿，请使用保存角色')}
 }
 function commit(){
   const after=JSON.stringify(data)
   if(checkpoint&&checkpoint!==after){
     history.push(checkpoint);if(history.length>80)history.shift()
     later.length=0
   }
   checkpoint=after;status()
 }
 function load(next,record='',source=next){
   ;({story,...data}=validate(next))
   basis=snapshot(source,record)
   draftName=data.name
   id=record;saved=id?JSON.stringify(data):''
   checkpoint='';history.length=later.length=0
   el('name').value=data.name
   setCoat(false)
   el('fit').classList.remove('on')
   el('fit').setAttribute('aria-pressed','false')
   el('fit').lastChild.textContent='看体型'
   el('poseLabel').textContent='日常着装'
   el('coat').hidden=false
   setBow(false)
   nod.hidden=false
   panel.render(data);panel.open(0);showReference(data);commit();apply()
   switchFit().catch(e=>message(e.message))
   if(!record)message('已另开草稿，可按住对比查看底稿')
 }
 function swap(from,to){
   if(!from.length)return
   to.push(JSON.stringify(data))
   checkpoint=from.pop();data=JSON.parse(checkpoint)
   el('name').value=data.name;panel.render(data,true,true);status();apply()
 }
 bind('undo',()=>swap(history,later));bind('redo',()=>swap(later,history))
 bind('clear',()=>{
   try{restoreSection(data,basis,panel.section(),panel.beardMode())}
   catch(e){message(e.message);return}
   commit();panel.render(data,true,true);apply()
 })
 bind('reset',()=>{data={...snapshot(basis),name:data.name};commit();panel.render(data);apply();view.frame([5,clothesTab].includes(panel.section())?'full':'face')})
 el('name').onchange=e=>{data.name=e.target.value.trim()||data.name;e.target.value=data.name;commit()}
 const compare=el('compare')
 const toggle=on=>{
   if(comparing===on)return
   comparing=on
   compare.classList.toggle('on',on);compare.lastChild.textContent=on?'基础造型':'按住对比'
   apply()
 }
 compare.onpointerdown=e=>{compare.setPointerCapture(e.pointerId);toggle(true)}
 compare.onlostpointercapture=()=>toggle(false)
 window.addEventListener('blur',()=>toggle(false))
 bind('reference',()=>{el('plate').hidden=!el('plate').hidden;el('reference').classList.toggle('on',!el('plate').hidden)})
 const original=el('plate').querySelector('img')
 original.onclick=()=>original.classList.toggle('big')
 function options(group,list,fn){
   for(const [key,name] of Object.entries(list)){
     const btn=document.createElement('button')
     btn.textContent=name;btn.dataset.choice=key
     btn.onclick=()=>{
       for(const child of el(group).children)child.classList.toggle('on',child===btn)
       fn(key,name)
     }
     el(group).append(btn)
   }
 }
 function showReference(doc){
   const sum=regions.reduce((n,[k])=>n+doc.values[k],0)/regions.length
   let key=sum<-40?'mom':sum>40?'dad':'gu'
   el('previewRole').value=({hearth:'dad',plum:'mom'})[doc.parts.jacket]??'gu'
   el('refTabs').replaceChildren()
   options('refTabs',{gu:'顾卫东',dad:'周建山',mom:'沈兰','gu-barn':'谷仓',turn:'三视图'},(k,title)=>{
     if(k!=='turn')key=k.split('-')[0]
     original.src='/art/'+(k==='turn'?key+'-turn':k)+'.webp'
     original.alt=title+'造型原画'
   })
   el('refTabs').querySelector('[data-choice="'+key+'"]').click()
 }
 showReference(basis??data)
 if(restoredRole)el('previewRole').value=restoredRole
 el('previewRole').onchange=status
 options('views',{front:'正面',left:'斜侧',side:'侧面',back:'背面',face:'面部',torso:'半身',hand:'手部',feet:'脚部',full:'全身'},view.frame)
 options('lightMenu',{studio:'棚拍柔光',window:'窗边侧光',twilight:'左侧暗调',softbox:'右侧柔光',sun:'自然日光',rain:'雨夜门廊',fire:'壁炉暖光'},(k,n)=>{
   view.light(k);el('lightBtn').lastChild.textContent=n;el('lightMenu').hidden=true
 })
 bind('lightBtn',()=>el('lightMenu').hidden=!el('lightMenu').hidden)
 bind('freeze',()=>{const live=view.pause();el('freeze').innerHTML=icon(live?'pause':'play');el('freeze').title=live?'暂停呼吸':'继续呼吸'})
 function setCoat(showInner){
   const btn=el('coat')
   if(showInner!==btn.classList.contains('on'))view.coat()
   btn.classList.toggle('on',showInner)
   btn.title=showInner?'穿上外套':'查看内搭'
   btn.setAttribute('aria-label',btn.title)
 }
 bind('coat',()=>setCoat(!el('coat').classList.contains('on')))
 const nod=el('nod')
 function setBow(active){
   nod.setAttribute('aria-pressed',String(active))
   nod.classList.toggle('on',active)
   nod.textContent=active?'抬头':'低头'
   nod.title=active?'恢复自然站姿':'低头检查发梢和衣领'
   view.bow(active)
 }
 bind('nod',()=>setBow(nod.getAttribute('aria-pressed')!=='true'))
 async function switchFit(){
   const btn=el('fit')
   if(btn.disabled)return
   btn.disabled=true
   try{
     const active=await view.toggleFit()
     btn.classList.toggle('on',active)
     btn.setAttribute('aria-pressed',String(active))
     btn.lastChild.textContent=active?'穿回衣服':'看体型'
     el('poseLabel').textContent=active?'展臂素模':'日常着装'
     el('coat').hidden=active
     setBow(false)
     nod.hidden=active
   }finally{btn.disabled=false}
 }
 bind('fit',switchFit)
 bind('export',()=>{
   const file=new Blob([JSON.stringify({...data,story})],{type:'application/json'})
   const link=document.createElement('a');link.href=URL.createObjectURL(file)
   link.download=data.name+'.json';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),2000)
 })
 document.querySelectorAll('.dismiss').forEach(b=>b.onclick=()=>b.closest('dialog').close())
 function current(){
   const dirty=(saved||JSON.stringify({...basis,name:draftName}))!==JSON.stringify(data)
   return {id,data,dirty}
 }
 const browse=characterLibrary(view,request,current,load,editDetails,beforeSwitch)
 let study=new URLSearchParams(location.search).get('study')
 bind('library',()=>{
   if(el('fit').disabled)return
   toggle(false);cancelAnimationFrame(raf)
   const target=study
   study=null
   return browse(target)
 })
 async function save(copy,details={story}){
   const next=validate({...data,...details})
   const source=copy&&saved?JSON.parse(saved):basis
   const record=await request(copy?'':id,{...next,basis:source})
   basis=source
   ;({story,...data}=next)
   id=record.id;el('name').value=data.name
   panel.render(data,true)
   saved=JSON.stringify(data);commit()
   message('角色已保存在本机')
 }
 let showSave
 function editor(title,text,canCopy,options){
   showSave??=savePanel(save)
   showSave(title,text,canCopy,options)
 }
 bind('save',()=>editor(data.name,story,Boolean(id)))
 // A text edit applies to the selected file, independently of the live
 // studio draft. Never submit unsaved shape changes with a library rename.
 function editDetails(record,afterSave){
   const active=!!record.id&&record.id===id
   editor(active?data.name:record.doc.name,record.doc.story,false,{
     title:'名字与背景故事',
     scope:record.id?'仅更新名字和背景故事':'保留内置底稿，加入「我的角色」',
     action:record.id?'保存资料':'保存为我的角色',
     async write(copy,details){
       if(record.id){
         const file=await request(record.id)
         if((record.at&&file.at!==record.at)||JSON.stringify(validate(file,record.id))!==JSON.stringify(record.doc)){
           throw Error('此角色已在别处修改。请先复制本次文字，再重新打开角色。')
         }
       }
       const doc=validate({...record.doc,...details},record.id)
       const source=record.basis??snapshot(record.doc,record.id)
       const savedRecord=await request(record.id,{...doc,basis:source})
       if(active){
         const {story:updated,...stored}=doc
         story=updated
         data.name=el('name').value=doc.name
         saved=JSON.stringify(stored)
         commit()
       }
       return {...savedRecord,doc,basis:source}
     },
     afterSave
   })
 }
 bind('editInfo',()=>{
   if(id)editDetails({id,basis,doc:{...JSON.parse(saved),story}},()=>message('名字和背景故事已更新'))
   else editor(data.name,story,false,{title:'名字与背景故事',scope:'当前形象和资料将加入「我的角色」',action:'保存角色'})
 })
 function beforeSwitch(next){
   if(!current().dirty){next();return}
   const dialog=el('switchDraft')
   el('switchNote').textContent='「'+data.name+'」还有未保存的修改。放弃后无法恢复这些修改。'
   bind('discardDraft',()=>{dialog.close();next()})
   bind('keepDraft',()=>{
     dialog.close()
     editor(data.name,story,Boolean(id),{afterSave:next})
   })
   dialog.showModal()
   el('keepDraft').focus()
 }
 bind('preview',async()=>{
   const tab=window.open('about:blank','_blank')
   try{
     if(!id||saved!==JSON.stringify(data)){
       await save(true)
     }
     const link='/play?seed=0&figures=olive&inspect='+el('previewRole').value+'&portrait='+id
     if(tab)tab.location.replace(link);else location.href=link
   }catch(err){tab?.close();message(err.message)}
 })
 window.addEventListener('keydown',e=>{
   if(e.target.tagName==='INPUT'||document.querySelector('dialog[open]'))return
   if(e.ctrlKey||e.metaKey){
     const key=e.key.toLowerCase()
     if(['s','z','y'].includes(key)){e.preventDefault();el(key==='s'?'save':key==='y'||e.shiftKey?'redo':'undo').click()}
   }else if(e.key==='Escape'){el('plate').hidden=true;el('reference').classList.remove('on');el('lightMenu').hidden=true}
 })
 window.addEventListener('unhandledrejection',e=>message(e.reason.message))
 el('name').value=data.name
 commit();panel.render(data)
 await view.apply(data)
 const target=new URLSearchParams(location.search).get('view')
 if(!['wardrobe','boots','shirt','library'].includes(target)){
   try{await switchFit()}catch(err){message(err.message)}
 }
 if(!target||['shoulders','shoulderHigh','shoulderRear','axilla'].includes(target)){
   panel.open(5)
   view.frame(target==='shoulders'?'shoulderFront':target||'arms',true)
   if(target&&target!=='shoulders')el('s-clavicleY').closest('.row').previousElementSibling.scrollIntoView({block:'start'})
 }
 if(target==='wardrobe')panel.open(clothesTab)
 if(target==='boots'){
   panel.open(clothesTab)
   el('assets').querySelector('[data-slot="boots"]').click()
 }
 if(target==='accessories')panel.open(jewelTab)
 if(target==='library'){
   const url=new URL(location.href)
   url.searchParams.delete('view')
   window.history.replaceState(null,'',url)
   el('library').click()
 }
 if(target==='story')el('save').click()
 if(target==='beard')panel.open(3,true)
 if(target==='eyes')panel.open(1)
 if(target==='brows'||target==='whiskers'){
   const brow=target==='brows'
   panel.open(brow?1:3,!brow)
   view.frame(brow?'eyes':'beard',true)
   el('growthShelf').scrollIntoView({block:'start'})
 }
 if(target==='lashes'){
   panel.open(1)
   view.frame('lashDetail',true)
   el('lashShelf').scrollIntoView({block:'start'})
 }
 if(target==='mouth')panel.open(2)
 if(target==='skin')panel.open(4)
 if(target==='shape'){panel.open(0);view.frame('portraitDetail',true)}
 if(target==='samples'){panel.open(0);el('studyParts').open=true;view.frame('likeness',true)}
 if(target==='mass')panel.open(5)
 if(target==='neck'||target==='neckSide'){
   panel.open(5)
   view.frame(target,true)
   el('s-neck').closest('.row').previousElementSibling?.scrollIntoView({block:'start'})
 }
 if(target==='shirt'){panel.open(5);setCoat(true);view.frame('chest',true);view.frame('left',true)}
 if(['hand','palm','palmDetail','finger','feet','body'].includes(target)){
   try{
     panel.open(['hand','palm','palmDetail','finger'].includes(target)?7:5)
     view.frame(target==='body'?'full':target,true)
   }catch(err){message(err.message)}
 }
 el('busy').hidden=true
 view.start()
 document.body.dataset.ready='true'
}
if(!location.search.includes('thumb'))start().catch(e=>{el('busy').textContent=e.message;console.error(e)})
