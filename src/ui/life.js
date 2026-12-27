import {canShape,craftSpot,whittledTool} from '../core/branch-craft.js'
import {$} from './controls.js'
import {toast} from './paper.js'
import {naturePanel} from './nature-panel.js'
import {visitMirror} from './self-talk.js'
import {heatPanel} from './heat-panel.js'
import {msg} from '../languages.js'
import {atGate,gate,door,sites,enterZone} from '../core/grounds.js'
import {hurry,requestWash,deodorize,tableSeat,takeMeal} from '../core/daily-life.js'
import {remember} from '../core/recollections.js'
import {endTalk} from '../core/small-talk.js'
import {seats} from '../core/furniture.js'
import {queued,leaveQueue} from '../core/washroom.js'
import {useCare,browsingPoint} from './bath.js'
import {yardWork} from './yard-work.js'
import {directory} from './directory.js'
import {placeMenu} from './place-menu.js'
import {waterUI} from './drinking.js'
import {handsBusy} from '../core/drinking.js'
import {canGarden,gardenState} from '../core/garden.js'
import {inReach,placePoint,placeZone,roomPoints,visiblePlace} from '../core/interaction-range.js'
import {lifeButton,lifeStatus} from './life-status.js'
import {residentChat} from './resident-chat.js'
import {placeOptions} from './place-options.js'
import {bedroomMenu} from './bedroom.js'
import {seasoningMenu} from './seasoning.js'
import {hoodOptions,operateHood} from './range-hood.js'
import {farmUse} from './farm-use.js'
import {latchStand} from '../core/door-space.js'

