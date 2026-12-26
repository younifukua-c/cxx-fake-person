import {msg} from '../languages.js'
import neighbours from '../stories/neighbours.json' with {type:'json'}

// A generated caller borrows a complete errand, but has a different name
// and ID. Match only the actual words in the save, including old letters.
const lines=new Map()
for(const person of neighbours){
  for(const field of ['job','request','reply']){
    const value=person[field]
    lines.set(value,lines.has(value)?null:'village.'+person.id+'.'+field)
  }
}
export function contactLine(text){
  const key=lines.get(text)
  return key?msg(key,text):text
}
export function contactName(name){
  const fixed=msg('house.contact.'+name,name)
  if(fixed!==name||name.length!==3)return fixed
  const keys=['surname','first','last']
  let pattern=msg('village.name')
  for(const [i,part] of keys.entries()){
    const key='village.'+part+'.'+name[i],word=msg(key)
    if(word===key)return name
    pattern=pattern.replace('{'+part+'}',()=>word)
  }
  return pattern
}

const calls=new Map([['我答应捎一份物资。','promise'],['我没能守约。','broken'],['我婉拒了。','decline']])
export function contactMemory(text){
  const phone=/^(.+?)来过电话。(.+)$/.exec(text)
  if(phone&&calls.has(phone[2]))return msg('village.'+calls.get(phone[2])).replace('{name}',()=>contactName(phone[1]))
  const parcel=/^我把给(.+?)的包裹放在谷棚，等早班邮车来取。$/.exec(text)
  if(parcel)return msg('village.packed').replace('{name}',()=>contactName(parcel[1]))
  const letter=/^(.+?)来信说，(.+)$/.exec(text)
  if(letter)return msg('village.letter').replace('{name}',()=>contactName(letter[1])).replace('{reply}',()=>contactLine(letter[2]))
}
