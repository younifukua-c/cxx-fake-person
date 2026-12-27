import {handleWater,heldCup,strokesLeft,besideCup,cupStand,cupLanding,pumpCost,waterBlock,hydrated} from '../core/drinking.js'
import {cupSource,supplyIssue,shelfStand} from '../core/cup-sources.js'
import {flightOf} from '../core/hand-state.js'
import {endTalk} from '../core/small-talk.js'
import {perception} from '../core/senses.js'
import {samePlace} from '../core/grounds.js'
import {visiblePlace} from '../core/interaction-range.js'
import {placementStand} from '../core/hand-placement.js'
import {msg} from '../languages.js'
import {$} from './controls.js'
import {actionButton} from './action-button.js'
import {cupTarget,sourceTarget} from './cup-target.js'
import {toast} from './paper.js'

const t=id=>msg('cup.'+id)
const physical=(key,rows,anchor)=>({key:'cup:'+key,rows,anchor,precise:true,tap:rows[0].run})

export function waterUI(s,w,hooks,reach,move){
  const p=w.player.person,cups=s.life.drinking.cups
  const tray=document.createElement('div')
  tray.id='cupTray'
  tray.hidden=true
  $('#lifeHud').append(tray)
  const held=()=>heldCup(s,p)
  const row=(action,target,shape='cup')=>{
    const key=target?action+'-'+target:action
    return {id:'cup-'+key,shape,label:t(action),run:()=>command(key)}
  }
  const usable=c=>!c.dirty||c.user===p.id
  const canDrink=c=>!!c?.ml&&usable(c)&&!hydrated(s.people[p.id])
  function options(place,precise=false){
    if(waterBlock(p,s.life))return []
    const c=held()
    if(place==='self')return canDrink(c)?[row('drink')]:[]
    const source=cupSource(place)
    if(!source||place==='kitchen'&&!precise)return []
    const rows=[]
    const canPump=strokesLeft(s)>0&&s.people[p.id].energy>=pumpCost
    if(c&&!c.ml&&usable(c)&&!supplyIssue(s,place)&&(place!=='well'||canPump))
      rows.push(row('fill',place,'drop'))
    if(place==='basin'&&c)rows.push(row('wash'))
    if(place==='well'&&!c&&canPump)rows.push(row('pump',null,'well'))
    return rows
  }
  function offer(frame,u,v,shelfVisible=true){
    if(waterBlock(p,s.life))return
    if(!p.cupId){
      const found=cupTarget(cups,frame,u,v,p.zone,shelfVisible)
      if(found){
        const {cup,anchor}=found
        const rack=cup.place==='kitchen'
        if(w.all.some(h=>h.active?.cupTarget===cup.id))return
        if(!rack&&cup.place==='floor'&&perception(p,cupLanding(cup),true)<.42)return
        return physical(cup.id,[row(rack?'take':'pick',cup.id)],anchor)
      }
      return
    }
    const target=sourceTarget(frame,u,v,p.zone,shelfVisible)
    if(!target)return
    const {id,anchor}=target,source=cupSource(id)
    if((id==='bathVanity'||id==='familyBasin')&&!visiblePlace(p,id))return
    const rows=options(id,true)
    if(rows.length)return physical(id,rows,anchor)
  }
  function command(key,landing){
    if(key==='show'){
      requestAnimationFrame(()=>tray.firstElementChild?.focus({preventScroll:true}))
      return
    }
    const [action,id]=key.split('-')
    const c=cups.find(k=>k.id===id)
    if(action==='take'&&c?.place!=='kitchen')return
    if(action==='pick'&&(!c||flightOf(c)||!samePlace(p,c)||!['floor','table'].includes(c.place)))return
    const source=action==='fill'?cupSource(id):null
    if(action==='fill'&&(!source||!p.cupId||!options(id,true).some(a=>a.id==='cup-'+key)))return
    if(waterBlock(p,s.life)||action==='drink'&&!canDrink(held()))return
    if(!hooks.stowCamera())return toast(t('recording'))
    endTalk(w,p)
    hooks.clear()
    if(p.walking)w.player.stop()
    const start=()=>{
      if(!hooks.stowCamera())return toast(t('recording'))
      const issue=handleWater(s,w.player,action,landing??id,result=>{
        if(!result)hooks.waterChanged()
      })
      return !issue
    }
    const spot=landing??(c?.place==='floor'?c:null)
    if(spot){
      if(besideCup(p,spot))return start()
      const stand=placementStand(p,cupLanding(spot))??cupStand(spot)
      return move(stand,start)
    }
    if(source&&source.zone===p.zone)return move(source.stand??source.at,start)
    if(source)return reach(id,start)
    if(action==='pump')return reach('well',start)
    if(action==='take')return move(shelfStand(cups.indexOf(c)),start)
    if(action==='wash')return reach('basin',start)
    if(c?.place==='table'||action==='table')return reach('map',start)
    return start()
  }
  function put([x,y],height=0){
    if(!p.cupId||p.seat||!Number.isFinite(x+y+height))return false
    return command('floor',{x,y,height,zone:p.zone})
  }
  function update(frame,blocked){
    tray.hidden=!!blocked||!!waterBlock(p,s.life)||!canDrink(held())
    if(tray.hidden||tray.firstElementChild)return
    const button=actionButton(row('drink'))
    button.dataset.do='life-cup-drink'
    tray.append(button)
  }
  return {command,options,offer,put,update,close:()=>false}
}
