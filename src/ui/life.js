import {riverX} from '../core/valley-space.js'
import {canShape,craftSpot,whittledTool} from '../core/branch-craft.js'
import {W,H,clamp} from '../render/lens.js'
import {icon} from '../icons.js'
import {btn,$} from './controls.js'
import {time,toast} from './paper.js'
import {naturePanel} from './nature-panel.js'
import {heatPanel} from './heat-panel.js'
import {msg} from '../languages.js'
import {atGate,gate,door,sites,enterZone,samePlace} from '../core/grounds.js'
import {hurry,requestWash,deodorize,tableSeat,takeMeal} from '../core/daily-life.js'
import {remember,quickExchange,agree,agreement,demonstrate,signs} from '../core/recollections.js'
import {dailyAnswer} from '../core/conversation.js'
import {recoverAt} from '../core/exertion.js'
import {smallTalk,endTalk,overhear,invitation} from '../core/small-talk.js'
import {feet} from '../core/room.js'
import {seats} from '../core/furniture.js'
import {height} from '../core/gait.js'
import {washing,queued,leaveQueue} from '../core/washroom.js'
import {yardWork} from './yard-work.js'
import {directory} from './directory.js'

import {placeMenu} from './place-menu.js'
import {waterUI} from './drinking.js'
import {canGarden,gardenState} from '../core/garden.js'
import {inReach,placePoint,placeZone,roomPoints,visiblePlace} from '../core/interaction-range.js'
const position=(el,frame,x,y)=>{
  el.style.left=clamp(100*(x*frame.scale+frame.x)/W,9,91)+'%'
  el.style.top=clamp(100*(y*frame.scale+frame.y)/H,15,82)+'%'
}
const partOfDay=n=>n<450?'清早':n<660?'上午':n<820?'中午':n<1060?'下午':'晚上'
const escapeText=value=>String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')

