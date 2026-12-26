import {bedroomItems,bedrooms,otherSide,bedsideLampId,lampPullDepth} from '../core/bedroom-layout.js'
import {bedIssue,needsPermission,startSleep,wakePlayer} from '../core/bedroom-life.js'
import {storageActions,storageGrip,storageIssue,useCabinet} from '../core/bedroom-storage.js'
import {feet} from '../core/walk-plane.js'
import {gearName} from './home-actions.js'
import {windowOptions,operateWindow} from './home-windows.js'
import {cleaningOptions,operateCleaner} from './cleaning.js'
import {shelfActions,shelfAction} from './house-items.js'
import {msg} from '../languages.js'
import {toast} from './paper.js'

const t=id=>msg('bedroom.'+id)
const option=(id,shape,label=id)=>({id,shape,label:t(label)})

export function bedroomMenu(s,w,hooks,move){
  const p=w.player.person,life=s.life
  function options(id){
    const item=bedroomItems[id]
    if(!item)return
    const {room,kind,icon}=item
    if(kind==='window')return windowOptions(life,p,id)
    if(kind==='tools')return cleaningOptions(life,p)
    if(kind==='shelf')return shelfActions(s,p,id)
    if(kind==='door')return [option('pass','door')]
    if(kind==='light')return [option(life.switches?.[bedsideLampId(room)]?'off':'on','lamp')]
    if(kind!=='bed')return storageActions(life,id).map((action,_,actions)=>{
      const [verb,key]=action.split('-')
      const row=option(action,icon[0],verb)
      if(key)row.label=row.label.replace('{gear}',gearName(key))
      const issue=storageIssue(life,p,id,action,false)
      if(issue)return {...row,hint:t(issue),blocked:true}
      if(key==='flashlight'&&verb==='take')row.hint=msg('house.torchKeys')
      if(verb==='close'&&actions.length===1)row.hint=t(kind+'Space')
      return row
    }).concat(id==='twinDrawer'?shelfActions(s,p,id):[])
    const issue=bedIssue(s,w,id)
    const sleep=option('sleep','moon')
    const plans=id==='ownBed'?[option('plan','clock'),option('selfDuty','group')]:[]
    if(plans.length&&s.weather&&!s.weather.prepared)plans[0].hint=msg('management.hazard.'+s.weather.id)
    if(issue==='hands'&&plans.length)Object.assign(plans[0],{blocked:true,hint:t(issue)})
    if(issue)return [{...sleep,hint:t(issue),blocked:true},...plans]
    if(needsPermission(w,id))sleep.children=[
      {...option('confirm','bed'),hint:t('warning')},option('cancel','back')]
    return [sleep,...plans]
  }
  function choose(id,key){
    const item=bedroomItems[id]
    if(!item)return false
    if(key==='cancel')return true
    const {kind,at,room}=item
    if(kind==='window')return operateWindow(life,w.player,id,key,hooks,move)
    if(kind==='tools')return operateCleaner(s,w.player,key,hooks,move)
    if(kind==='shelf'||id==='twinDrawer'&&['useHeld','dropHeld','takeItem','returnItem'].includes(key))
      return shelfAction(s,w.player,id,key,hooks,move)
    if(kind==='door'){
      move(otherSide(room,p))
      return true
    }
    if(kind==='bed'){
      if(id==='ownBed'&&(key==='plan'||key==='selfDuty')){
        if(key==='plan'&&bedIssue(s,w,id)==='hands'){toast(t('hands'));return true}
        if(!hooks.stowCamera()){toast(msg('cup.recording'));return true}
        move(at,()=>hooks.open(key==='plan'?'night':'jobs',p.id))
        return true
      }
      if(key!=='sleep'&&key!=='confirm')return false
      const issue=bedIssue(s,w,id)
      if(issue){toast(t(issue));return true}
      if(!hooks.stowCamera()){toast(msg('cup.recording'));return true}
      move(at,()=>{
        const problem=startSleep(s,w,id,key==='confirm')
        if(problem)return toast(t(problem))
        hooks.save()
      })
      return true
    }
    if(kind==='closet'||kind==='drawer'){
      const issue=storageIssue(life,p,id,key,false)
      if(issue){toast(t(issue));return true}
      if(!hooks.stowCamera()){toast(msg('cup.recording'));return true}
      move(at,()=>{
        const problem=storageIssue(life,p,id,key)
        if(problem)return toast(t(problem))
        const grip=storageGrip(life,id,key)
        w.player.face({x:grip.x,y:p.y+grip.y-feet(p)})
        w.player.perform('handleItem',kind==='drawer'?1.12:.86,()=>{
          const failure=useCabinet(life,p,id,key)
          if(failure)return toast(t(failure))
          hooks.save()
        })
        if(p.active){
          if(key==='open'||key==='close'){
            Object.assign(p.active,{fixture:id,opening:key==='open'})
            grip.moving=true
          }
          p.active.homeReach=grip
        }
      })
      return true
    }
    if(p.houseCarry||p.cupId||p.holding){toast(t('freeHands'));return true}
    move(at,()=>{
      const {foot,table}=bedrooms[room]
      const [x,y]=foot(table,lampPullDepth)
      w.player.face({x,y:p.y+y-feet(p)})
      w.player.perform('handleItem',.95,()=>{
        life.switches??={}
        life.switches[bedsideLampId(room)]=key==='on'
        hooks.save()
      })
      if(p.active)Object.assign(p.active,{fixture:id,homeReach:{moving:true}})
    })
    return true
  }
  function rest(key){
    if(key==='wake'&&wakePlayer(s,w))hooks.save()
    if(key==='sleepNight')hooks.night()
  }
  return {options,choose,rest}
}
