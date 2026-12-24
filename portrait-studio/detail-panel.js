import * as T from '/three/three.module.js'
import {tools,emptyLayer,restoreLayer,strokeLimit,pointLimit,isHair} from './detail-data.js'
import {mapPanel} from './map-panel.js'

export function detailPanel(view,apply,commit,message){
 const canvas=document.getElementById('portrait'),face=view.actor.face
 const maps=mapPanel(face,canvas,apply,commit,message)
 const ring=document.createElement('div')
 ring.className='dab-ring';ring.hidden=true;document.body.append(ring)
 const hint=document.querySelector('#stage .hint'),original=hint.textContent
 const ray=new T.Raycaster(),ndc=new T.Vector2(),point=new T.Vector3()
 const attrs=face.geometry.attributes.rest
 const presets=structuredClone(tools)
 let current,kind='',mirror=false,stroke,box,mode,gesture,layer,steps,hover
 const sync=()=>{
   const count=current?.details?.strokes.filter(s=>isHair(s.kind)===(mode==='hair')).length??0
   box.querySelector('[data-count]').textContent=count+' 笔'
   box.querySelector('[data-clear]').disabled=!count&&(!current?.details?.pattern||mode==='hair')
   for(const b of box.querySelectorAll('[data-dab]'))b.setAttribute('aria-pressed',String(kind===b.dataset.dab))
   box.querySelector('.brush-settings').hidden=!kind
   if(kind){
     const [,radius,power]=presets[kind]
     box.querySelector('#dab-radius').value=radius
     box.querySelector('#dab-power').value=power
     box.querySelector('[data-size]').textContent=radius.toFixed(1)+' mm'
     box.querySelector('[data-intensity]').textContent=power+'%'
     box.querySelector('#dab-mirror').checked=mirror
   }
   hint.textContent=kind?'左键绘制　 /　 Alt + 拖动环绕　 /　 Esc 退出画笔':original
   canvas.classList.toggle('painting',!!kind)
   ring.hidden=true
   ring.classList.remove('off')
 }
 const allowed=e=>kind&&!e.altKey&&!e.shiftKey&&!canvas.closest('dialog')&&!document.querySelector('dialog[open]')
 function pick(e){
   const b=canvas.getBoundingClientRect()
   ndc.set((e.clientX-b.left)*2/b.width-1,1-(e.clientY-b.top)*2/b.height)
   ray.setFromCamera(ndc,view.camera)
   const hit=ray.intersectObject(face,false)[0]
   if(!hit)return
   const {a,b:j,c}=hit.face,{x,y,z}=hit.barycoord
   T.Triangle.getInterpolatedAttribute(attrs,a,j,c,hit.barycoord,point)
   const u=Math.abs(point.x),h=point.y
   if(!Number.isFinite(x+y+z)||point.z<4||h< -48||h>155||Math.abs(Math.atan2(point.x,point.z+18))*84>=127)return
   if(isHair(kind)&&(point.z<15||h>Math.max(29,.8*u-8)||Math.hypot(u/26,(h-6)/8)<.94))return
   return point.toArray().map(n=>Math.round(n*100)/100)
 }
 function dab(e){
   const p=pick(e)
   if(!p)return false
   const last=stroke.points.at(-1)
   if(last){
     const dist=Math.hypot(...p.map((v,i)=>v-last[i]))
     const spacing=stroke.radius*(kind==='dust'?.79:isHair(kind)||kind==='wipe'?.36:2.1)
     if(dist<spacing)return true
     const count=dist<38&&spacing<stroke.radius?Math.ceil(dist/spacing):1
     if(steps+count>pointLimit)return true
     for(let j=1;j<count;j++)stroke.points.push(p.map((v,i)=>Math.round(100*T.MathUtils.lerp(last[i],v,j/count))/100))
     steps+=count-1
   }
   steps++;stroke.points.push(p);return true
 }
 function finish(){
   if(!stroke)return
   gesture=null;stroke=null;commit();sync()
 }
 canvas.addEventListener('pointerdown',e=>{
   if(!allowed(e)||e.button!==0||!e.isPrimary)return
   e.stopImmediatePropagation();e.preventDefault()
   layer=current.details??emptyLayer()
   steps=layer.strokes.reduce((sum,s)=>sum+s.points.length,0)
   if(layer.strokes.length>=strokeLimit||steps>=pointLimit){message('笔触已满，请先清理局部图层');return}
   const [,radius,power]=presets[kind]
   stroke={kind,radius,power,mirror,points:[]}
   if(!dab(e)){
     stroke=null;message(isHair(kind)?'请在上唇、下巴或两颊的胡须区落笔':'请在面部皮肤上落笔');return
   }
   gesture=e.pointerId;canvas.setPointerCapture(gesture)
   layer.strokes.push(stroke);current.details=layer;apply()
 },true)
 canvas.addEventListener('pointermove',e=>{
   ring.hidden=!allowed(e)
   if(!ring.hidden){
     const scale=face.getWorldScale(point).y
     const size=presets[kind][1]*scale*canvas.clientHeight/
       (Math.tan(view.camera.fov*Math.PI/360)*view.camera.position.distanceTo(face.getWorldPosition(point)))
     Object.assign(ring.style,{width:size+'px',height:size+'px',left:e.clientX+'px',top:e.clientY+'px'})
     cancelAnimationFrame(hover)
     hover=requestAnimationFrame(()=>{
       if(!ring.hidden)ring.classList.toggle('off',!pick(e))
     })
   }
   if(gesture!==e.pointerId)return
   e.stopImmediatePropagation()
   if(dab(e))apply()
 },true)
 for(const name of ['pointerup','pointercancel','lostpointercapture'])
   canvas.addEventListener(name,e=>{if(gesture===e.pointerId)finish()},true)
 canvas.addEventListener('pointerleave',()=>{ring.hidden=true})
 canvas.addEventListener('dblclick',e=>{if(allowed(e))e.stopImmediatePropagation()},true)
 window.addEventListener('keydown',e=>{if(kind&&e.key==='Escape'){finish();kind='';sync()}})
 return (root,data,next,basis)=>{
   const cleared=next==='hair'&&data.parts.beard==='clean'&&!data.details?.strokes.some(s=>isHair(s.kind))
   if(next!==mode||!next||cleared){kind='';ring.hidden=true;hint.textContent=original;canvas.classList.remove('painting')}
   mode=next;current=data
   if(!mode)return
   const hair=mode==='hair'
   box=document.createElement('section');box.className='paint-panel'
   box.innerHTML=`<div class="label"><h3>${hair?'手绘胡须':'局部点绘'}</h3><small data-count></small>
     ${hair?'':'<button id="scatter" title="变更雀斑、痘坑和麻子预设的位置，保留手绘笔触">重排散斑</button>'}
     <button data-revert>还原本层</button><button data-clear>清空本层</button></div><div class="brushes"></div>
     <div class="brush-settings">
       <label>半径<input type="range" min=".5" max="22" step=".1" id="dab-radius"><output data-size></output></label>
       <label>力度<input type="range" min="1" max="100" id="dab-power"><output data-intensity></output></label>
       <label><input type="checkbox" id="dab-mirror">左右镜像 <small>点或拖动绘制 · Ctrl + Z 撤销</small></label>
     </div>`
   for(const id of ['',...Object.keys(tools).filter(key=>isHair(key)===hair)]){
     const button=document.createElement('button')
     button.textContent=id?tools[id][0]:'环绕';button.dataset.dab=id
     button.onclick=()=>{
       if(!kind&&id)view.frame(hair?'beard':'portraitDetail')
       kind=kind===id?'':id;sync()
     }
     box.querySelector('.brushes').append(button)
   }
   box.querySelector('#dab-radius').oninput=e=>{presets[kind][1]=+e.target.value;sync()}
   box.querySelector('#dab-power').oninput=e=>{presets[kind][2]=+e.target.value;sync()}
   box.querySelector('#dab-mirror').onchange=e=>{mirror=e.target.checked}
   function layerFrom(source){
     try{restoreLayer(data,source,hair)}catch(e){message(e.message);return}
     kind='';commit();apply();sync()
   }
   box.querySelector('[data-clear]').onclick=()=>layerFrom()
   box.querySelector('[data-revert]').onclick=()=>layerFrom(basis)
   if(!hair)box.querySelector('#scatter').onclick=()=>{
     const layer=data.details??=emptyLayer()
     layer.pattern=layer.pattern%65535+1
     commit();apply();sync()
   }
   root.append(box);sync()
   if(!hair)maps(root,data)
 }
}
