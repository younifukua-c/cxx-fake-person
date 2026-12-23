import {initial,validate} from './schema.js'
import {study,castKeys,castTitles,fork} from './portraits.js'
import {storyExcerpt,maxFileBytes,sizeMessage} from './story.js'
import {createView} from './view.js'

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

export function characterLibrary(view,request,current,use){
 const dialog=el('files'),canvas=el('portrait'),host=el('sitter')
 const cards=thumbnails(el('collectionList'))
 let serial=0,restore,chosen,opening=0
 const note=el('forkNote'),edit=el('editRecord'),copy=el('fork'),busy=el('catalogBusy')
 function loading(text){
   busy.textContent=text;busy.hidden=!text
   edit.disabled=copy.disabled=!!text
 }
 async function select(record,button){
   const version=++serial
   chosen=null
   edit.hidden=!record.id
   for(const b of dialog.querySelectorAll('.studies button'))b.setAttribute('aria-pressed',String(button===b))
   loading('正在准备人物…')
   el('sitterName').textContent=record.name
   el('role').textContent=el('sitterStory').textContent=''
   try{
     const doc=validate(await record.read(),record.id)
     if(serial!==version)return
     const {story,...appearance}=doc
     await view.apply(appearance)
     if(serial!==version)return
     view.frame('study',true);view.draw()
     el('role').textContent=(record.role||'本地角色')+'   /   '+doc.values.years+' 岁'
     el('sitterStory').textContent=storyExcerpt(story)
     note.textContent='继承整套造型、配饰和故事，另开一份草稿。'
     chosen={doc,id:record.id}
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
 function accept(doc,id='',inherit=true){
   dialog.close()
   finish({doc,id,inherit})
 }
 for(const b of el('catalogViews').children)b.onclick=()=>{if(chosen)view.frame(b.dataset.choice)}
 copy.onclick=()=>{if(chosen)accept(chosen.id?fork(chosen.doc):chosen.doc)}
 edit.onclick=()=>{if(chosen?.id)accept(chosen.doc,chosen.id)}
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
   if(!accepted)view.apply(current()).catch(e=>note.textContent=e.message)
   restore(!!accepted)
   if(accepted)use(accepted.doc,accepted.id,accepted.inherit)
   chosen=restore=null
 }
 dialog.onclose=()=>{if(restore&&!dialog.open)finish()}
 return async function open(){
   if(restore)return
   const session=++opening
   restore=view.browse()
   el('builtin').replaceChildren()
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
   el('builtin').firstChild.click()
   try{
     const list=await request()
     if(opening!==session)return
     el('savedCount').textContent=list.length
     el('saved').replaceChildren()
     if(!list.length)el('saved').textContent='保存后的角色会出现在这里。'
     for(const {id,at,name} of list){
       const description=new Date(at).toLocaleDateString('zh-CN')
       el('saved').append(card({id,name,key:id+'-'+at,description,read:()=>request(id)}))
     }
   }catch{if(opening===session)el('saved').textContent='未能读取本地角色，请重新打开角色库。'}
 }
}
