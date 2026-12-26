import {icon} from '../icons.js'
import {btn} from './controls.js'
import {time,toast} from './paper.js'
import {msg} from '../languages.js'
import {samePlace} from '../core/grounds.js'
import {quickExchange,agree,agreement,demonstrate,signs} from '../core/recollections.js'
import {dailyAnswer} from '../core/conversation.js'
import {smallTalk,overhear,invitation} from '../core/small-talk.js'
import {feet} from '../core/room.js'
import {height} from '../core/gait.js'
import {positionLabel} from './life-status.js'

const partOfDay=n=>n<450?'清早':n<660?'上午':n<820?'中午':n<1060?'下午':'晚上'
const escapeText=value=>String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')

export function residentChat(s,w,root,hooks){
  const player=w.player,hero=player.person,l=s.life
  const bubble=new Map()
  const invite=document.createElement('button')
  invite.className='murmur invite'
  let offered=null
  invite.dataset.do='life-offer'
  invite.hidden=true
  root.append(invite)
  function reply(target,question,text){
    const mode=quickExchange(s,hero,target,question,text)
    if(!mode)return toast(msg('book.left'))
    hooks.speak(target,escapeText(text),mode)
    hooks.save()
  }
  function social(key,target){
    if(key==='offer'){offered=invitation(s,w);return}
    if(key==='invite'){
      const npc=invitation(s,w)
      if(npc&&npc===offered&&smallTalk(s,w,npc,hero)){
        hooks.clear()
        hooks.select(npc.id)
      }
      return
    }
    if(!target||target.absent||target.private||!samePlace(hero,target))return toast(msg('book.left'))
    const record=agreement(s,hero,target)
    if(key==='idle'){
      if(!smallTalk(s,w,hero,target))return toast('等两个人都停下来，靠近一些再聊。')
      hooks.clear()
      return
    }
    if(key==='news'){
      const answer=dailyAnswer(s,hero,target)
      if(!answer)return toast(msg('book.busy'))
      const question=msg('book.news')
      const text=answer.activity?msg('book.today.'+answer.activity):answer.recall||msg('book.today.free')
      return reply(target,question,text)
    }
    if(key==='people'){
      const ids=w.all.filter(p=>p!==target&&!p.absent&&s.people[p.id].home)
      hooks.note('问问'+target.name,'想打听谁？',ids.map(p=>btn('life-about-'+p.id,p===hero?'我们俩':p.name)).join('')+
        btn('life-about-heard','还听到过什么？'))
      return
    }
    if(key.startsWith('about-')){
      const id=key.slice(6)
      const rows=(l.memories[target.id]||[]).filter(a=>id==='heard'?a.kind==='heard':a.about===id)
      const lines=rows.slice(0,target.nature.talk<40?4:8).map(a=>'第 '+a.day+' 天 · '+(s.clock?time(a.minute):partOfDay(a.minute))+'　'+escapeText(a.text))
      hooks.note(target.name+' · 回忆',lines.join('<br><br>')||'没留意，不能瞎说。',btn('life-people','再问一个人'))
      return
    }
    if(key==='pledge'){
      const proposer=target.nature.caution>=65?'「稳妥些。咱们先约个见面动作。」':'「行，你来定吧。」'
      hooks.note('谁来做？',proposer,btn('life-by-'+target.id,target.name+'做给我看')+btn('life-by-'+hero.id,'我做给对方看'))
      return
    }
    if(key.startsWith('by-')){
      const id=key.slice(3)
      hooks.note('约定动作','只在当面看清后记录核对结果。',Object.entries(signs).map(([k,v])=>btn('life-promise-'+id+'-'+k,v)).join(''))
      return
    }
    if(key.startsWith('promise-')){
      const [,id,k]=key.split('-')
      if(!agree(s,hero,target,w.people[id].person,k))return toast('需要在身边交谈，至少一方掌握约定核验')
      hooks.save()
      hooks.note('已经说好',w.people[id].person.name+' · '+signs[k],btn('life-test','当面试一次'))
      return
    }
    if(key==='test'&&record){
      if(record.performer===hero.id){
        hooks.note('做给对方看','对方会看你的动作。',Object.entries(signs).map(([k,v])=>btn('life-signal-'+k,v)).join(''))
        return
      }
      key='signal-'+record.sign
    }
    if(key.startsWith('signal-')&&record){
      hooks.clear()
      w.people[target.id].attend(hero,5);player.face(target)
      if(!demonstrate(s,w,w.people[record.performer].person,w.people[record.witness].person,key.slice(7)))toast('等双方站稳后，重新约定或核对')
    }
  }
  function update(frame,blocked){
    const npc=invitation(s,w)
    invite.hidden=!npc||npc.visibility<.42||blocked
    if(invite.hidden)offered=null
    else{
      const expanded=npc===offered
      const label=npc.name+' · '+msg('book.idle')
      if(invite.getAttribute('aria-label')!==label||invite.getAttribute('aria-expanded')!==String(expanded)){
        invite.setAttribute('aria-label',label)
        invite.setAttribute('aria-expanded',String(expanded))
        invite.dataset.do=expanded?'life-invite':'life-offer'
        invite.innerHTML=icon('talk')+(expanded?' '+escapeText(label):'')
      }
      positionLabel(invite,frame,npc.x,feet(npc)-height(npc)-34)
    }
    for(const p of w.all){
      const talk=p.exchange
      const speaking=talk&&(talk.phase===1?talk.b:talk.a)===p
      let el=bubble.get(p)
      if(!speaking||hero.zone!==p.zone||hero!==p&&hero.exchange!==talk&&p.visibility<.42){
        if(el)el.hidden=true
        continue
      }
      if(!el){
        el=document.createElement('span')
        el.className='murmur'
        root.append(el)
        bubble.set(p,el)
      }
      el.hidden=false
      const clear=talk.phase>=0&&(hero.exchange===talk||overhear(hero,p))
      const words=clear?talk.lines[talk.phase]:'•••'
      if(el.textContent!==words)el.textContent=words
      el.classList.toggle('muted',!clear)
      positionLabel(el,frame,p.x,feet(p)-height(p)-25)
    }
  }
  return {update,social,reply}
}
