import {channels} from './detail-data.js'

async function upload(file,limit){
 if(file.size>288*1024*1024)throw Error('文件过大')
 const header=new DataView(await file.slice(0,26).arrayBuffer())
 if(header.byteLength<26||header.getUint32(0)!==0x89504e47)throw Error('请选择 PNG 图片')
 const n=header.getUint32(16)
 if(![2048,4096,8192].includes(n)||n!==header.getUint32(20)||header.getUint8(24)!==8||![2,6].includes(header.getUint8(25)))throw Error('需要 2K、4K 或 8K 正方形 RGB / RGBA 8 位 PNG')
 if(n>limit)throw Error('当前显卡无法载入此尺寸')
 const bitmap=await createImageBitmap(file)
 bitmap.close()
 const response=await fetch('/skin-source/add',{method:'POST',headers:{'Content-Type':'image/png'},body:file})
 if(!response.ok)throw Error('未能写入 E 盘本机贴图库，请检查 PNG 文件和本地服务')
 return (await response.json()).hash
}
export function mapPanel(face,canvas,apply,commit,message){
 const spec=document.querySelector('#stage .spec')
 const gl=canvas.getContext('webgl2'),limit=gl.getParameter(gl.MAX_TEXTURE_SIZE)
 let box,waiting=[]
 function refresh(){
   const sizes=face.userData.skinSizes(),list=Object.values(sizes)
   spec.lastChild.textContent=' WEBGL　·　'+(waiting.length?'载入中':new Set(list).size===1?list[0]+' SKIN':list.join(' / '))
   if(!box)return
   for(const [key,size] of Object.entries(sizes))box.querySelector('[data-size-for='+key+']').textContent=waiting.includes(key)?'…':size
 }
 face.addEventListener('skin-maps',e=>{waiting=e.pending;refresh()})
 refresh()
 return (root,data)=>{
   const panel=document.createElement('details')
   panel.className='map-library';panel.open=!!box?.open
   box=panel
   panel.innerHTML='<summary>面部贴图　<small>按通道替换 · 最高 8K</small></summary>'
   for(const [key,title] of Object.entries(channels)){
     const row=document.createElement('div')
     row.innerHTML='<span>'+title+'</span><small data-size-for="'+key+'"></small>'
     const file=document.createElement('input')
     file.type='file';file.accept='image/png';file.hidden=true;file.dataset.map=key
     function set(id){
       const maps={...data.maps}
       if(id)maps[key]=id
       else delete maps[key]
       if(Object.keys(maps).length)data.maps=maps
       else delete data.maps
       for(const b of row.querySelectorAll('button'))b.classList.toggle('on',b.dataset.source===choice())
       commit();apply()
     }
     const choice=()=>!data.maps?.[key]?'stock':data.maps[key]==='dcc'?'dcc':'local'
     file.onchange=async()=>{
       const source=file.files[0];file.value=''
       if(!source)return
       try{
         const id=await upload(source,limit)
         if(row.isConnected)set(id)
       }catch(e){message(e.message)}
     }
     row.append(file)
     for(const [id,text] of [['stock','内置'],['dcc','DCC'],['local','导入']]){
       const b=document.createElement('button')
       b.textContent=text;b.dataset.source=id;b.dataset.channel=key
       b.classList.toggle('on',choice()===id)
       b.onclick=()=>id==='local'?file.click():set(id==='dcc'?id:undefined)
       row.append(b)
     }
     panel.append(row)
   }
   panel.insertAdjacentHTML('beforeend','<p>使用同一脸部 UV 的 8 位 PNG，支持 2048、4096 或 8192 方图。底色用 sRGB，法线用 DirectX。导入图只保存在本机 E 盘，导出的角色 JSON 仅引用贴图编号。</p>')
   root.append(panel);refresh()
 }
}
