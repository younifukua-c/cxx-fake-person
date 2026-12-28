import {residentAttention} from '../core/resident-attention.js'
import {chat,voiceMode} from '../core/recollections.js'
import {briefRemark,socialBeat} from '../core/conversation.js'
import {socialEffect} from '../core/relationships.js'
import {showBook,questionKey,word} from './question-book.js'
import {endTalk} from '../core/small-talk.js'
import {learn,lookAt} from './findings.js'
import {toast} from './paper.js'
import {fx} from '../ambience.js'
import {W} from '../render/lens.js'
import {caption,messageLine,msg} from '../languages.js'
import {btn} from './controls.js'
import {conversation,displayName,papers} from './dialogue.js'

export function visitorDialogue(world,run,focus,panels,{camp,life,approach,question,gesture,showPhone}){
  const actor=world.player,scene=world.people.gu.person.memory
  const {note,hidePanel,clearLine,subtitle}=panels
  const notice=run&&residentAttention(run,actor.person)
  const person=()=>focus.person
  const memory=()=>person().memory
  function showLine(data){
    if(!data)return
    const {topic}=data,{subject}=focus
    world.events.apply(data.effects,subject)
    if(run){learn(run,person(),topic);camp.save()}
    panels.speak(caption(person(),data),displayName(person()),{duration:topic==='contact'?7:6,person:person()})
    person().attention=Math.max(6,person().attention)
    if(topic==='sign'){
      fx('page')
      const doc=papers(world.people.gu.person)
      const show=()=>note(doc.title,doc.text,(person().profile.dialogue.date?btn('ask-date',msg('askDate')):'')+btn('decide',msg('decideLodging')))
      gesture('write',2.5,show)
    }else if(data.gesture==='phone')showPhone()
    if(topic==='leave'){panels.departing();hidePanel();if(subject!=='gu')world.people[subject].resume()}
  }
  function ask(t){
    const {subject}=focus
    if(scene.state.over&&!focus.left)return
    hidePanel()

    world.people[subject].attend(actor.person,6)
    const repeated=memory().state.asked.has(t)
    const data=memory().say(t)
    if(run&&data&&repeated)socialEffect(run,actor.person,person(),'repeat')
    if(run&&data&&run.people[subject].home)chat(run,person(),actor.person,caption(person(),data),true)
    if(data)showLine(data)
  }
  function talkMenu(tab='talk',follow){
    const {view,rounds}=focus
    const frame=focus.frame()
    const p=person(),floor=(p.zone==='hall'?frame.hall:frame.yard)??frame
    const x=(floor.x+p.x*floor.scale)*100/W
    panels.openBook(tab,{x,left:view==='room'&&x>50},choices=>{
      if(tab==='talk'||tab==='actions'||follow){
        return showBook(choices,run,actor.person,p,{room:view==='room',actions:tab==='actions',
          visit:view==='patrol'?rounds.topics():null,follow},focus.photoFor(p))
      }
      choices.innerHTML=conversation(tab,p,focus.hasKey,run?.life?.memories[actor.person.id])
      choices.hidden=false
      choices.scrollTop=0
    })
  }
  function awaken(){
    if(memory().state.started)return
    memory().state.started=true
    showLine(memory().say('hello',true))
  }
  function respondTo(row){
    const {view}=focus
    const p=person(),hero=actor.person
    if(view==='room')clearLine()
    const brief=view==='room'&&life&&run?.people[p.id]?.home&&briefRemark(row)
    function reply(){
      if(row.id==='question'){question();return}
      if(row.topic){ask(row.topic);return}
      if(row.id.startsWith('life-')){life.command(row.id.slice(5),p);return}
      const answer=socialBeat(run,hero,p,row)
      if(!answer)return toast(word('busy'))
      const key=answer.startsWith('weather.')?answer:'answer.'+answer
      const text=word(key)
      const question=messageLine(questionKey(row)),response=messageLine('book.'+key)
      if(brief)return life.reply(p,question,response)
      if(run){
        chat(run,hero,p,question)
        chat(run,p,hero,response,true)
        camp.save()
      }
      panels.speak(text,displayName(p),{duration:5,voice:2.3,person:p})
    }
    if(brief){
      if(!life.free()||p.serving||p.exchange&&p.exchange!==hero.exchange)return toast(word('busy'))
      if(voiceMode(run,hero,p)){
        // A passing word doesn't cancel a walk, turn a cook away from the
        // stove or make a seated family member get up.
        endTalk(world,hero)
        return reply()
      }
    }
    approach(reply,brief)
  }
  function offer(topics){
    if(!topics.length)return false
    talkMenu('object',topics)
    return true
  }
  // Only a hit on the actual hand mesh can record an extra digit.
  function examine(topic,thumb=false){
    if(!topic)return
    hidePanel()
    memory().notice(topic)
    if(run){lookAt(run,person(),topic,person().profile.appearance.hands,thumb);camp.save()}
    offer(memory().relatedTopics(topic))
  }
  function wait(seconds,visible=true){
    const guest=world.people.gu.person
    const engaged=run&&focus.subject==='gu'&&(focus.view!=='room'||panels.occupied||focus.gesture)
    const data=!guest.absent&&scene.wait(seconds,engaged||panels.justSpoke,!!run)
    const subject=visible&&focus.view==='close'?focus.person:null
    const remark=notice&&notice(subject,seconds,!!data||!panels.lineFree||panels.occupied||!!focus.gesture)
    if(remark&&chat(run,subject,actor.person,messageLine(remark))){
      panels.speak(msg(remark),displayName(subject),{person:subject,duration:3.6,voice:2.1})
    }
    if(!data)return
    if(focus.subject==='gu')return showLine(data)
    if(data.topic==='leave')panels.departing()
    else if(panels.panel)return
    subtitle(caption(guest,data),msg('visitor'),6,guest)
  }
  return {ask,awaken,respondTo,talkMenu,offer,examine,showLine,wait}
}
