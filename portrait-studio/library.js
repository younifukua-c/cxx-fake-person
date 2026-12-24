import {initial,validate} from './schema.js'
import {study,castKeys,castTitles,fork} from './portraits.js'
import {profileKeys,profileTitles,profileShots,referenceStudy} from './profile-studies.js'
import {storyExcerpt,maxFileBytes,sizeMessage} from './story.js'
import {createView} from './view.js'
import {icon} from './icons.js'

const el=id=>document.getElementById(id)

// Keep the editor's actor and camera out of the thumbnail queue. Render
// only visible cards, one at a time. An edit changes the cache key.
function thumbnails(list){
 const cache=new Map(),queue=new Map()
 let working=false,renderer
 async function drain(){
   if(working)return
   working=true
   while(queue.size){
     const [img,record]=queue.entries().next().value
     queue.delete(img)
     try{
       const data=await record.read()
       if(!img.isConnected||!el('files').open)continue
       if(!renderer){
         const host=document.createElement('div'),canvas=document.createElement('canvas')
         host.className='portrait-booth';host.append(canvas);document.body.append(host)
         renderer=createView(canvas)
       }
       const view=await renderer
       await view.apply(data)
       view.frame('study',true)
       const url=view.snapshot()
       img.src=url
       cache.set(record.key,url)
       if(cache.size>60)cache.delete(cache.keys().next().value)
     }catch{img.alt='预览不可用'}
     await new Promise(requestAnimationFrame)
   }
   working=false
 }
 const records=new WeakMap()
 const watch=new IntersectionObserver(entries=>{
   for(const {target,isIntersecting} of entries){
     if(isIntersecting&&!target.src)queue.set(target,records.get(target))
     else queue.delete(target)
   }
   drain()
 },{root:list,rootMargin:'120px'})
 return {
   add(img,record){
     if(cache.has(record.key))img.src=cache.get(record.key)
     else{records.set(img,record);watch.observe(img)}
   },
   stop(){queue.clear();watch.disconnect()}
 }
}

