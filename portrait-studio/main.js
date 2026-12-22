import {initial,sections,defaultParts,validate} from './schema.js'
import {createView} from './view.js'
import {controls,clothesTab,jewelTab} from './controls.js'
import {noAccessories} from './ornaments.js'
import {shapeValues} from './jewel-fit.js'
import {originals} from './clothes.js'
import {icon} from './icons.js'
import {maxFileBytes,sizeMessage} from './story.js'
import {savePanel} from './story-editor.js'
import {beardKeys,followCut} from './beards.js'
import {patrolFeatures} from './features.js'

const el=id=>document.getElementById(id)
const bind=(id,act)=>el(id).onclick=act
const cache='pineveil.studio.draft.1'
let timer
function message(text){
 clearTimeout(timer)
 el('toast').textContent=text;el('toast').hidden=false
 timer=setTimeout(()=>el('toast').hidden=true,3400)
}
async function request(id='',data){
 const response=await fetch('/characters'+(id?'/'+id:''),data?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)}:{})
 if(response.status===413)throw Error(sizeMessage)
 if(!response.ok)throw Error('本地角色文件读写失败')
 return response.json()
}

async function start(){
 for(const button of document.querySelectorAll('button[data-icon]'))button.insertAdjacentHTML('afterbegin',icon(button.dataset.icon))
 const view=await createView(el('portrait'))
 // The saved story belongs to the record, never to a shape undo step.
 let data=initial(),id='',saved='',story,comparing=false
 try{
   const old=JSON.parse(localStorage.getItem(cache))
   if(old){
     const draft=validate({...old.data,story:old.story})
     ;({story,...data}=draft)
     id=old.id||''
     if(old.saved)saved=JSON.stringify(validate(JSON.parse(old.saved)))
   }
 }catch{message('载入初始造型')}
 if(id){
   try{story=validate(await request(id)).story}
   catch{
     id='';saved=''
     message('未能读取角色原档，当前造型已作为独立草稿打开')
   }
 }
 const history=[],later=[]
 let checkpoint='',raf
 const apply=()=>{
   cancelAnimationFrame(raf)
   raf=requestAnimationFrame(()=>view.apply(comparing?{...initial(),parts:{...defaultParts,hair:'game'}}:data).catch(e=>message(e.message)))
 }
 const panel=controls((key,value)=>{
   if(key==='gender'&&value!==data.parts.gender){
     if(value==='female'&&data.parts.beard==='ranger')data.parts.beard='clean'
     if(value==='male'&&data.parts.beard==='clean')data.parts.beard='ranger'
   }
   if(key==='patrolLook'){
     Object.assign(data.parts,followCut,{beard:'patrol'})
     for(const field of beardKeys)data.values[field]=0
     Object.assign(data.values,patrolFeatures)
   }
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
   else if(key==='restoreFit'){
     const defaults=shapeValues()
     for(const slot of value)data.fitting[slot]=defaults[slot]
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
   if(name==='palm'&&el('fit').getAttribute('aria-pressed')!=='true')await switchFit()
   view.frame(name)
 },view.clearHair)
 function status(){
   el('state').textContent=saved===JSON.stringify(data)?'已保存':'本地草稿'
   el('undo').disabled=!history.length
   el('redo').disabled=!later.length
   try{localStorage.setItem(cache,JSON.stringify({data,id,saved,story:id?undefined:story}))}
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
 function load(next,record=''){
   ;({story,...data}=validate(next))
   id=record;saved=id?JSON.stringify(data):''
   checkpoint='';history.length=later.length=0
   el('name').value=data.name
   panel.render(data);commit();apply()
 }
 function swap(from,to){
   if(!from.length)return
   to.push(JSON.stringify(data))
   checkpoint=from.pop();data=JSON.parse(checkpoint)
   el('name').value=data.name;panel.render(data,true,true);status();apply()
 }
 bind('undo',()=>swap(history,later));bind('redo',()=>swap(later,history))
 bind('clear',()=>{
   const i=panel.section()
   if(i===clothesTab)Object.assign(data.parts,originals)
   else if(i===jewelTab){Object.assign(data.parts,noAccessories);data.fitting=shapeValues()}
   else if(i===3){
     for(const [key] of sections[3][2])if(beardKeys.includes(key)===panel.beardMode())data.values[key]=0
     if(panel.beardMode())Object.assign(data.parts,followCut,{beard:defaultParts.beard})
     else data.parts.hair=defaultParts.hair
   }
   else for(const [k] of sections[i][2])data.values[k]=0
   for(const key of ({1:['iris'],4:['skin','pigment','texture']}[i]||[]))data.parts[key]=defaultParts[key]
   commit();panel.render(data);apply()
 })
 bind('reset',()=>{data={...initial(),name:data.name};commit();panel.render(data);apply();view.frame(panel.section()===clothesTab?'full':'face')})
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
 options('refTabs',{gu:'门廊','gu-barn':'谷仓','gu-turn':'三视图'},k=>original.src='/art/'+k+'.webp')
 el('refTabs').firstChild.classList.add('on')
 options('views',{front:'正面',left:'斜侧',side:'侧面',back:'背面',face:'面部',torso:'半身',hand:'手部',feet:'脚部',full:'全身'},view.frame)
 options('lightMenu',{studio:'棚拍柔光',sun:'自然日光',rain:'雨夜门廊',fire:'壁炉暖光'},(k,n)=>{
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
 async function switchFit(){
   const btn=el('fit')
   if(btn.disabled)return
   btn.disabled=true
   try{
     const active=await view.toggleFit()
     btn.classList.toggle('on',active)
     btn.setAttribute('aria-pressed',String(active))
     btn.lastChild.textContent=active?'返回原服':'训练服'
     el('coat').hidden=active
   }finally{btn.disabled=false}
 }
 bind('fit',switchFit)
 bind('export',()=>{
   const file=new Blob([JSON.stringify({...data,story})],{type:'application/json'})
   const link=document.createElement('a');link.href=URL.createObjectURL(file)
   link.download=data.name+'.json';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),2000)
 })
 document.querySelectorAll('.dismiss').forEach(b=>b.onclick=()=>b.closest('dialog').close())
 bind('library',async()=>{
   const savedList=await request()
   el('saved').replaceChildren()
   if(!savedList.length)el('saved').textContent='保存的角色会出现在这里。'
   for(const item of savedList){
     const b=document.createElement('button'),date=document.createElement('small'),title=document.createElement('span')
     title.className='record-name'
     title.textContent=item.name;date.textContent=new Date(item.at).toLocaleString('zh-CN')
     if(item.excerpt){
       const line=document.createElement('span')
       line.textContent=item.excerpt;title.append(line)
     }
     b.append(title,date)
     b.onclick=async()=>{load(await request(item.id),item.id);el('files').close()}
     el('saved').append(b)
   }
   el('files').showModal()
 })
 bind('new',()=>{load(initial());el('files').close()})
 bind('import',()=>el('file').click())
 el('file').onchange=async e=>{
   const file=e.target.files[0]
   if(!file)return
   el('files').close()
   try{
     if(file.size>maxFileBytes)throw Error(sizeMessage)
     load(JSON.parse(await file.text()));message('已导入为新草稿')
   }catch(err){message(err.message)}
   e.target.value=''
 }
 async function save(copy,details={story}){
   const next=validate({...data,...details})
   const record=await request(copy?'':id,next)
   ;({story,...data}=next)
   id=record.id;el('name').value=data.name
   panel.render(data,true)
   saved=JSON.stringify(data);commit()
   message('角色已保存在本机')
 }
 let showSave
 bind('save',()=>{
   showSave??=savePanel(save)
   showSave(data.name,story,Boolean(id))
 })
 bind('preview',async()=>{
   const tab=window.open('about:blank','_blank')
   try{
     if(!id||saved!==JSON.stringify(data)){
       await save(true)
     }
     const link='/play?seed=0&figures=olive&inspect=gu&portrait='+id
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
 if(target==='wardrobe')panel.open(clothesTab)
 if(target==='accessories')panel.open(jewelTab)
 if(target==='story')el('save').click()
 if(target==='beard')panel.open(3,true)
 if(target==='eyes')panel.open(1)
 if(target==='mouth')panel.open(2)
 if(['hand','palm','feet','body'].includes(target)){
   try{
     await switchFit()
     panel.open(target==='hand'||target==='palm'?7:5)
     view.frame(target==='body'?'full':target,true)
   }catch(err){message(err.message)}
 }
 el('busy').hidden=true
 view.start()
 document.body.dataset.ready='true'
}
if(!location.search.includes('thumb'))start().catch(e=>{el('busy').textContent=e.message;console.error(e)})
