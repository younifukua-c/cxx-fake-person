import night from '../stories/night.json' with {type:'json'}

export {night}
export const profiles={}
const idPattern=/^[a-zA-Z][a-zA-Z0-9_-]*$/
const keys=[...new Set(Object.values(night.cast).flat())]
for(const id of keys){
  if(!idPattern.test(id))throw Error('剧本文件名有误 '+id)
  const {default:profile}=await import('../stories/'+id+'.json',{with:{type:'json'}})
  profiles[id]=profile
}