export function lifeUI(s,w,hooks){
  gardenState(s)
  const hero=w.player.person,player=w.player,visitor=w.people.gu.person
  const root=$('#lifeHud'),sounds=$('#sounds')
  const sheet=$('#naturePanel'),panel=naturePanel(sheet,s,w,hooks.save,hooks.editStats)
  const heat=heatPanel(s,w,hooks.save,hooks.soup)
  const l=s.life
  const town=directory(s,w,hooks)
  const work=yardWork(s,w,hooks)
  const meal=()=>[l.supper,...l.plan.meals].find(m=>m?.ready&&m.collected==null&&!m.ate.includes(hero.id)&&s.minute<m.ready+52)
  const gatePending=()=>l.gate&&s.guest==='waiting'
  const addressed=()=>gatePending()&&!atGate(hero)
  const free=()=>!hero.bed&&!hero.recovery&&!hero.serving&&!hero.private&&!queued(l.plan,hero.id)
  let delay
  const status=lifeStatus(s,hero,root,hooks,panel,free,gatePending)
  const chat=residentChat(s,w,root,hooks)
  const water=waterUI(s,w,hooks,reach,move)
  const bedroom=bedroomMenu(s,w,hooks,move)
  const spices=seasoningMenu(s,w,move,hooks.save)
  const controls={meal,gatePending,work,water,heat,patrolAt:hooks.patrolAt}
  const menu=placeMenu(s,w,id=>id==='hood'?hoodOptions(s):
    bedroom.options(id)??spices.options(id,()=>placeOptions(id,l,hero,controls)),choose)
  const farm=farmUse(s,w,hooks,work,town,cross,move,menu)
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
    if(hero.onLoft)return farm.descend(()=>cross(dest,after))
    if(hero.zone===dest){after?.();return}
    const threshold=move(door[hero.zone],()=>{
      if(!enterZone(w,player,dest))return toast(msg('house.doorBusy','门边有人，稍等一下。'))
      hooks.arrivedAtDoor()
      after?.()
      if(threshold&&threshold===sprintGoal&&hero.walking)hurry(s,hero)
    })
  }
  function approachGate(run=false){
    if(!gatePending())return
    if(!free())return toast(msg('house.finishWash','先结束洗漱或离开队伍'))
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
      lifeButton('answer',msg('place.answer'),'talk')+lifeButton('gate',msg('place.approach'),'walk')+
      lifeButton('run',msg('place.sprint'),'bolt'))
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
    if(hero.houseCarry||hero.cupId||hero.cupMotion)return toast(msg('cup.hands'))
    const m=meal()
    if(!m||!free()||hero.active||hero.holding)return
    endTalk(w,hero)
    hooks.clear()
    cross('hall',()=>{
      const chair=tableSeat(s,hero)
      if(!player.takeSeat(chair,()=>{
        if(takeMeal(s,w,hero,m)){
          player.perform('eat',14,null,chair)
          toast(msg('heat.'+m.dish,m.dish)+'　·　'+msg('house.full','饱食')+' +14')
          hooks.save()
        }else toast(msg('house.noMeal','已用过这一餐，或没有可分配的口粮'))
      }))toast(msg('house.seatBusy','这把椅子有人了，选一把空椅子'))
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
    if(key==='shed'||key==='indoor'||key==='primary'){
      if((key!=='shed')!==(hero.zone==='hall'))return
      hooks.clear();endTalk(w,hero)
      player.stop()
      if(requestWash(s,hero.id,key==='primary'?key:key==='indoor',mode))hooks.save()
      return
    }
    move(sites[key].at,()=>menu.open(key))
  }
  function reach(id,done){
    const align=['river','fishing','woodlot','fridge'].includes(id)
    const [x,y]=placePoint(id,hero)
    if(inReach(hero,id)&&(!align||Math.hypot(x-hero.x,y-hero.y)<1)){done();return}
    cross(placeZone(id),()=>move(placePoint(id,hero),()=>{
      if(inReach(hero,id)&&(!align||Math.hypot(x-hero.x,y-hero.y)<1))done()
      else toast(msg('yard.away'))
    }))
  }
  // Clicking an unmarked physical prop only walks to it. Browsing its
  // actions never uses an item or commits the player to a queue.
  function inspect(id,tool){
    if(!free()||hero.active||hero.holding)return
    if(id==='primaryMirror'){menu.close();return visitMirror(s,w,move,hooks,'primary')}
    if(['exit','home','barn','pen'].includes(id))return farm.crossing(id)
    if(!menu.known(id))return
    if(id==='fishing'&&tool){
      if(hero.houseCarry||hero.cupId||hero.cupMotion)return toast(msg('cup.hands'))
      hooks.dismiss();menu.close()
      if(tool==='sapling'&&!whittledTool(l,hero)){
        if(canShape(l,hero))return work.carve()
        return cross('yard',()=>move(craftSpot,work.carve))
      }
      reach(id,()=>work.equip(tool==='sapling'?whittledTool(l,hero):tool))
      return
    }
    if(id==='gate'&&gatePending()&&(atGate(hero)||!menu.shown(id))){approachGate();return}
    if(!menu.shown(id))id=browsingPoint(id,l.plan)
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
        const [x,y]=placePoint(id,hero)
        if(Math.hypot(x-hero.x,y-hero.y)>1)player.face({x,y})
      }
      menu.open(id)
    }else reach(id,()=>menu.open(id))
  }
  function choose(id,key){
    if(!free()||!visiblePlace(hero,id))return
    if(key.startsWith('care-'))return useCare(s,w,id,key,hooks,move,interactSite)
    if(id==='bathVanity')id='indoor'
    if(id==='indoor'&&key==='mirror')return visitMirror(s,w,move,hooks)
    if(bedroom.choose(id,key))return
    if(id==='hood'&&key.startsWith('hood-')){
      if(!hooks.stowCamera())return toast(msg('cup.recording'))
      return operateHood(w,l,move,hooks.save,key.slice(5))
    }
    if(key.startsWith('spice-'))return spices.choose(key)
    if(key==='check-stores'){
      if(handsBusy(hero)||hero.active)return toast(msg('spice.hands'))
      if(!hooks.stowCamera())return toast(msg('cup.recording'))
      return reach('fridge',()=>{
        if(handsBusy(hero)||hero.active)return toast(msg('spice.hands'))
        player.face({x:946,y:121})
        player.perform('handleItem',2.15,()=>command('open-warehouse'))
        if(hero.active)Object.assign(hero.active,{fixture:'fridge',homeReach:{moving:true}})
      })
    }
    if(key.startsWith('cup-'))return water.command(key.slice(4))
    if(key==='seat'&&seats[id])return hooks.sit(id)
    if((hero.houseCarry||hero.cupId)&&(['indoor','shed','drawer','store','garden','fishing'].includes(id)||/^(serve-|work-)/.test(key)))return toast(msg('cup.hands'))
    if(key==='eat'){joinMeal();return}
    if(key==='patrol')return reach(id,()=>hooks.inspectStop(id))
    if(id==='indoor'||id==='shed'){
      command(key==='wash'?id==='indoor'?'wash':'wash-yard':id)
      return
    }
    if(id==='gate'&&gatePending()){command(key);return}
    if(id==='gate'&&key==='work-latch')return move(latchStand.at,()=>command(key))
    if(Object.hasOwn(roomPoints,id)&&(key==='use'||key==='directory')){
      hooks.useItem(id,key)
      return
    }
    reach(id,()=>{
      if(key==='tend')return enterGarden()
      if(key==='rack'){
        hooks.focusWork()
        toast(msg('yard.rack'))
        return
      }
      if(key.startsWith('serve-')){
        if(!heat.serviceOptions().some(row=>row.id===key))return
        if(heat.command(key))toast(msg(key==='serve-cancel'?'heat.cancel':'heat.you'))
      }else if(key==='post')menu.open(id)
      else command(key)
    })
  }
  function command(key,target){
    if(hero.bed&&key!=='nature')return bedroom.rest(key)
    if(hero.recovery&&key!=='nature')return
    if(key.startsWith('place-')){inspect(key.slice(6));return}
    if(key.startsWith('farm-'))return free()&&farm.use(key.slice(5))
    if(/^(group-|choose-|up$|dismiss$)/.test(key)){menu.command(key);return}
    menu.close()
    if(key.startsWith('cup-')){
      if(queued(l.plan,hero.id))return toast(msg('cup.queue'))
      water.command(key.slice(4))
      return
    }
    if((hero.houseCarry||hero.cupId)&&/^(serve-|work-|wash$|wash-yard$|indoor$|shed$)/.test(key))return toast(msg('cup.hands'))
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
    if(key.startsWith('town-')){town.handle(key.slice(5));return}
    if(key.startsWith('work-')){work.start(key.slice(5));return}
    if(key==='answer'&&addressed()&&!l.answered&&sounds.querySelector('[data-cue=bell]')){
      l.answered=true
      hooks.note(msg('yard.iron'),msg('place.replied'),lifeButton('gate',msg('place.approach'),'walk'))
      remember(s,hero.id,null,'我应了铁门外的铃声。','self')
      return
    }
    if(key==='eat'){joinMeal();return}
    if(key==='run'){approachGate(true);return}
    if(key==='barn'||key==='pen')return farm.crossing(key)
    if(key==='yard'){cross('yard',()=>move([687,528]));return}
    if(Object.hasOwn(sites,key)){
      if(key==='home'||key==='gate'&&gatePending())interactSite(key)
      else cross(key==='indoor'?'hall':'yard',()=>interactSite(key))
      return
    }
    if(key.startsWith('open-')){hooks.clear();hooks.open(key.slice(5));return}
    chat.social(key,target)
  }

  function update(frame,t,blocked,hideStore){
    heat.update()
    const reply=$('#action [data-do=decide]')
    if(reply)reply.hidden=addressed()
    status(frame)
    menu.setMeal(!!meal())
    const occupiedMarks=menu.update(frame,free()&&!work.valid(),hideStore,blocked||!sheet.hidden||!$('#heatPanel').hidden,
      atGate(hero)&&gatePending()||visitor.arriving==='gate',hooks.hiddenPlaces?.(hero))
    water.update(frame,blocked||!free()||menu.showing()||!sheet.hidden||!$('#heatPanel').hidden,occupiedMarks)
    farm.update(frame,free()&&!hero.active&&!hero.holding&&!blocked&&!menu.showing()&&sheet.hidden&&
      $('#heatPanel').hidden&&!work.valid(),occupiedMarks)
    chat.update(frame,blocked||menu.showing())
    panel.update(frame,t)
    return occupiedMarks
  }
  return {update,command,menu,work,farm,water,inspect,panel,free,cross,sprint,gatePending,addressed,joinMeal,respond,
    note:hooks.note,stowCamera:hooks.stowCamera,reply:chat.reply,gardening:()=>gardening}
}
