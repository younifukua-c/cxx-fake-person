import * as T from '/three/three.module.js'
import {channels} from './detail-data.js'

export const pixelLabel=texture=>texture.image.width/1024+'K'
export function skinMaps(face,srmf){
 const mat=face.material,base={color:mat.map,normal:mat.normalMap,srmf}
 const materialMap={value:srmf}
 const loader=new T.TextureLoader()
 const current={...base},ids={},pending={}
 const publish=()=>face.dispatchEvent({type:'skin-maps',maps:current,pending:Object.keys(pending)})
 face.userData.skinSizes=()=>Object.fromEntries(Object.entries(current).map(([k,t])=>[k,pixelLabel(t)]))
 function set(key,id,t){
   if(current[key]!==base[key])current[key].dispose()
   current[key]=t;ids[key]=id
   if(key==='srmf')materialMap.value=t
   else mat[key==='color'?'map':'normalMap']=t
 }
 async function change(key,id){
   const job=pending[key]
   if(job&&job.id===id)return job.wait
   if(job)delete pending[key]
   if(ids[key]===id){if(job)publish();return}
   if(!id){set(key,id,base[key]);publish();return}
   const request={id}
   pending[key]=request
   publish()
   request.wait=loader.loadAsync('/skin-source/'+(id==='dcc'?key:id)).then(t=>{
     if(pending[key]!==request){t.dispose();return}
     const {width,height}=t.image
     if(width!==height||![2048,4096,8192].includes(width)){t.dispose();throw Error('尺寸')}
     t.colorSpace=base[key].colorSpace;t.anisotropy=8
     set(key,id,t)
   }).catch(()=>{
     if(pending[key]!==request)return
     set(key,undefined,base[key])
     throw Error(channels[key]+'图缺失或格式不匹配，已显示内置贴图')
   }).finally(()=>{if(pending[key]===request){delete pending[key];publish()}})
   return request.wait
 }
 mat.addEventListener('dispose',()=>{
   for(const k of Object.keys(current)){
     delete pending[k]
     if(current[k]!==base[k])current[k].dispose()
   }
   srmf.dispose()
 })
 return {materialMap,load:maps=>Promise.all(Object.keys(base).map(k=>change(k,maps?.[k])))}
}
