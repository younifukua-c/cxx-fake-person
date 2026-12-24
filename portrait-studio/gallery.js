import {icon} from './icons.js'
import {hairs,matches} from './hairstyles.js'

export function gallery(choose){
 let page=0,tag='全部',rear=false,expanded=false
 const size=9,ids=Object.keys(hairs)
 const labels=['全部','短发','中长','卷发','束辫']
 function render(parent,selected,follow){
   if(follow&&!matches(selected,tag))tag='全部'
   const items=ids.filter(id=>matches(id,tag))
   const pages=Math.ceil(items.length/size)
   if(follow)page=Math.floor(items.indexOf(selected)/size)
   function paint(){
     const area=document.createElement('div')
     area.innerHTML='<div class="label"><h3>发型</h3><small>'+items.length+' 款</small></div><div class="filters"></div><div class="tiles"></div>'
     const [head,filters,tiles]=area.children
     function button(box,label,title,action,on=false){
       const b=document.createElement('button')
       b.innerHTML=label;b.title=title;b.setAttribute('aria-label',title)
       b.onclick=action;b.classList.toggle('on',on)
       box.append(b)
       return b
     }
     const flip=()=>{rear=!rear;paint()}
     button(head,rear?'看正面':'看背面','切换缩略图角度',flip,rear)
     if(pages>1){
       button(head,expanded?'收起':'展开','展开全部发型',()=>{expanded=!expanded;paint()})
       if(!expanded){
         button(head,icon('left'),'上一页',()=>{page=(page+pages-1)%pages;paint()})
         const n=document.createElement('span');n.textContent=(page+1)+' / '+pages;head.append(n)
         button(head,icon('right'),'下一页',()=>{page=(page+1)%pages;paint()})
       }
     }
     for(const label of labels)button(filters,label,label,()=>{tag=label;page=0;render(parent,selected,false)},tag===label)
     for(const id of expanded?items:items.slice(page*size,(page+1)*size)){
       const name=hairs[id]
       const b=button(tiles,'<img alt="" src="/thumb/'+id+(rear?'-back':'')+'.webp"><span>'+name+'</span>',name,()=>{
         page=Math.floor(items.indexOf(id)/size)
         choose('hair',id===selected?'none':id)
       },id===selected)
       b.dataset.id=id
       b.setAttribute('aria-pressed',String(id===selected))
       b.title=id.startsWith('Hair_')?'MetaHuman Groom · '+id+' · 本机曲线采样':name
       if(id===selected&&id!=='none')b.title+=' · 再点取消发型'
     }
     parent.replaceChildren(area)
   }
   paint()
 }
 return render
}
