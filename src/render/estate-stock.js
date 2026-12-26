// The menu can fetch the binary data without building a second scene. Let
// the browser drain the response while the main thread builds the house.
const directory='/art/estate/'
const pending=new Map()

async function readModel(url){
  const response=await fetch(url,{priority:'low'})
  return response.ok?response.arrayBuffer():null
}

export function preloadLivestock(){
  for(const id of ['dairy','farm-hen','mallard-duck']){
    if(!pending.has(id))pending.set(id,readModel(directory+id+'.glb').catch(()=>null))
  }
}

export function loadLivestock(loader,id,attach){
  const url=directory+id+'.glb'
  const data=pending.get(id)
  // Standalone export and a second estate use the loader's own lifecycle.
  if(!data)return loader.load(url,attach)
  pending.delete(id)
  const {manager}=loader
  manager.itemStart(url)
  const parse=bytes=>bytes?loader.parseAsync(bytes,directory):null
  // Keep the loading barrier up until the model is attached. A failed
  // prefetch hands the request back to the regular loader before release.
  return data.then(parse).catch(()=>null).then(model=>{
    if(model)attach(model)
    else loader.load(url,attach)
  }).finally(()=>manager.itemEnd(url))
}
