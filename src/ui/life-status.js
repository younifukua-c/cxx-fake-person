import {W,H,clamp} from '../render/lens.js'
import {icon} from '../icons.js'
import {btn,$} from './controls.js'
import {toast} from './paper.js'
import {msg} from '../languages.js'
import {atGate,sites} from '../core/grounds.js'
import {recoverAt} from '../core/exertion.js'
import {washing} from '../core/washroom.js'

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
    const queue=outside?l.plan.queue:l.plan.indoorQueue||[]
    const ahead=queue.indexOf(hero.id)
    const occupied=outside?l.plan.using:l.plan.indoor
    const air=outside&&ahead===0&&l.plan.airUntil>s.minute&&l.plan.smelled===l.plan.airUntil
    const hands=l.plan.purpose?.[hero.id]==='wash'
    const facility=outside?sites.shed:sites.indoor
    const [dx,dy]=facility.iconAt||facility.at
    const tx=dx*frame.scale+frame.x,ty=dy*frame.scale+frame.y
    status.hidden=!active||tx<0||tx>W||ty<0||ty>H
    const available=panel.available()
    const tired=hero.recovery?hero.recovery.rising!=null?'rising':'recover':
      !free()?'':hero.seat&&hero.gait?.seat>.99&&s.people[hero.id].energy<100?'seated':
      hero.walking&&!hero.running&&hero.fatigue>.72?'drag':hero.running&&hero.fatigue>.14?'jog':
      hero.wind>.5&&hero.fatigue>.01?'pant':''
    const key=[available,hero.zone,free(),tired,hero.serving,hero.private,air,hands,ahead,l.plan.indoor?.id,l.plan.using?.id,atGate(hero),gatePending(),l.answered].join()
    if(!active&&tools.querySelector('.washProgress')){toast(msg('yard.done'));save()}
    if(key!==previous){
      previous=key
      tools.innerHTML=(available?lifeButton('nature',msg(editStats?'place.people':'stats.insight')+' <kbd>P</kbd>','adjust'):'')+
        (tired?'<span class="winded" role="status"></span>':free()?'':
          hero.serving?'<span>'+msg('heat.'+({pot:'lift',table:'carry'}[hero.serving]||hero.serving))+'</span>':
          active?'<span class="washProgress" role="status"></span>':
          '<span class="washWait">'+(air?msg('yard.air'):ahead>0||occupied?msg('yard.queue')+' '+(ahead+Number(!!occupied)):msg('yard.walk'))+'</span>'+
          lifeButton('cancel',msg('yard.leave'),'back')+lifeButton('hands',msg(hands?'yard.use':'yard.hands'),'drop')+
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
      progress.textContent=msg(active.mode==='wash'||fraction>.76?'yard.washing':'yard.using')+'　'+Math.round(fraction*100)+'%'
      progress.style.setProperty('--progress',fraction*100+'%')
      if(!status.hidden){
        positionLabel(status,frame,dx,dy-30)
        status.textContent=progress.textContent
        status.style.setProperty('--progress',fraction*100+'%')
      }
    }
  }
}
