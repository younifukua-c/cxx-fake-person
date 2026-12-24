import {caption,msg,promptFor,localize} from '../languages.js'
import {btn,heading} from './controls.js'

export function displayName(p){
  const {asked}=p.memory.state
  return p.id==='gu'&&(asked.has('work')||asked.has('sign'))?localize(p.profileId,'title',p.title):msg('person.'+p.profileId,p.name)
}

export function papers(p){
  const {identity,documents}=p.profile
  const date=p.memory.history.find(item=>item.topic==='sign')?.date||documents.date
  return {title:localize(p.profileId,'issuer',documents.issuer)+msg('pass'),text:localize(p.profileId,'title',identity.title)+'　'+identity.age+msg('age')+localize(p.profileId,'occupation',documents.occupation)+
    msg('booking')+date}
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
      const {question,answer}=entry.dialogue
      const escape=text=>text.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
      contents+='<p><small>'+escape(question)+'</small><br>'+escape(answer)+'</p>'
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