export function lifeUI(s,w,hooks){
  gardenState(s)
  const hero=w.player.person,player=w.player,visitor=w.people.gu.person
  const root=$('#lifeHud'),tools=$('#lifeTools'),sounds=$('#sounds')
  const sheet=$('#naturePanel'),panel=naturePanel(sheet,s,w,hooks.save,hooks.editStats)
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
  let offered=null
  invite.dataset.do='life-offer'
  invite.hidden=true
  root.append(invite)
  const meal=()=>l.plan.meals.find(m=>m.ready&&!m.ate.includes(hero.id)&&s.minute<m.ready+52)
  const gatePending=()=>l.gate&&s.guest==='waiting'
  const addressed=()=>gatePending()&&!atGate(hero)
  const free=()=>!hero.recovery&&!hero.serving&&!hero.private&&!queued(l.plan,hero.id)
  const button=(key,text,shape)=>btn('life-'+key,icon(shape)+text)
  let previous='',delay
  const menu=placeMenu(s,w,options,choose)
  const water=waterUI(s,w,hooks,reach,move)
  let gardening=false
  async function enterGarden(){
    if(gardening||!free()||!canGarden(s,hero))return toast(msg('garden.away'))
    if(!hooks.stowCamera())return toast(msg('cup.recording'))
    hooks.clear()
    menu.close()
    hero.target=2.25
    gardening=true
    try{
      const {openGarden}=await import('./garden.js')
      const leave=()=>{gardening=false;hooks.arrivedAtDoor()}
      if(!openGarden(s,hero,hooks,leave))leave()
    }catch(error){
      gardening=false
      toast(msg('garden.fallback'))
      console.error(error)
    }
  }
  root.hidden=false

  let sprintGoal=null
  function sprint(){
    if(!hero.walking||hero.running||hero.serving||hero.holding||hero.transfer||hero.cupMotion)return
    if(!hurry(s,hero))return toast(msg('place.walkTired'))
    sprintGoal=hero.goal
  }
  function move(point,done){
    endTalk(w,hero)
    hooks.clear()
    return player.go(point,done)
  }
  function cross(dest,after){
    if(hero.zone===dest){after?.();return}
    const threshold=move(door[hero.zone],()=>{
      if(!enterZone(w,player,dest))return toast('门边有人，稍等一下。')
      hooks.arrivedAtDoor()
      after?.()
      if(threshold&&threshold===sprintGoal&&hero.walking)hurry(s,hero)
    })
  }
  function approachGate(run=false){
    if(!gatePending())return
    if(!free())return toast('先结束洗漱或离开队伍')
    cross('yard',()=>{
      move(gate,()=>{
        player.face(visitor)
        hooks.arrive()
      })
    })
    if(run)sprint()
  }
  function respond(){
    if(!addressed()||!free()||l.answered||!sounds.querySelector('[data-cue=bell]'))return
    hooks.note(msg('yard.bell'),msg('place.ask'),
      button('answer',msg('place.answer'),'talk')+button('gate',msg('place.approach'),'walk')+
      button('run',msg('place.sprint'),'bolt'))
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
    if(hero.cupId||hero.cupMotion)return toast(msg('cup.hands'))
    const m=meal()
    if(!m||!free()||hero.active||hero.holding)return
    endTalk(w,hero)
    hooks.clear()
    cross('hall',()=>{
      const chair=tableSeat(s,hero)
      if(!player.takeSeat(chair,()=>{
        if(takeMeal(s,w,hero,m)){
          player.perform('eat',14,null,chair)
          toast(m.dish+'　·　饱食 +14')
          hooks.save()
        }else toast('已用过这一餐，或没有可分配的口粮')
      }))toast('这把椅子有人了，选一把空椅子')
    })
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
    move(sites[key].at,()=>menu.open(key))
  }
  function options(id){
    const action=(key,shape,label)=>({id:key,shape,label:msg(label)})
    const use=(shape,label)=>action('use',shape,label)
    if(seats[id])return [action('seat','chair',hero.seat===id?'place.stand':'place.sit')]
    switch(id){
      case 'ledger':return [use('book','ledger')]
      case 'rates':return [use('list','heat.rates')]
      case 'shed':case 'indoor':{
        const busy=id==='shed'?l.plan.using:l.plan.indoor
        return [{...use('toilet','yard.use'),hint:busy&&msg('yard.busy')},action('wash','soap','yard.hands')]
      }
      case 'gate':
        if(gatePending())return [action('gate','walk','place.approach'),action('run','bolt','place.sprint')]
        return work.options(id)
      case 'pen':case 'barn':return work.options(id)
      case 'cups':case 'well':return water.options(id)
      case 'home':return [use('door','yard.home')]
      case 'exit':return [action('yard','walk','place.yard')]
      case 'drawer':return [use('drawer','place.search')]
      case 'store':return [use('crate','place.store')]
      case 'tv':return [use('screen','book.device.tv')]
      case 'radio':return [use('radio','book.device.radio')]
      case 'stove':return [use('stove',l.fire?'place.cool':'place.warm')]
      case 'phone':return [use('call','place.phone'),action('directory','book','town.name')]
      case 'map':{
        const table=[use('map','yard.map'),...water.options(id)],ready=meal()
        if(ready)table.unshift({...action('eat','bowl','heat.eat'),hint:msg('heat.'+ready.dish)})
        return table
      }
      case 'kitchen':{
        const kitchen=[action('kitchen','pot','place.meals'),...water.options(id),action('open-warehouse','crate','yard.warehouse')]
        if(l.riverBucket)kitchen.unshift(...work.options('kitchen'))
        const service=heat.serviceOptions()
        if(service.length>1)kitchen.unshift({...action('serve','bowl','place.serve'),children:service})
        else if(service.length)kitchen.unshift(service[0])
        return kitchen
      }
    }
  }
  function reach(id,done){
    const align=['river','fishing','woodlot'].includes(id)
    const [x,y]=placePoint(id)
    if(inReach(hero,id)&&(!align||Math.hypot(x-hero.x,y-hero.y)<1)){done();return}
    cross(placeZone(id),()=>move(placePoint(id),()=>{
      if(inReach(hero,id)&&(!align||Math.hypot(x-hero.x,y-hero.y)<1))done()
      else toast(msg('yard.away'))
    }))
  }
  // Clicking an unmarked physical prop only walks to it. Browsing its
  // actions never uses an item or commits the player to a queue.
  function inspect(id,tool){
    if(!menu.known(id)||!free()||hero.active||hero.holding)return
    if(['fishing','river','woodlot'].includes(id)){
      if(hero.cupId||hero.cupMotion)return toast(msg('cup.hands'))
      hooks.dismiss();menu.close()
      if(tool==='sapling'&&!whittledTool(l,hero)){
        if(canShape(l,hero))return work.carve()
        return cross('yard',()=>move(craftSpot,work.carve))
      }
      reach(id,()=>{
        if(id!=='fishing')return work.start(id==='river'?'draw':'split')
        if(tool)return work.equip(tool==='sapling'?whittledTool(l,hero):tool)
        hooks.focusWork()
        toast(msg('yard.rack'))
      })
      return
    }
    if(id==='garden'){
      if(hero.cupId||hero.cupMotion)return toast(msg('cup.hands'))
      hooks.dismiss();menu.close()
      reach(id,enterGarden)
      return
    }
    if(id==='gate'&&gatePending()&&(atGate(hero)||!menu.shown(id))){approachGate();return}
    const marked=menu.shown(id)
    const toggle=menu.selected(id)
    hooks.dismiss()
    if(toggle)return
    if(marked&&visiblePlace(hero,id)){
      // Stop the previous approach before browsing. Its arrival callback
      // must not replace the new menu or turn the keeper away from it.
      if(hero.walking){
        hooks.clear()
        player.stop()
        const [x,y]=placePoint(id)
        if(Math.hypot(x-hero.x,y-hero.y)>1)player.face({x,y})
      }
      menu.open(id)
    }else reach(id,()=>menu.open(id))
  }
  function choose(id,key){
    if(!free()||!visiblePlace(hero,id))return
    if(key.startsWith('cup-'))return water.command(key.slice(4))
    if(key==='seat'&&seats[id])return hooks.sit(id)
    if(hero.cupId&&(['indoor','shed','drawer','store'].includes(id)||/^(serve-|work-)/.test(key)))return toast(msg('cup.hands'))
    if(key==='eat'){joinMeal();return}
    if(id==='indoor'||id==='shed'){
      command(key==='wash'?id==='indoor'?'wash':'wash-yard':id)
      return
    }
    if(['home','exit'].includes(id)){command(id==='home'?'home':'yard');return}
    if(id==='gate'&&gatePending()){command(key);return}
    if(Object.hasOwn(roomPoints,id)&&(key==='use'||key==='directory')){
      hooks.useItem(id,key)
      return
    }
    reach(id,()=>{
      if(key.startsWith('serve-')){
        if(!heat.serviceOptions().some(row=>row.id===key))return
        if(heat.command(key))toast(msg(key==='serve-cancel'?'heat.cancel':'heat.you'))
      }else if(key==='post')menu.open(id)
      else command(key)
    })
  }
  function reply(target,question,text){
    const mode=quickExchange(s,hero,target,question,text)
    if(!mode)return toast(msg('book.left'))
    hooks.speak(target,escapeText(text),mode)
    hooks.save()
  }
  function social(key,target){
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

  function command(key,target){
    if(hero.recovery&&key!=='nature')return
    if(key==='trail'){
      menu.close()
      cross('yard',()=>move([riverX(2430),1096],()=>{
        if(!l.sapling)toast(msg('yard.fallen'))
      }))
      return
    }
    if(key.startsWith('place-')){inspect(key.slice(6));return}
    if(/^(group-|choose-|up$|dismiss$)/.test(key)){menu.command(key);return}
    menu.close()
    if(key.startsWith('cup-')){
      if(queued(l.plan,hero.id))return toast(msg('cup.queue'))
      water.command(key.slice(4))
      return
    }
    if(hero.cupId&&/^(serve-|work-|wash$|wash-yard$|indoor$|shed$)/.test(key))return toast(msg('cup.hands'))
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
    if(!free())return key==='news'?toast(msg('book.busy')):undefined
    if(key==='wash'||key==='wash-yard'){
      const inside=key==='wash'
      cross(inside?'hall':'yard',()=>interactSite(inside?'indoor':'shed','wash'))
      return
    }
    if(key==='town-send'){command('barn');return}
    if(key.startsWith('town-')){town.handle(key.slice(5));return}
    if(key.startsWith('work-')){work.start(key.slice(5),menu.open);return}
    if(key==='offer'){offered=invitation(s,w);return}
    if(key==='invite'){
      const npc=invitation(s,w)
      if(npc&&npc===offered&&smallTalk(s,w,npc,hero)){
        hooks.clear()
        hooks.select(npc.id)
      }
      return
    }
    if(key==='answer'&&addressed()&&!l.answered&&sounds.querySelector('[data-cue=bell]')){
      l.answered=true
      hooks.note(msg('yard.iron'),msg('place.replied'),button('gate',msg('place.approach'),'walk'))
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

  function update(frame,t,blocked,hideStore){
    heat.update()
    const reply=$('#action [data-do=decide]')
    if(reply)reply.hidden=addressed()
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
    const available=panel.available()
    const tired=hero.recovery?hero.recovery.rising!=null?'rising':'recover':
      !free()?'':hero.seat&&hero.gait?.seat>.99&&s.people[hero.id].energy<100?'seated':
      hero.walking&&!hero.running&&hero.fatigue>.72?'drag':hero.running&&hero.fatigue>.14?'jog':
      hero.wind>.5&&hero.fatigue>.01?'pant':''
    const key=[available,hero.zone,free(),tired,hero.serving,hero.private,air,hands,ahead,l.plan.indoor?.id,l.plan.using?.id,atGate(hero),gatePending(),l.answered].join()
    if(!active&&tools.querySelector('.washProgress')){toast(msg('yard.done'));hooks.save()}
    if(key!==previous){
      previous=key
      tools.innerHTML=(available?button('nature',msg(hooks.editStats?'place.people':'stats.insight')+' <kbd>P</kbd>','adjust'):'')+
        (tired?'<span class="winded" role="status"></span>':free()?'':
          hero.serving?'<span>'+msg('heat.'+({pot:'lift',table:'carry'}[hero.serving]||hero.serving))+'</span>':
          active?'<span class="washProgress" role="status"></span>':
          '<span class="washWait">'+(air?msg('yard.air'):ahead>0||occupied?msg('yard.queue')+' '+(ahead+Number(!!occupied)):msg('yard.walk'))+'</span>'+
          button('cancel',msg('yard.leave'),'back')+button('hands',msg(hands?'yard.use':'yard.hands'),'drop')+
          (air?button('spray',msg('yard.spray'),'drop'):''))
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
        position(status,frame,dx,dy-30)
        status.textContent=progress.textContent
        status.style.setProperty('--progress',fraction*100+'%')
      }
    }
    menu.setMeal(!!m)
    const occupiedMarks=menu.update(frame,free()&&!work.valid(),hideStore,blocked||!sheet.hidden||!$('#heatPanel').hidden,
      atGate(hero)&&gatePending()||visitor.arriving==='gate')
    water.update(frame,blocked||!free()||menu.showing()||!sheet.hidden||!$('#heatPanel').hidden,occupiedMarks)
    const npc=invitation(s,w)
    invite.hidden=!npc||npc.visibility<.42||blocked||menu.showing()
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
    return occupiedMarks
  }
  return {update,command,menu,work,water,inspect,panel,free,cross,sprint,gatePending,addressed,joinMeal,respond,reply,gardening:()=>gardening}
}
