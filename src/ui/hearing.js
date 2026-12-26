import {listening} from '../core/hearing.js'
import {kitchenStations} from '../core/kitchen-layout.js'
import {visiblePlace} from '../core/interaction-range.js'
import {mixHousehold} from '../ambience.js'
import {householdMark,moveTool} from './household-marks.js'
import {msg} from '../languages.js'
import {spoken} from './spoken.js'
import {W,H,clamp} from '../render/lens.js'

// Knowing a sound is not enough to identify the person behind a wall.
function caption(s){
  switch(s.recognised){
    case 'bell':return msg('hearing.bell')
    case 'flush':return msg(s.zone==='hall'?'yard.indoor':'yard.flush')
    case 'meal':return spoken(s.text)
    case 'call':return s.level<.24?msg('hearing.voices'):msg('hearing.call.'+s.text,spoken(s.text))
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
  const bell=s.recognised==='bell'
  const el=document.createElement(button?'button':'div')
  el.className='soundMark'
  el.dataset.sound=s.recognised
  if(label){
    el.dataset.cue=s.type
    el.lang=document.documentElement.lang
  }
  else el.setAttribute('aria-hidden','true')
  el.innerHTML=householdMark(s.recognised)??wave(bell)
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

// Staggered boot soles stay upright even when a walker is moving sideways.
// Highlight the foot that just landed, without identifying the walker.
function bootPrint(foot){
  const el=document.createElement('div')
  el.className='footfall'
  el.setAttribute('aria-hidden','true')
  const sole='<path fill-rule="evenodd" d="M-14 1C-15-10-13-27-2-30C9-33 16-24 16-14C16-6 11-2 9 6L-13 8Z M-13 13L9 11L10 18Q11 29 0 30Q-12 31-12 20Z M-10-10L12-12L10-9L-10-7Z"/>'
  el.innerHTML=`<svg viewBox="0 0 88 88" aria-hidden="true">
    <g class="${foot?'trail':'landed'}" transform="translate(23 ${foot?54:34}) rotate(-12)">${sole}</g>
    <g class="${foot?'landed':'trail'}" transform="translate(65 ${foot?34:54}) rotate(12) scale(-1 1)">${sole}</g>
  </svg>`
  return el
}
function stamp(el,signal,frame,u,v){
  const {age,level,pressure,yaw}=signal
  const strength=Math.min(1,Math.sqrt(level)*1.55)
  const t=Math.min(1,age/(.42+.2*pressure))
  const size=(24+30*strength)*Math.min(1.32,Math.sqrt(frame.scale))
  el.style.left=u/W*100+'%'
  el.style.top=v/H*100+'%'
  el.style.width='max(19px,'+(size/W*100).toFixed(2)+'cqw)'
  el.style.opacity=((.22+.78*strength)*(1-t*t)).toFixed(2)
  el.style.setProperty('--lean',(.23*Math.cos(yaw)).toFixed(2)+'rad')
  el.style.setProperty('--press',(1+.17*Math.max(0,1-t*4)).toFixed(2))
}

export function soundField(root,s,w){
  const track=listening(s?.life),shown=new Map()
  root.replaceChildren()
  function update(frame,now,occupied=[]){
    const signals=track.collect(s,w.player.person,w.all,now)
    mixHousehold(signals,w.player.person.zone)
    const live=new Set()
    for(const signal of signals){
      if(signal.own)continue
      const {key,recognised:type,level,x,y,zone}=signal
      const f=(zone==='hall'?frame.hall:frame.yard)??frame
      if(signal.foot!=null&&!signal.latest)continue
      if(signal.foot!=null&&type!=='unknown'){
        const u=f.x+x*f.scale,v=f.y+y*f.scale
        if(u<0||u>W||v<0||v>H)continue
        live.add(key)
        let el=shown.get(key)
        if(el?.dataset.sound){el.remove();el=null}
        if(!el){
          el=bootPrint(signal.foot)
          shown.set(key,el)
          root.append(el)
        }
        stamp(el,signal,f,u,v)
        continue
      }
      const bell=type==='bell'
      // The bell hangs on the right gatepost. The approach point is at the
      // entrance to the lane, not up at the livestock pen.
      let u=f.x+(bell?1498:x)*f.scale
      const lift=['cut','serve','eat','dishes'].includes(type)?18:type==='stir'?44:signal.foot!=null?0:95
      let v=f.y+(bell?416:y-lift)*f.scale
      // Keep the audible fan running even when its switch is in view. Only
      // the off-screen or out-of-sight appliance needs another mark.
      if(type==='hood'){
        const [,,sx,sy]=kitchenStations.hood.icon
        u=f.x+sx*f.scale
        v=f.y+sy*f.scale
        if(u>=0&&u<=W&&v>=0&&v<=H&&visiblePlace(w.player.person,'hood'))continue
      }
      const label=caption(signal),tagged=!!label
      // Zooming in can hide a nearby room without changing what we hear.
      // Keep familiar chores on the edge without exposing a name or action.
      const edge=tagged?'':u<0?'left':u>W?'right':v<0?'top':v>H?'bottom':''
      if(edge&&type==='unknown')continue
      live.add(key)
      const button=bell||type==='meal'||type==='flush'&&zone==='yard'&&s.life.plan.queue[0]===w.player.person.id
      let el=shown.get(key)
      if(el&&(el.kind!==type||button!==(el.tagName==='BUTTON')||tagged&&el.lang!==document.documentElement.lang)){
        el.remove();shown.delete(key);el=null
      }
      if(!el){
        el=mark(signal,label,button)
        el.kind=type
        root.append(el)
        shown.set(key,el)
      }
      if(type==='call'&&el.lastChild.textContent!==label)el.lastChild.textContent=label
      if(edge){
        if(el.dataset.edge!==edge)el.dataset.edge=edge
      }else if(el.dataset.edge)delete el.dataset.edge
      if(type!=='unknown'&&!bell)moveTool(el,signal,now)
      if(signal.foot!=null)el.style.opacity=Math.max(0,1-signal.age/.48)
      const gain=Math.sqrt(level)
      const size=type==='unknown'||bell?18+64*gain:30+46*gain
      const margin=tagged?Math.max(85,125*W/Math.max(720,window.innerWidth)):size*.5+(edge?21:0)
      u=clamp(u,margin,W-margin)
      v=clamp(v,edge?138:102,H-(tagged?170:108))
      // Keep interactive marks clickable, particularly above the kitchen table.
      const radius=size*.5+Math.max(26,16*W/Math.max(520,window.innerWidth))
      const offsets=[[0,0],[radius,0],[-radius,0],[0,-radius],[0,radius],[radius,-radius],[-radius,-radius]]
      const fit=offsets.find(([dx,dy])=>u+dx>=margin&&u+dx<=W-margin&&v+dy>=102&&v+dy<H-90&&
        occupied.every(([a,b])=>Math.hypot(u+dx-a,v+dy-b)>=radius-1&&
          (!tagged||Math.abs(u+dx-a)>margin||b-v-dy<0||b-v-dy>radius+45)))
      if(fit){u+=fit[0];v+=fit[1]}
      occupied.push([u,v])
      el.style.left=u/W*100+'%'
      // The open camera covers at most 41% of the right side. Let CSS
      // track its footprint without forcing a layout read on every frame.
      const top=v/H*100+'%'
      el.style.top=bell&&u+margin>W*.58?'min('+top+', var(--bell-limit, 100%))':top
      el.style.setProperty('--diameter',(size/W*100).toFixed(2)+'cqw')
      el.style.setProperty('--strength',(.58+.42*gain).toFixed(2))
    }
    for(const [key,el] of shown){
      if(!live.has(key)){el.remove();shown.delete(key)}
    }
  }
  return {update,footfall:track.footfall}
}
