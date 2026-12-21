const prefix='pineveil.v1.'
function read(id){
  try{return JSON.parse(localStorage.getItem(prefix+id))}catch{return null}
}
function write(id,value){
  try{localStorage.setItem(prefix+id,JSON.stringify(value));return true}catch{return false}
}
export function loadSlot(id){
  const data=read(id)
  return data?.version===1&&data.estate?.people?.zhou&&data.people?.gu&&data.events&&data.hero?data:null
}
export function saveSlot(id,data){return write(id,data)}
export function collection(){
  const saved=read('collection')
  return new Set(['prologue','ratio',...Array.isArray(saved)?saved:[]])
}
export function remember(s){
  const all=collection()
  for(const key of s.discoveries)all.add(key)
  return write('collection',[...all])
}
