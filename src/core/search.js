import search from '../stories/search.json' with {type:'json'}

const {items,evidence}=search

// The kit belongs to this character. Sharing a jacket model cannot give a
// different character a daughter, a phone or the same dialogue.
export function belongings(profile,part){
  const id=profile.appearance.search?.[part]
  if(!Object.hasOwn(items,id))return
  return {id,...items[id]}
}
export function pocketContents(person,part,x,y){
  const kit=belongings(person.profile,part)
  const area=kit?.areas.find(([l,t,r,b])=>x>=l&&y>=t&&x<=r&&y<=b)
  if(!area)return
  const id=area[4],found=evidence[id]
  if(!found||!person.profile.facts.includes(found.fact))return {id:'empty'}
  return {id,tile:found.tile,topic:found.topic}
}
export function searchPocket(person,part,x,y){
  const item=pocketContents(person,part,x,y)
  if(item?.topic)person.memory.notice(item.topic)
  return item
}
