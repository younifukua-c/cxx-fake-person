import registry from './stories/locales.json' with {type:'json'}

const fallback=registry.default
const entries=new Map(registry.languages.map(item=>[item.id,Object.freeze({...item,
  aliases:Object.freeze([...(item.aliases??[])]),sections:Object.freeze([...(item.sections??[])])
})]))
const names=new Map()
for(const {id,aliases=[]} of entries.values()){
  for(const name of [id,...aliases])names.set(name.toLowerCase(),id)
}
const packs=new Map(),loading=new Map()
let locale=fallback
let request=0

// Only registered filenames reach import(). Language packs are independent of game state.
async function readPack({id,sections=[]}){
  const read=async section=>(await import('./stories/'+section+'-'+id+'.json',{with:{type:'json'}})).default
  const [pack,...parts]=await Promise.all(['locale',...sections].map(read))
  return {...pack,messages:Object.assign({},pack.messages,...parts)}
}
const base=await readPack(entries.get(fallback))
packs.set(fallback,base)

export const currentLocale=()=>locale
export const currentDescriptor=()=>entries.get(locale)??{id:locale,name:locale}
export const availableLocales=()=>Array.from(entries.values())
// Journal entries keep a stable key and a readable fallback independent of the selected language.
export const messageLine=key=>({key,text:base.messages[key]??key})
// Older saves kept the displayed words only. Match a complete, unambiguous
// phrase from an already loaded pack. Never fetch extra languages at startup.
const oldLines=new WeakMap()
export function previousLine(text){
  for(const pack of packs.values()){
    if(!oldLines.has(pack)){
      const keys=new Map()
      for(const [key,line] of Object.entries(pack.messages||{})){
        if(!/^(?:book\.(?:news$|weather(?:\.|$)|food$|warmth$|shutDoor$|today\.|seen\.|answer\.)|self\.(?:question|answer)\.)/.test(key))continue
        keys.set(line,keys.has(line)?null:key)
      }
      oldLines.set(pack,keys)
    }
    const key=oldLines.get(pack).get(text)
    if(key)return msg(key,text)
  }
  return text
}
export function nextLocale(){
  const ids=Array.from(entries.keys())
  return ids[(ids.indexOf(locale)+1)%ids.length]
}

export function registerLocale(id,pack){
  if(!pack||typeof pack!=='object')throw Error('Invalid language pack '+id)
  if(pack.name&&!entries.has(id)){
    const key=String(id).toLowerCase()
    if(names.has(key)||typeof pack.name!=='string'||!pack.name.trim()||/[<>]/.test(pack.name))throw Error('Invalid locale '+id)
    entries.set(id,Object.freeze({id,name:pack.name}))
    names.set(key,id)
  }
  packs.set(id,pack)
}
export function registerPack(id,profileId,lines){
  const pack=packs.get(id)||{}
  registerLocale(id,{...pack,people:{...pack.people,[profileId]:lines}})
}
export function language(id){
  ++request
  locale=packs.has(id)?id:fallback
  return locale
}
export async function loadLanguage(value,{keepCurrent=false}={}){
  const ticket=++request
  const id=names.get(String(value).toLowerCase())??value
  if(!packs.has(id)){
    if(!entries.has(id))return keepCurrent?locale:language(fallback)
    if(!loading.has(id)){
      const pending=readPack(entries.get(id)).then(pack=>registerLocale(id,pack))
      loading.set(id,pending.finally(()=>loading.delete(id)))
    }
    try{
      await loading.get(id)
    }catch{
      if(ticket===request&&!keepCurrent)locale=fallback
      return locale
    }
  }
  if(ticket===request)locale=id
  return locale
}
export function msg(id,original){
  const value=packs.get(locale)?.messages?.[id]||base.messages[id]
  // Preserve an already spoken line in its original language, including
  // filled placeholders. For interface labels the registered copy wins.
  if(locale===fallback&&original!==undefined&&value?.includes('{')&&!String(original).includes('{'))return original
  return value||original||id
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
