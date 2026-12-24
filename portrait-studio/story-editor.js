import {icon} from './icons.js'
import {storyFormats} from './story.js'

const el=id=>document.getElementById(id)

// Keep the editor's undo stack and selection separate from the 3D controls.
export function savePanel(save){
 const dialog=el('savePanel'),name=el('rename'),expand=el('expandStory')
 const tools=el('storyTools'),icons=Quill.import('ui/icons')
 for(const button of tools.querySelectorAll('button')){
   button.setAttribute('aria-label',button.title.split(' ')[0])
   const format=button.className.slice(3)
   if(format)button.innerHTML=button.value?icons[format][button.value]:icons[format]
 }
 const editor=new Quill('#story',{
   placeholder:'他从哪里来？写下这个人物的经历、牵挂，或一个从未说出口的秘密……',
   formats:storyFormats,
   modules:{toolbar:tools,history:{userOnly:true},uploader:{mimetypes:[]}}
 })
 editor.root.setAttribute('role','textbox')
 editor.root.setAttribute('aria-multiline','true')
 editor.root.setAttribute('aria-labelledby','storyLabel')
 let originalName,originalText,saving=false,countTimer,write,afterSave
 const count=()=>{
   clearTimeout(countTimer)
   let total=0
   for(const char of editor.getText())if(!/\s/u.test(char))total++
   el('storyCount').textContent=total.toLocaleString('zh-CN')+' 字'
 }
 const review=show=>{
   el('discardStory').hidden=!show
   dialog.querySelector('footer').hidden=show
   if(show)el('resumeStory').focus()
 }
 editor.on('text-change',()=>{
   clearTimeout(countTimer)
   countTimer=setTimeout(count,150)
   if(!el('discardStory').hidden)review(false)
 })
 name.oninput=()=>review(false)
 el('storyUndo').onclick=()=>{editor.focus();editor.history.undo()}
 el('storyRedo').onclick=()=>{editor.focus();editor.history.redo()}
 function resize(wide){
   dialog.classList.toggle('expanded',wide)
   expand.setAttribute('aria-pressed',String(wide))
   expand.title=wide?'收起编辑区':'展开编辑区'
   expand.setAttribute('aria-label',expand.title)
   expand.innerHTML=icon(wide?'shrink':'expand')
 }
 expand.onclick=()=>{resize(!dialog.classList.contains('expanded'));editor.focus()}
 function cancel(){
   if(saving)return
   if(originalName!==name.value||originalText!==JSON.stringify(editor.getContents()))review(true)
   else dialog.close()
 }
 dialog.oncancel=e=>{e.preventDefault();cancel()}
 el('cancelSave').onclick=cancel
 el('discardChanges').onclick=()=>dialog.close()
 el('resumeStory').onclick=()=>{review(false);editor.focus()}
 async function submit(copy){
   if(saving||!el('discardStory').hidden)return
   const next={name:name.value.trim()||originalName,story:editor.getContents()}
   el('saveError').hidden=true
   const buttons=[...tools.querySelectorAll('button'),el('confirm'),el('duplicate'),el('cancelSave'),name]
   saving=true
   buttons.forEach(b=>b.disabled=true)
   editor.disable()
   try{
     const record=await write(copy,next)
     dialog.close()
     afterSave?.(record)
   }catch(error){
     el('saveError').textContent=error.message
     el('saveError').hidden=false
   }finally{
     saving=false
     buttons.forEach(b=>b.disabled=false)
     editor.enable()
   }
 }
 el('confirm').onclick=()=>submit(false)
 el('duplicate').onclick=()=>submit(true)
 dialog.onkeydown=e=>{
   if(e.isComposing)return
   if((e.target===name&&e.key==='Enter')||((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='s')){
     e.preventDefault();submit(false)
   }
 }
 return (title,story,canCopy,options={})=>{
   write=options.write??save
   afterSave=options.afterSave
   el('saveTitle').textContent=options.title??'保存角色'
   el('saveScope').textContent=options.scope??'保存在本机'
   el('confirm').lastChild.textContent=options.action??'保存'
   originalName=name.value=title
   el('duplicate').hidden=!canCopy
   el('saveError').hidden=true
   review(false);resize(false)
   editor.setContents(story??[],'silent')
   editor.history.clear()
   originalText=JSON.stringify(editor.getContents())
   count()
   dialog.showModal()
   editor.root.scrollTop=0
   name.select()
 }
}
