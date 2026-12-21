import chinese from './stories/locale-zh-CN.json' with {type:'json'}

const fallback='zh-CN'
const packs=new Map([[fallback,chinese]])
let locale=fallback

export function registerLocale(id,pack){
  if(!pack||typeof pack!=='object')throw Error('Invalid language pack '+id)
  packs.set(id,pack)
}
export function registerPack(id,profileId,lines){
  const pack=packs.get(id)||{}
  registerLocale(id,{...pack,people:{...pack.people,[profileId]:lines}})
}
export function language(id){
  locale=packs.has(id)?id:fallback
  return locale
}
export async function loadLanguage(id){
  if(!id||!/^[a-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/.test(id))return language(fallback)
  if(!packs.has(id)){
    try{
      const pack=await import('./stories/locale-'+id+'.json',{with:{type:'json'}})
      registerLocale(id,pack.default)
    }catch{return language(fallback)}
  }
  return language(id)
}
export function msg(id,original){
  return packs.get(locale)?.messages?.[id]||chinese.messages[id]||original||id
}
export function assetFor(id){
  const asset=packs.get(locale)?.assets?.[id]
  return asset&&/^[\w-]+$/.test(asset)?asset:id
}
export function localize(profileId,key,original){
  return packs.get(locale)?.people?.[profileId]?.[key]||original
}
export function promptFor(p,topic){
  return localize(p.profileId,'prompt.'+topic,p.profile.dialogue[topic]?.prompt||'')
}
export function caption(person,answer){
  const text=localize(person.profileId,answer.key,answer.text)
  if(!person.effect.stutter)return text
  return text.replace(/^(\p{L})/u,'$1……$1')
}
