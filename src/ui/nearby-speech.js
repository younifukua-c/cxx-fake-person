import {invitation,overhear,smallTalk} from '../core/small-talk.js'
import {aside,answerAside} from '../core/nearby-speech.js'
import {height} from '../core/gait.js'
import {feet} from '../core/walk-plane.js'
import {planPoint} from '../core/plan-angle.js'
import {seatedPosition} from '../core/seat-projection.js'
import {W,H,clamp} from '../render/lens.js'
import {messageLine,msg} from '../languages.js'

// The camera rotates the ground, not the speaker's height. A seated
// person's crown moves with the pelvis, away from the planted boots.
export function speechPoint(frame,p){
  const f=(p.zone==='outside'?frame.yard:frame[p.zone])??frame
  const body=p.seatContact?seatedPosition(p):{x:p.x,y:feet(p),height:height(p)}
  const [x,y]=planPoint(f,body.x,body.y,body.height*.94)
  if(x<0||x>W||y>H||y+body.height*f.scale<0)return
  const low=y<.22*H
  return {x:100*x/W,y:clamp(100*y/H+(low?4:-3),13,79),low}
}
function position(el,point){
  const inset=el.id==='line'?24:16
  const x=clamp(point.x,inset,100-inset)
  el.style.left=x+'%'
  el.style.setProperty('--speaker-offset',(point.x-x)+'cqw')
  el.style.top=point.y+'%'
  el.toggleAttribute('data-below',point.low)
}
export function positionSpeech(el,frame,p){
  const point=!p.absent&&!p.private&&!(p.visibility<.42)&&speechPoint(frame,p)
  el.toggleAttribute('data-unseen',!point)
  if(point)position(el,point)
}

export function nearbySpeech(s,w,root,hooks){
  const hero=w.player.person,bubble=new Map()
  root.querySelectorAll('.murmur').forEach(el=>el.remove())
  const invite=document.createElement('button')
  invite.className='murmur asideLine'
  invite.dataset.do='life-invite'
  invite.hidden=true
  root.append(invite)
  let offered
  const current=()=>aside(s,w)??(invitation(s,w)?hero.inviteLine:undefined)
  function continueLine(){
    if(!offered||invite.hidden||current()!==offered)return
    const line=offered
    if(line.kind){
      if(!answerAside(s,w,line,messageLine))return
    }else{
      if(!smallTalk(s,w,line.speaker,hero,line))return
      hooks.clear()
      hooks.select(line.speaker.id)
    }
    offered=null
    invite.hidden=true
    hooks.save()
  }
  function update(frame,blocked){
    const prompt=!blocked&&!frame.eyes&&current()
    const person=prompt?.answered?hero:prompt?.speaker
    const point=person&&speechPoint(frame,person)
    invite.hidden=!point
    offered=point&&!prompt.answered?prompt:null
    if(point){
      const words=prompt.answered?msg('nearby.reply.'+prompt.kind):
        prompt.kind?msg('nearby.'+prompt.key):msg('house.said.'+prompt.text,prompt.text)
      if(invite.textContent!==words)invite.textContent=words
      invite.disabled=!!prompt.answered
      invite.dataset.speaker=person.id
      position(invite,point)
    }
    for(const p of w.all){
      const talk=p.exchange
      const speaking=talk&&(talk.phase===1?talk.b:talk.a)===p
      let el=bubble.get(p)
      if(!speaking||frame.eyes||hero.zone!==p.zone||hero!==p&&(p.private||p.absent||p.visibility<.42)){
        if(el)el.hidden=true
        continue
      }
      if(!el){
        el=document.createElement('span')
        el.className='murmur'
        el.dataset.speaker=p.id
        root.append(el)
        bubble.set(p,el)
      }
      el.hidden=false
      const clear=talk.phase>=0&&(hero.exchange===talk||overhear(hero,p))
      const line=clear?talk.lines[talk.phase]:null
      const words=clear?msg('house.said.'+line,line):'•••'
      if(el.textContent!==words)el.textContent=words
      el.classList.toggle('muted',!clear)
      positionSpeech(el,frame,p)
    }
  }
  return {continueLine,update}
}
