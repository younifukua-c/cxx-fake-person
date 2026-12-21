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

export function conversation(tab,p,hasKey,visitTopics){
  const {memory,profile}=p
  const labels=t=>promptFor(p,t)
  const {state}=memory
  const item=t=>btn('ask-'+t,labels(t),state.asked.has(t)?'used':'')
  let contents=heading(displayName(p))
  if(tab==='talk'&&visitTopics){
    contents+=visitTopics.map(item).join('')+btn('notes',msg('notes'))
  }else if(tab==='talk'&&p.id!=='gu'){
    contents+=memory.topics().map(item).join('')+btn('notes',msg('notes'))
  }else if(tab==='talk'){
    const questions=memory.topics()
    const main=profile.opening.slice(0,4)
    const leads=questions.filter(t=>!main.includes(t))
    const pick=[...leads.slice(0,3),...main.filter(t=>questions.includes(t))]
    contents+=pick.map(item).join('')+btn('more',msg('more'),'next')+btn('notes',msg('notes'))
  }
  if(tab==='more')contents+=memory.topics().map(item).join('')+btn('talk',msg('chat'),'next')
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

export function followUps(p,topics){
  const item=topic=>btn('ask-'+topic,promptFor(p,topic))
  return heading(displayName(p))+topics.map(item).join('')+btn('talk',msg('askMore'),'next')
}
