import {W,H,clamp} from '../render/lens.js'
import {icon} from '../icons.js'
import {btn,$} from './controls.js'
import {time,toast} from './paper.js'
import {naturePanel} from './nature-panel.js'
import {heatPanel} from './heat-panel.js'
import {msg} from '../languages.js'
import {liveChanges} from './relationship-panel.js'
import {atGate,gate,door,sites,enterZone,samePlace} from '../core/grounds.js'
import {hurry,requestWash,deodorize,tablePlace,tableSeat,takeMeal} from '../core/daily-life.js'
import {seats} from '../core/furniture.js'
import {audible,remember,chat,agree,agreement,demonstrate,signs} from '../core/recollections.js'
import {runCost} from '../core/nature.js'
import {smallTalk,endTalk,overhear,invitation} from '../core/small-talk.js'
import {feet} from '../core/room.js'
import {height} from '../core/gait.js'
import {washing,queued,leaveQueue} from '../core/washroom.js'
import {yardWork} from './yard-work.js'
import {directory} from './directory.js'

const siteIcons={indoor:'drop',home:'back',shed:'drop',garden:'leaf',barn:'crate',pen:'feather',gate:'key'}
const position=(el,frame,x,y)=>{
  el.style.left=clamp(100*(x*frame.scale+frame.x)/W,9,91)+'%'
  el.style.top=clamp(100*(y*frame.scale+frame.y)/H,15,82)+'%'
}
const partOfDay=n=>n<450?'清早':n<660?'上午':n<820?'中午':n<1060?'下午':'晚上'
const escapeText=value=>String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')

