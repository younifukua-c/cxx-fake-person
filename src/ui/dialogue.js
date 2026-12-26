import {caption,msg,promptFor,localize,previousLine} from '../languages.js'
import {recall} from './spoken.js'
import {btn,heading} from './controls.js'

const printed=(p,key,value)=>localize(p.profileId,key,msg('house.'+key+'.'+value,value))

export function displayName(p){
  const {asked}=p.memory.state
  return p.id==='gu'&&(asked.has('work')||asked.has('sign'))?printed(p,'title',p.title):msg('person.'+p.profileId,p.name)
}

export function papers(p){
  const {identity,documents}=p.profile
  const date=p.memory.history.find(item=>item.topic==='sign')?.date||documents.date
  const stamp=date.replace(/^(\d+) 年 (\d+) 月 (\d+) 日$/, (original,year,month,day)=>
    msg('house.date',original).replace('{year}',year).replace('{month}',month.padStart(2,'0')).replace('{day}',day.padStart(2,'0')))
  return {title:printed(p,'issuer',documents.issuer)+msg('pass'),text:printed(p,'title',identity.title)+'　'+identity.age+msg('age')+printed(p,'occupation',documents.occupation)+
    msg('booking')+stamp}
}

export function conversation(tab,p,hasKey,memories=[]){
  const {memory}=p
  const labels=t=>promptFor(p,t)
  const {state}=memory
  let contents=heading(displayName(p))
  if(tab==='notes'){
    // Keep everyday exchanges in the player's own memories. They must
    // never unlock scripted questions or change the visitor's patience.
    for(const entry of memories){
      if(entry.kind!=='received'||entry.about!==p.id||!entry.dialogue)continue
      const {question,answer,questionKey}=entry.dialogue
      const escape=text=>text.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
      const asked=questionKey?msg(questionKey,question):previousLine(question)
      const said=entry.lineKey?msg(entry.lineKey,answer):recall(answer)
      contents+='<p><small>'+escape(asked)+'</small><br>'+escape(said)+'</p>'
    }
  }
  if(tab==='notes')contents+=memory.history.slice().reverse().map(line=>
    '<p>'+(labels(line.topic)&&line.topic!=='hello'?'<small>'+labels(line.topic)+'</small><br>':'')+caption(p,line)+'</p>').join('')+btn('talk',msg('keepTalking'),'next')
  if(tab==='decide'){
    const done=state.asked.has('sign')
    contents+=msg('roomPrice')+(done?msg('signed'):msg('unsigned'))+'</p>'+
      (done?btn('admit',hasKey?msg('handKey'):msg('getKey')):btn('ask-sign',msg('signHere')))+
      btn('refuse',msg('refuse'))+btn('talk',msg('continueChat'),'next')
  }
  return contents
}
