import {restoreWorld} from '../core/checkpoint.js'

export const slots=['auto','manual']
const ids=[...slots,'collection']
const format='Pineveil-v1'
const prefix='pineveil.v1.'
export const backupPrefix=prefix+'backup.'
const key=id=>prefix+id

// Only the two game slots and the collection can be transferred. Ignore
// unrelated data stored under this origin, including earlier backup files.
export function exportSaves(storage){
  const read=id=>JSON.parse(storage.getItem(key(id)))
  return {format,auto:read('auto'),manual:read('manual'),collection:read('collection')??[]}
}

export function parseTransfer(text){
  const data=JSON.parse(text,(name,value)=>{
    if(['__proto__','constructor','prototype'].includes(name)||/[<>]/u.test(name)||
      typeof value==='string'&&/[<>]/u.test(value))throw Error('Invalid value')
    return value
  })
  if(data?.format!==format||!Array.isArray(data.collection)||data.collection.some(v=>typeof v!=='string'))throw Error('Invalid file')
  for(const id of slots){
    const save=data[id]
    if(save==null)continue
    if(save.version!==1||!save.flags||!save.events||!save.people?.gu||!save.estate?.people?.zhou||
      !Number.isFinite(save.estate.seed)||!Number.isInteger(save.estate.day)||
      ![save.hero?.x,save.hero?.y,save.hero?.heading].every(Number.isFinite))throw Error('Invalid save')
    // Trial restoration never mutates the imported save or starts a game.
    restoreWorld(structuredClone(save))
  }
  return data
}

export function prepareTransfer(data,storage){
  return ids.filter(id=>data[id]&&(id!=='collection'||data[id].length)).map(id=>{
    const original=storage.getItem(key(id))
    return {id,original,value:data[id],conflict:id!=='collection'&&original!==null}
  })
}

// Re-check after the confirmation dialog. A separate browser tab might
// have saved the game since we previewed the transfer file.
export function importSaves(chosen,storage,confirmed=false){
  if(!chosen.length||chosen.some(item=>!ids.includes(item.id)||item.conflict&&!confirmed))return false
  if(chosen.some(item=>storage.getItem(key(item.id))!==item.original))return false
  const changed=[]
  try{
    if(chosen.some(item=>item.conflict)){
      const snapshot=JSON.stringify(exportSaves(storage))
      let stamp=Date.now()
      while(storage.getItem(backupPrefix+stamp)!==null)stamp++
      storage.setItem(backupPrefix+stamp,snapshot)
    }
    for(const item of chosen){
      const value=item.id==='collection'?[...new Set([...JSON.parse(item.original||'[]'),...item.value])]:item.value
      storage.setItem(key(item.id),JSON.stringify(value))
      changed.push(item)
    }
    return true
  }catch(error){
    for(const {id,original} of changed.reverse()){
      if(original===null)storage.removeItem(key(id))
      else storage.setItem(key(id),original)
    }
    throw error
  }
}
