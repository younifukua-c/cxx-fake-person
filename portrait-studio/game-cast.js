import {inspectionPerson as original} from '/src/render/inspection-person.js?base'
import {castKeys,study} from './portraits.js'

// The caller owns identity, evidence and the pose inputs, including the
// extra digit. Keep a studio document entirely out of the campaign state.
export async function inspectionPerson(id,amber){
 if(!castKeys.includes(id))return original(id,amber)
 const preview=location.pathname==='/play'
 const query=new URLSearchParams(location.search)
 const key=preview&&id===(query.get('inspect')||'gu')&&query.get('portrait')
 const custom=key?await import('./preview.js'):null
 const data=custom?await custom.previewStudy(key):study(id)
 try{
   if(!preview){
     const check=await fetch('/cast/'+data.parts.hair+'.json')
     if(!check.ok||!(await check.json()).ready)return original(id,amber)
   }
   const {portrait}=await import('./model.js')
   const resident=id!=='gu'
   const person=await portrait(!resident&&amber,false,resident)
   await person.apply(data)
   const v=data.values
   const actor={...person,origin:person.origins[id],study:id,
     eyeOffset:.60*v.legs+.38*v.torso+.13*v.neckY}
   custom?.markPreview(key,actor,data)
   return actor
 }catch(error){
   if(custom)throw error
   console.warn('造型资源未能装配，改用原观察模型',id,error)
   return original(id,amber)
 }
}