export function characterLibrary(view,request,current,use,editDetails,beforeSwitch){
 const dialog=el('files'),canvas=el('portrait'),host=el('sitter')
 const cards=thumbnails(el('collectionList'))
 let serial=0,restore,chosen,opening=0
 const note=el('forkNote'),edit=el('editRecord'),copy=el('fork'),busy=el('catalogBusy'),details=el('editDetails')
 function loading(text){
   busy.textContent=text;busy.hidden=!text
   details.disabled=edit.disabled=copy.disabled=!!text
 }
 function actions(id){
   const active=current()
   edit.hidden=!id
   copy.classList.toggle('primary',!id)
   copy.innerHTML=id?icon('plus')+'副本':icon('edit')+'编辑形象'
   copy.title=id?'以当前角色为基准，另开一份草稿':'编辑这份底稿，保存为自己的角色'
   note.textContent=!id?'内置底稿，首次保存会加入「我的角色」。':
     active.id===id&&active.dirty?'此角色有未保存的造型，编辑形象可继续调整。':'修改后保存到原角色，选择「副本」可保留原件。'
 }
 async function select(record,button){
   const version=++serial
   chosen=null
   actions(record.id)
   for(const b of dialog.querySelectorAll('.studies button'))b.setAttribute('aria-pressed',String(button===b))
   loading('正在准备人物…')
   el('sitterName').textContent=record.name
   el('role').textContent=el('sitterStory').textContent=''
   try{
     const raw=await record.read()
     const doc=validate(raw,record.id)
     if(serial!==version)return
     const {story,...appearance}=doc
     await view.apply(appearance)
     if(serial!==version)return
     const shot=profileShots[record.key]
     view.light(shot?.light??el('stage').dataset.light)
     view.frame(shot?.camera??'study',true);view.draw()
     el('role').textContent=(record.role||'本地角色')+'   /   '+doc.values.years+' 岁'
     el('sitterStory').textContent=storyExcerpt(story)
     el('sitterName').textContent=doc.name
     chosen={doc,id:record.id,at:raw.at,basis:raw.basis}
     loading('')
   }catch(error){if(version===serial)loading(error.message)}
 }
 function card(record){
   const b=document.createElement('button'),image=document.createElement('img')
   const label=document.createElement('strong'),sub=document.createElement('small')
   b.dataset.record=record.id||record.key
   b.setAttribute('aria-pressed','false')
   label.textContent=record.name
   sub.textContent=record.description
   image.alt=''
   b.title=record.name
   b.append(image,label,sub)
   b.onclick=()=>select(record,b)
   cards.add(image,record)
   return b
 }
 function savedCard({id,at,name}){
   const description=new Date(at).toLocaleDateString('zh-CN')
   return card({id,name,key:id+'-'+at,description,read:()=>request(id)})
 }
 function accept(doc,id='',basis){
   const active=current()
   if(id&&active.id===id&&active.dirty){
     dialog.close()
     return
   }
   beforeSwitch(()=>{
     dialog.close()
     finish({doc,id,basis})
   })
 }
 for(const b of el('catalogViews').children)b.onclick=()=>{if(chosen)view.frame(b.dataset.choice)}
 copy.onclick=()=>{if(chosen)accept(chosen.id?fork(chosen.doc):chosen.doc,'',chosen.doc)}
 edit.onclick=()=>{if(chosen?.id)accept(chosen.doc,chosen.id,chosen.basis)}
 // Editing a record's text never replaces the model on the workbench.
 details.onclick=()=>{
   if(!chosen)return
   editDetails(chosen,record=>{
     const saved=el('saved'),b=savedCard({...record,name:record.doc.name})
     if(!saved.children.length)saved.replaceChildren()
     saved.querySelector('[data-record="'+record.id+'"]')?.remove()
     saved.prepend(b)
     el('savedCount').textContent=saved.children.length
     for(const item of dialog.querySelectorAll('.studies button'))item.setAttribute('aria-pressed',String(item===b))
     chosen=record
     actions(record.id)
     el('role').textContent='本地角色   /   '+record.doc.values.years+' 岁'
     el('sitterName').textContent=record.doc.name
     el('sitterStory').textContent=storyExcerpt(record.doc.story)
     note.textContent='资料已保存。可继续编辑形象或修改故事。'
     b.scrollIntoView({block:'nearest'})
   })
 }
 el('new').onclick=()=>accept(initial(crypto.randomUUID()))
 el('import').onclick=()=>el('file').click()
 el('file').onchange=async e=>{
   const file=e.target.files[0],session=opening
   if(!file)return
   e.target.value=''
   try{
     if(file.size>maxFileBytes)throw Error(sizeMessage)
     const doc=validate(JSON.parse(await file.text()))
     if(dialog.open&&session===opening)accept(doc)
   }catch(error){note.textContent=error.message}
 }
 function finish(accepted){
   ++serial;++opening
   cards.stop()
   el('stage').prepend(canvas)
   view.resize()
   if(!accepted)view.apply(current().data).catch(e=>note.textContent=e.message)
   restore(!!accepted)
   if(accepted)use(accepted.doc,accepted.id,accepted.basis)
   chosen=restore=null
 }
 dialog.onclose=()=>{if(restore&&!dialog.open)finish()}
 return async function open(preview){
   if(restore)return
   const session=++opening
   restore=view.browse()
   el('builtin').replaceChildren()
   el('profiles').replaceChildren()
   el('saved').textContent='正在读取本地角色…'
   el('savedCount').textContent=''
   host.prepend(canvas)
   host.dataset.light=el('stage').dataset.light
   dialog.showModal()
   view.resize()
   el('collectionList').scrollTop=0
   for(const key of castKeys){
     const doc=study(key),role=castTitles[key]
     el('builtin').append(card({key,name:doc.name,role,description:role+' · '+doc.values.years+' 岁',read:()=>doc}))
   }
   for(const key of profileKeys){
     const doc=referenceStudy(key),role=profileTitles[key]
     el('profiles').append(card({key,name:doc.name,role,description:role,read:()=>doc}))
   }
   const first=profileKeys.includes(preview)?el('profiles').children[profileKeys.indexOf(preview)]:el('builtin').firstChild
   // Never offer the first preset's edit buttons while we are looking
   // up the active file. A manual choice supersedes the lookup.
   const activeId=!preview&&current().id
   const initialSelection=serial
   if(activeId)loading('正在读取当前角色…')
   else first.click()
   if(preview)first.scrollIntoView({block:'nearest'})
   try{
     const list=await request()
     if(opening!==session)return
     el('savedCount').textContent=list.length
     el('saved').replaceChildren()
     if(!list.length)el('saved').textContent='保存后的角色会出现在这里。'
     for(const record of list)el('saved').append(savedCard(record))
   }catch{if(opening===session)el('saved').textContent='未能读取本地角色，请重新打开角色库。'}
   if(opening===session&&activeId&&serial===initialSelection){
     const active=Array.from(el('saved').children).find(b=>b.dataset.record===activeId)??first
     active.click();active.scrollIntoView({block:'nearest'})
   }
 }
}