export function lifeUI(s,w,hooks){
  const hero=w.player.person,player=w.player,visitor=w.people.gu.person
  const root=$('#lifeHud'),tools=$('#lifeTools'),sounds=$('#sounds'),places=$('#places')
  const sheet=$('#naturePanel'),panel=naturePanel(sheet,s,w,hooks.save)
  const heat=heatPanel(s,w,hooks.save,hooks.soup)
  const l=s.life
  const town=directory(s,w,hooks)
  const work=yardWork(s,w,hooks,town.parcel)
  const status=document.createElement('div')
  status.className='placeStatus'
  status.hidden=true
  root.append(status)
  const bubble=new Map()
  const invite=document.createElement('button')
  invite.className='murmur invite'
  invite.dataset.do='life-invite'
  invite.hidden=true
  root.append(invite)
  const meal=()=>l.plan.meals.find(m=>m.ready&&!m.ate.includes(hero.id)&&s.minute<m.ready+52)
  const gatePending=()=>l.gate&&s.guest==='waiting'
  const addressed=()=>gatePending()&&!atGate(hero)
  const free=()=>!hero.serving&&!hero.private&&!queued(l.plan,hero.id)
  const button=(key,text,shape)=>btn('life-'+key,icon(shape)+text)
  let previous='',cueKey='',delay
  root.hidden=false

  function move(point,done,running=false){
    endTalk(w,hero)
    hooks.clear()
    player.go(point,done)
    if(running&&!hurry(s,hero))toast('精力不足，改为步行')
  }
  function cross(dest,after,running=false){
    if(hero.zone===dest){after?.();return}
    move(door[hero.zone],()=>{
      if(!enterZone(w,player,dest))return toast('门边有人，稍等一下。')
      hooks.arrivedAtDoor()
      after?.()
    },running)
  }
  function approachGate(run=false){
    if(!gatePending())return
    if(!free())return toast('先结束洗漱或离开队伍')
    const enough=run&&s.people[hero.id].energy>=runCost(hero)
    if(run&&!enough)toast('精力不足，改为步行')
    const inside=hero.zone==='hall'
    cross('yard',()=>{
      move(gate,()=>{
        hero.running=false
        player.face(visitor)
        hooks.arrive()
      },enough&&!inside)
      // A single sprint crosses two floor plans and is paid for once.
      if(inside&&enough)hero.running=true
    },enough)
  }
  function respond(){
    if(!addressed()||!free()||l.answered||!sounds.querySelector('[data-cue=bell]'))return
    hooks.note('铁门外 · 有人摇铃','「有人吗？雨太大了，能让我避一晚吗？」',
      btn('life-answer','听见了，稍等。')+btn('life-gate','走去铁门')+btn('life-run','跑去铁门　−'+runCost(hero)+' 精力'))
  }
  sounds.addEventListener('click',e=>{
    const event=e.target.closest('[data-cue]')?.dataset.cue
    if(event==='bell'){
      clearTimeout(delay)
      if(e.detail>1)approachGate(true)
      else delay=setTimeout(respond,290)
    }else if(event==='meal')joinMeal()
    else if(event==='flush'&&l.plan.queue[0]===hero.id)deodorize(s,hero.id)
  })
  function joinMeal(){
    const m=meal()
    if(!m||!free())return
    cross('hall',()=>move(tablePlace(s,hero),()=>{
      const chair=tableSeat(s,hero)
      hero.target=seats[chair].face
      if(takeMeal(s,w,hero,m)){
        player.perform('eat',14,null,chair)
        toast(m.dish+'　·　饱食 +14')
        hooks.save()
      }else toast('已用过这一餐，或没有可分配的口粮')
    }))
  }
  function interactSite(key,mode='toilet'){
    if(key==='gate'&&gatePending()){approachGate();return}
    if(key==='home'){
      // Leave the narrow lane in front of the counter to the arriving guest.
      const receiving=!!visitor.arriving
      cross('hall',()=>move(receiving?[1305,551]:[1116,665],()=>{
        if(receiving)player.face({x:door.hall[0],y:door.hall[1]})
      }))
      return
    }
    if(key==='shed'||key==='indoor'){
      if((key==='indoor')!==(hero.zone==='hall'))return
      hooks.clear();endTalk(w,hero)
      player.stop()
      if(requestWash(s,hero.id,key==='indoor',mode))hooks.save()
      return
    }
    move(sites[key].at,()=>work.show(key))
  }
  function social(key,target){
    if(!target||target.absent||target.private||!samePlace(hero,target))return
    const record=agreement(s,hero,target)
    if(key==='idle'){
      if(!smallTalk(s,w,hero,target))return toast('等两个人都停下来，靠近一些再聊。')
      hooks.clear()
      return
    }
    if(key==='news'){
      const rows=(l.memories[target.id]||[]).filter(a=>a.kind==='self'&&a.day===s.day)
      const text=rows[0]?.text||'今天没什么可说的。'
      chat(s,hero,target,'今天在忙什么？')
      chat(s,target,hero,text,true)
      hooks.speak(target,text)
      return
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

  function command(key,target){
    if(heat.command(key))return
    if(key==='nature'){panel.toggle();return}
    if(key==='cancel'){
      if(leaveQueue(l.plan,hero.id)){player.stop();hooks.save()}
      return
    }
    if(key==='spray'){if(deodorize(s,hero.id))hooks.save();return}
    if(key==='hands'&&queued(l.plan,hero.id)){
      l.plan.purpose[hero.id]=l.plan.purpose[hero.id]==='wash'?'toilet':'wash'
      hooks.save()
      return
    }
    if(!free())return
    if(key==='wash'||key==='wash-yard'){
      const inside=key==='wash'
      cross(inside?'hall':'yard',()=>interactSite(inside?'indoor':'shed','wash'))
      return
    }
    if(key==='town-send'){command('barn');return}
    if(key.startsWith('town-')){town.handle(key.slice(5));return}
    if(key.startsWith('work-')){work.start(key.slice(5));return}
    if(key==='invite'){
      const npc=invitation(s,w)
      if(npc&&smallTalk(s,w,npc,hero)){
        hooks.clear()
        hooks.select(npc.id)
      }
      return
    }
    if(key==='answer'&&addressed()&&!l.answered&&sounds.querySelector('[data-cue=bell]')){
      l.answered=true
      hooks.note('铁门外','你应了一声。门外的人停下了摇铃，等你过去。',btn('life-gate','去铁门'))
      remember(s,hero.id,null,'我应了铁门外的铃声。','self')
      return
    }
    if(key==='eat'){joinMeal();return}
    if(key==='run'){approachGate(true);return}
    if(key==='yard'){cross('yard',()=>move([687,528]));return}
    if(Object.hasOwn(sites,key)){
      if(key==='home'||key==='gate'&&gatePending())interactSite(key)
      else cross(key==='indoor'?'hall':'yard',()=>interactSite(key))
      return
    }
    if(key.startsWith('open-')){hooks.clear();hooks.open(key.slice(5));return}
    social(key,target)
  }

  function update(frame,t){
    heat.update()
    const outside=hero.zone==='yard'
    document.body.dataset.zone=hero.zone
    const m=meal()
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
    const key=[hero.zone,free(),hero.serving,hero.private,!!m,air,hands,ahead,l.plan.indoor?.id,l.plan.using?.id,atGate(hero),gatePending(),l.answered].join()
    if(!active&&tools.querySelector('.washProgress')){toast(msg('yard.done'));hooks.save()}
    if(key!==previous){
      previous=key
      tools.innerHTML=button('nature','人物 <kbd>P</kbd>','adjust')+
        (free()?button(outside?'home':'yard',outside?'回大厅':'去院子',outside?'back':'walk')+
          (l.answered&&addressed()&&!outside?button('gate','去铁门','key'):'')+
          (m?button('eat',msg('heat.eat'),'rice'):''):
          hero.serving?'<span>'+msg('heat.'+({pot:'lift',table:'carry'}[hero.serving]||hero.serving))+'</span>':
          active?'<span class="washProgress" role="status"></span>':
          '<span class="washWait">'+(air?msg('yard.air'):ahead>0||occupied?msg('yard.queue')+' '+(ahead+Number(!!occupied)):msg('yard.walk'))+'</span>'+
          button('cancel',msg('yard.leave'),'back')+button('hands',msg(hands?'yard.use':'yard.hands'),'drop')+
          (air?button('spray',msg('yard.spray'),'drop'):''))
      tools.classList.toggle('washing',!!active||ahead>=0)
      places.innerHTML=free()?Object.entries(sites).filter(([id])=>id!=='home'||outside).map(([id,v])=>
        '<button data-site="'+id+'" data-do="life-'+id+'">'+icon(siteIcons[id])+msg(id==='gate'&&!gatePending()?'yard.iron':['home','gate'].includes(id)?'yard.'+id:'heat.'+id,v.label)+
        ((id==='shed'&&l.plan.using||id==='indoor'&&l.plan.indoor)?' · '+msg('yard.busy'):'')+'</button>').join('')+
        '<button class="washOnly" data-site="indoor" data-do="life-wash">'+msg('yard.hands')+'</button>'+
        '<button class="washOnly" data-site="shed" data-do="life-wash-yard">'+msg('yard.hands')+'</button>':''
    }
    if(active){
      const progress=tools.querySelector('.washProgress')
      const fraction=clamp(1-(active.until-s.minute)/(active.until-active.started||1),0,1)
      progress.textContent=msg(active.mode==='wash'||fraction>.76?'yard.washing':'yard.using')+'　'+Math.round(fraction*100)+'%'
      progress.style.setProperty('--progress',fraction*100+'%')
      if(!status.hidden){
        position(status,frame,dx,dy-30)
        status.textContent=progress.textContent
        status.style.setProperty('--progress',fraction*100+'%')
      }
    }
    for(const el of places.children){
      const site=sites[el.dataset.site]
      const [x,y]=site.iconAt||site.at
      const f=(el.dataset.site==='indoor'?frame.hall:frame.yard)||frame
      const u=x*f.scale+f.x,v=y*f.scale+f.y
      el.hidden=u<0||u>W||v<80||v>H-35||el.dataset.site==='gate'&&(atGate(hero)&&gatePending()||visitor.arriving==='gate')
      position(el,f,x+(el.dataset.site==='pen'?130:0),el.dataset.site==='pen'?y-115:y+27)
      if(el.classList.contains('washOnly'))el.style.marginTop='2.35em'
    }
    const latest=l.cues.findLast(c=>c.type!=='bell'&&(!c.heard||c.heard.includes(hero.id))&&
      s.minute-c.at<(s.day===1?.32:9)&&audible(hero,c)>.025)
    const cues=latest?[latest]:[]
    const bell=l.cues.findLast(c=>c.type==='bell')
    if(bell&&addressed()&&!l.answered&&audible(hero,bell)>.025)cues.unshift(bell)
    const next=cues.map(c=>c.type+c.at).join('/')
    if(next!==cueKey){
      cueKey=next
      sounds.innerHTML=cues.map(c=>'<button data-cue="'+c.type+'" '+(c.type==='bell'?'title="单击回应，双击跑过去"':'')+'><i></i>'+
        escapeText(c.type==='bell'?msg('yard.bell'):c.type==='flush'?msg(c.zone==='hall'?'yard.indoor':'yard.flush'):c.text)+(c.type==='bell'?'<small>单击回应　双击跑去</small>':'')+'</button>').join('')
    }
    Array.from(sounds.children).forEach((el,i)=>{
      const c=cues[i]
      const f=(c.zone==='hall'?frame.hall:frame.yard)||frame
      if(c.type==='bell')position(el,f,c.x+152,c.y-330)
      else position(el,f,c.x-64,c.y-143-i*84)
      el.style.setProperty('--gain',Math.max(.52,Math.sqrt(audible(hero,c))))
    })
    const npc=invitation(s,w)
    invite.hidden=!npc||npc.visibility<.42
    if(!invite.hidden){
      const words=npc.name+'想和你聊聊'
      if(invite.textContent!==words)invite.textContent=words
      position(invite,frame,npc.x,feet(npc)-height(npc)-34)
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
      position(el,frame,p.x,feet(p)-height(p)-25)
    }
    panel.update(frame,t)
  }
  return {update,command,panel,free,cross,gatePending,addressed,joinMeal,respond,showChanges:liveChanges($('#changeFeed'),s,w)}
}
