import {btn} from './controls.js'
import {time,toast} from './paper.js'
import {messageLine,msg} from '../languages.js'
import {recall} from './spoken.js'
import {samePlace} from '../core/grounds.js'
import {quickExchange,agree,agreement,demonstrate,signs} from '../core/recollections.js'
import {canMeet,dailyAnswer} from '../core/conversation.js'
import {smallTalk} from '../core/small-talk.js'
import {nearbySpeech} from './nearby-speech.js'
import {askOpinion} from './self-talk.js'

const partOfDay=n=>n<450?'清早':n<660?'上午':n<820?'中午':n<1060?'下午':'晚上'
const escapeText=value=>String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
const role=p=>msg('person.'+p.profileId,p.name)
const term=value=>msg('house.'+value,value)

export function residentChat(s,w,root,hooks){
  const player=w.player,hero=player.person,l=s.life
  const speech=nearbySpeech(s,w,root,hooks)
  function reply(target,question,text){
    const mode=quickExchange(s,hero,target,question,text)
    if(!mode)return toast(msg('book.left'))
    hooks.speak(target,escapeText(text.key?msg(text.key,text.text):recall(text)),mode)
    hooks.save()
  }
  function social(key,target){
    if(key==='invite')return speech.continueLine()
    if(!target||target.absent||target.private||!samePlace(hero,target))return toast(msg('book.left'))
    if(key==='assess'||key.startsWith('assess-'))return askOpinion(s,hero,target,key,hooks,reply)
    if(key==='duty'){
      if(!s.people[target.id]?.home||!canMeet(hero,target))return toast(msg('book.busy'))
      hooks.clear()
      hooks.open('jobs',target.id)
      return
    }
    const record=agreement(s,hero,target)
    if(key==='idle'){
      if(!smallTalk(s,w,hero,target))return toast(msg('house.talkNear','等两个人都停下来，靠近一些再聊。'))
      hooks.clear()
      return
    }
    if(key==='news'){
      const answer=dailyAnswer(s,hero,target)
      if(!answer)return toast(msg('book.busy'))
      const text=answer.activity?messageLine('book.today.'+answer.activity):answer.recall||messageLine('book.today.free')
      return reply(target,messageLine('book.news'),text)
    }
    if(key==='people'){
      const ids=w.all.filter(p=>p!==target&&!p.absent&&s.people[p.id].home)
      hooks.note(msg('house.askWho','问问{name}').replace('{name}',role(target)),term('想打听谁？'),
        ids.map(p=>btn('life-about-'+p.id,p===hero?term('我们俩'):escapeText(role(p)))).join('')+
        btn('life-about-heard',term('还听到过什么？')))
      return
    }
    if(key.startsWith('about-')){
      const id=key.slice(6)
      const rows=(l.memories[target.id]||[]).filter(a=>id==='heard'?a.kind==='heard':a.about===id)
      const lines=rows.slice(0,target.nature.talk<40?4:8).map(a=>msg('house.day','第 {day} 天').replace('{day}',a.day)+
        ' · '+(s.clock?time(a.minute):term(partOfDay(a.minute)))+'　'+escapeText(recall(a.text,a.lineKey)))
      hooks.note(role(target)+' · '+term('回忆'),lines.join('<br><br>')||term('没留意，不能瞎说。'),btn('life-people',term('再问一个人')))
      return
    }
    if(key==='pledge'){
      const proposer=target.nature.caution>=65?'「稳妥些。咱们先约个见面动作。」':'「行，你来定吧。」'
      hooks.note(term('谁来做？'),term(proposer),btn('life-by-'+target.id,msg('house.showMe','{name}做给我看').replace('{name}',escapeText(role(target))))+
        btn('life-by-'+hero.id,term('我做给对方看')))
      return
    }
    if(key.startsWith('by-')){
      const id=key.slice(3)
      hooks.note(term('约定动作'),term('只在当面看清后记录核对结果。'),Object.entries(signs).map(([k,v])=>btn('life-promise-'+id+'-'+k,term(v))).join(''))
      return
    }
    if(key.startsWith('promise-')){
      const [,id,k]=key.split('-')
      if(!agree(s,hero,target,w.people[id].person,k))return toast(term('需要在身边交谈，至少一方掌握约定核验'))
      hooks.save()
      hooks.note(term('已经说好'),role(w.people[id].person)+' · '+term(signs[k]),btn('life-test',term('当面试一次')))
      return
    }
    if(key==='test'&&record){
      if(record.performer===hero.id){
        hooks.note(term('做给对方看'),term('对方会看你的动作。'),Object.entries(signs).map(([k,v])=>btn('life-signal-'+k,term(v))).join(''))
        return
      }
      key='signal-'+record.sign
    }
    if(key.startsWith('signal-')&&record){
      hooks.clear()
      w.people[target.id].attend(hero,5);player.face(target)
      if(!demonstrate(s,w,w.people[record.performer].person,w.people[record.witness].person,key.slice(7)))toast(term('等双方站稳后，重新约定或核对'))
    }
  }
  return {update:speech.update,social,reply}
}
