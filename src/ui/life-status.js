import {W,H,clamp} from '../render/lens.js'
import {icon} from '../icons.js'
import {btn,$} from './controls.js'
import {toast} from './paper.js'
import {msg} from '../languages.js'
import {atGate,sites} from '../core/grounds.js'
import {recoverAt} from '../core/exertion.js'
import {washing} from '../core/washroom.js'
import {bathing} from '../core/bath-care.js'
import {bathFixtures,primaryFixtures} from '../core/wash-layout.js'

export const positionLabel=(el,frame,x,y)=>{
  el.style.left=clamp(100*(x*frame.scale+frame.x)/W,9,91)+'%'
  el.style.top=clamp(100*(y*frame.scale+frame.y)/H,15,82)+'%'
}
export const lifeButton=(key,text,shape)=>btn('life-'+key,icon(shape)+text)

export function lifeStatus(s,hero,root,{save,editStats},panel,free,gatePending){
  const tools=$('#lifeTools'),l=s.life
  let previous=''
  const status=document.createElement('div')
  status.className='placeStatus'
  status.hidden=true
  root.append(status)
  return function update(frame){
    const outside=hero.zone==='yard'
    document.body.dataset.zone=hero.zone
    const active=washing(l.plan,hero.id)
    const primary=l.plan.primary?.id===hero.id||l.plan.primaryQueue?.includes(hero.id)
    const queue=outside?l.plan.queue:primary?l.plan.primaryQueue||[]:l.plan.indoorQueue||[]
    const ahead=queue.indexOf(hero.id)
    const occupied=outside?l.plan.using:primary?l.plan.primary:l.plan.indoor
    const air=outside&&ahead===0&&l.plan.airUntil>s.minute&&l.plan.smelled===l.plan.airUntil
    const purpose=l.plan.purpose?.[hero.id]
    const hands=purpose==='wash'
    const facility=outside?sites.shed:sites.indoor
    const mode=active?.mode??purpose
    const fixture=primary?primaryFixtures[bathing(mode)?'primaryTub':mode==='wash'?'familyBasin':'primaryWC']:
      bathing(mode)?bathFixtures.bathTub:mode==='wash'?bathFixtures.bathVanity:null
    const [dx,dy]=!outside&&fixture?fixture.icon.slice(2):facility.iconAt||facility.at
    const tx=dx*frame.scale+frame.x,ty=dy*frame.scale+frame.y
    status.hidden=!active||tx<0||tx>W||ty<0||ty>H
    const available=panel.available()
    const tired=active?'':hero.recovery?hero.recovery.rising!=null?'rising':'recover':
      !free()?'':hero.seat&&hero.gait?.seat>.99&&s.people[hero.id].energy<100?'seated':
      hero.walking&&!hero.running&&hero.fatigue>.72?'drag':hero.running&&hero.fatigue>.14?'jog':
      hero.wind>.5&&hero.fatigue>.01?'pant':''
    const overnight=s.minute>=1200
    const key=[document.documentElement.lang,available,hero.zone,free(),tired,hero.bed?.id,overnight,hero.serving,
      hero.private,air,purpose,ahead,primary,occupied?.id,atGate(hero),gatePending(),l.answered].join()
    const finished=!active&&tools.querySelector('.washProgress')
    if(finished){toast(msg(finished.dataset.bath?'bath.done':'yard.done'));save()}
    if(key!==previous){
      previous=key
      tools.innerHTML=(available?lifeButton('nature',msg(editStats?'place.people':'stats.self')+' <kbd>P</kbd>','adjust'):'')+
        (hero.bed?lifeButton('wake',msg('bedroom.wake'),'back')+(overnight?lifeButton('sleepNight',msg('bedroom.night'),'moon'):''):
          tired?'<span class="winded" data-state="'+tired+'" role="status"></span>':free()?'':
          hero.serving?'<span>'+msg('heat.'+({pot:'lift',table:'carry'}[hero.serving]||hero.serving))+'</span>':
          active?'<span class="washProgress" role="status"></span>':
          '<span class="washWait">'+(air?msg('yard.air'):ahead>0||occupied?msg('yard.queue')+' '+(ahead+Number(!!occupied)):msg('yard.walk'))+'</span>'+
          lifeButton('cancel',msg('yard.leave'),'back')+(bathing(purpose)?'':lifeButton('hands',msg(hands?'yard.use':'yard.hands'),'drop'))+
          (air?lifeButton('spray',msg('yard.spray'),'drop'):''))
      tools.classList.toggle('washing',!!active||ahead>=0||!!tired)
      tools.classList.toggle('catchingBreath',!!tired)
    }
    if(tired){
      const text=msg('place.'+tired)+(tired==='recover'?'　'+Math.floor(s.people[hero.id].energy)+'% / '+recoverAt+'%':'')
      const note=tools.querySelector('.winded')
      if(note.textContent!==text)note.textContent=text
    }
    if(active){
      const progress=tools.querySelector('.washProgress')
      const fraction=clamp(1-(active.until-s.minute)/(active.until-active.started||1),0,1)
      const bath=bathing(active.mode)
      progress.dataset.bath=bath?'1':''
      progress.textContent=msg(bath?'bath.'+active.mode:active.mode==='wash'||fraction>.76?'yard.washing':'yard.using')+'　'+Math.round(fraction*100)+'%'
      progress.style.setProperty('--progress',fraction*100+'%')
      if(!status.hidden){
        positionLabel(status,frame,dx,dy-30)
        status.textContent=progress.textContent
        status.style.setProperty('--progress',fraction*100+'%')
      }
    }
  }
}
