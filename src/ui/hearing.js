import {listening} from '../core/hearing.js'
import {mixHousehold} from '../ambience.js'
import {msg} from '../languages.js'
import {W,H,clamp} from '../render/lens.js'

// A sound locates movement, not a person. The DOM never needs the name,
// identity, or the specific activity of an unseen resident.
function caption(s){
  switch(s.type){
    case 'bell':return msg('hearing.bell')
    case 'flush':return msg(s.zone==='hall'?'yard.indoor':'yard.flush')
    case 'meal':return msg('hearing.meal').replace('{meal}',s.text)
    case 'call':return s.level<.24?msg('hearing.voices'):msg('hearing.call.'+s.text,s.text)
    default:return ''
  }
}
function wave(bell){
  const center=bell?
    '<path class="chime" d="M27 30q2-2 2-7a7 7 0 0 1 14 0q0 5 2 7l1 2H26Z M34 15v-2h4v2M33 35q3 5 6 0"/>':
    '<circle cx="36" cy="25" r="3.6" fill="currentColor" stroke="none"/>'
  const rings=[12,20,28].map((r,i)=>{
    const x=36-r,y=25-r*.72
    return '<path class="echo" style="--delay:'+(-.86-i*.72)+'" d="M'+x+' '+y+'q-'+r*.62+' '+r*.72+' 0 '+r*1.44+
      ' M'+(72-x)+' '+y+'q'+r*.62+' '+r*.72+' 0 '+r*1.44+'"/>'
  })
  return '<svg viewBox="0 0 72 50" aria-hidden="true">'+center+rings.join('')+'</svg>'
}
function mark(s,label,button){
  const bell=s.type==='bell'
  const el=document.createElement(button?'button':'div')
  el.className='soundMark'
  if(label)el.dataset.cue=s.type
  else el.setAttribute('aria-hidden','true')
  el.innerHTML=wave(bell)
  if(label){
    const text=document.createElement('span')
    text.textContent=label
    el.append(text)
    if(bell){
      el.setAttribute('aria-label',label+' · '+msg('place.listen'))
      const hint=document.createElement('small')
      hint.textContent=msg('place.listen')
      el.append(hint)
    }
  }
  el.style.setProperty('--beat',s.period+'s')
  return el
}

export function soundField(root,s,w){
  const track=listening(s.life),shown=new Map()
  root.replaceChildren()
  function update(frame,now,occupied){
    const signals=track.collect(s,w.player.person,w.all,now)
    mixHousehold(signals,w.player.person.zone)
    const live=new Set()
    for(const signal of signals){
      if(signal.own)continue
      const {key,type,level,x,y,zone}=signal
      const f=zone==='hall'?frame.hall:frame.yard
      const bell=type==='bell'
      // The bell hangs on the right gatepost. The approach point is at the
      // entrance to the lane, not up at the livestock pen.
      let u=f.x+(bell?1498:x)*f.scale
      const lift=signal.foot!=null?36:['cut','serve','eat','dishes'].includes(type)?18:type==='stir'?44:95
      let v=f.y+(bell?416:y-lift)*f.scale
      const label=caption(signal),tagged=!!label
      if(!tagged&&(u<0||u>W||v<0||v>H))continue
      live.add(key)
      const button=bell||type==='meal'||type==='flush'&&zone==='yard'&&s.life.plan.queue[0]===w.player.person.id
      let el=shown.get(key)
      if(el&&(el.kind!==type||button!==(el.tagName==='BUTTON'))){el.remove();shown.delete(key);el=null}
      if(!el){
        el=mark(signal,label,button)
        el.kind=type
        root.append(el)
        shown.set(key,el)
      }
      if(type==='call'&&el.lastChild.textContent!==label)el.lastChild.textContent=label
      const gain=Math.sqrt(level)
      const size=18+64*gain
      const margin=tagged?Math.max(85,125*W/Math.max(720,window.innerWidth)):size*.5
      u=clamp(u,margin,W-margin)
      v=clamp(v,102,H-(tagged?170:108))
      // Keep interactive marks clickable, particularly above the kitchen table.
      const radius=size*.5+Math.max(26,16*W/Math.max(520,window.innerWidth))
      const offsets=[[0,0],[radius,0],[-radius,0],[0,-radius],[0,radius],[radius,-radius],[-radius,-radius]]
      const fit=offsets.find(([dx,dy])=>u+dx>=margin&&u+dx<=W-margin&&v+dy>=102&&v+dy<H-90&&
        occupied.every(([a,b])=>Math.hypot(u+dx-a,v+dy-b)>=radius-1&&
          (!tagged||Math.abs(u+dx-a)>margin||b-v-dy<0||b-v-dy>radius+45)))
      if(fit){u+=fit[0];v+=fit[1]}
      occupied.push([u,v])
      el.style.left=u/W*100+'%'
      el.style.top=v/H*100+'%'
      el.style.setProperty('--diameter',(size/W*100).toFixed(2)+'cqw')
      el.style.setProperty('--strength',(.58+.42*gain).toFixed(2))
    }
    for(const [key,el] of shown){
      if(!live.has(key)){el.remove();shown.delete(key)}
    }
  }
  return {update,footfall:track.footfall}
}
