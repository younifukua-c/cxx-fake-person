import {msg,previousLine} from '../languages.js'
import {contactMemory} from './contact-words.js'

const term=value=>msg('house.'+value,value)
export function spoken(text){
  const call=/^(.+)好了，来吃(.+)！$/.exec(text)
  if(call)return msg('house.mealReady',text).replace('{dish}',msg('heat.'+call[1],call[1])).replace('{meal}',term(call[2]))
  const hot=/^开饭喽，(.+)趁热吃！$/.exec(text)
  if(hot)return msg('house.eatHot',text).replace('{dish}',msg('heat.'+hot[1],hot[1]))
  const served=/^都来吃(.+)吧，菜齐了！$/.exec(text)
  if(served)return msg('house.served',text).replace('{meal}',term(served[1]))
  const relay=/^快回来吃(.+)，(.+)上桌了！$/.exec(text)
  if(relay)return msg('house.relay',text).replace('{dish}',msg('heat.'+relay[2],relay[2])).replace('{meal}',term(relay[1]))
  const pledge=/^再见面时，(.+?)会(.+)。$/.exec(text)
  if(pledge)return msg('house.agreed',text).replace('{who}',term(pledge[1])).replace('{signal}',term(pledge[2]))
  return msg('house.said.'+text,text)
}

// Reformat only known journal entries. A hidden speaker stays anonymous.
// Never look up a subject's current profile to fill in a past observation.
export function recall(text,key){
  const call=contactMemory(text)
  if(call)return call
  const quote=line=>key?msg(key,line):previousLine(spoken(line))
  const single=spoken(text)
  if(single!==text)return single
  const heard=/^听到(.+?)说「(.+)」$/.exec(text)
  if(heard)return msg('house.overheard',text).replace('{who}',term(heard[1])).replace('{line}',()=>spoken(heard[2]))
  const incoming=/^(.+?)(回答我|主动找我说过)「(.+)」$/.exec(text)
  if(incoming)return msg('house.quote.'+incoming[2],text).replace('{who}',term(incoming[1])).replace('{line}',()=>quote(incoming[3]))
  const outgoing=/^(我回答了|我找过)(.+?)，说的是「(.+)」$/.exec(text)
  if(outgoing)return msg('house.quote.'+outgoing[1],text).replace('{who}',term(outgoing[2])).replace('{line}',()=>quote(outgoing[3]))
  if(text.startsWith('听到'))return msg('house.heard',text).replace('{line}',()=>spoken(text.slice(2)))
  const check=/^(.+?)做了约定动作。(.+)$/.exec(text)
  if(check){
    const self=check[1].startsWith('我向')
    const who=term(self?check[1].slice(2):check[1])
    return msg(self?'house.checkSelf':'house.check',text).replace('{who}',who).replace('{result}',term(check[2]))
  }
  const help=/^(.+?)帮(.+?)洗碗。$/.exec(text)
  if(help)return msg('house.dishes',text).replace('{who}',term(help[1])).replace('{cook}',term(help[2]))
  const chat=/^(.+?)主动找(.+?)聊天。$/.exec(text)
  if(chat)return msg('house.chat',text).replace('{who}',term(chat[1])).replace('{other}',term(chat[2]))
  for(let i=1;i<=4&&i<text.length;i++){
    const line=msg('house.fact.'+text.slice(i),text)
    if(line!==text)return line.replace('{who}',term(text.slice(0,i)))
  }
  return previousLine(text)
}
