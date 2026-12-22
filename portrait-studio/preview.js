import {portrait} from './model.js'
import {inspectionPerson as original} from '/src/render/inspection-person.js?base'

export async function inspectionPerson(id,amber){
 if(id!=='gu')return original(id,amber)
 const key=new URLSearchParams(location.search).get('portrait')
 if(!key)return original(id,amber)
 const response=await fetch('/characters/'+key)
 if(!response.ok)throw Error('找不到这份造型')
 const model=await portrait(amber)
 await model.apply(await response.json())
 document.body.dataset.portrait=key
 return model
}
