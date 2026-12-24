import {handleWater,heldCup,strokesLeft,besideCup,pumpCost,waterBlock,hydrated} from '../core/drinking.js'
import {endTalk} from '../core/small-talk.js'
import {perception} from '../core/senses.js'
import {samePlace} from '../core/grounds.js'
import {W,H} from '../render/lens.js'
import {tableFoot} from '../render/cup-positions.js'
import {msg} from '../languages.js'
import {icon} from '../icons.js'
import {$,btn} from './controls.js'
import {toast} from './paper.js'

const t=id=>msg('cup.'+id)
const row=(action,shape='cup',hint='',blocked=false)=>({id:'cup-'+action,shape,label:t(action),hint,blocked})
const destination={pump:'well',take:'cups',fill:'cups',wash:'cups',quench:'cups',table:'map'}

export function waterUI(s,w,hooks,reach,move){
  const p=w.player.person,cups=s.life.drinking.cups
  const tray=document.createElement('div')
  tray.id='cupTray'
  tray.hidden=true
  $('#lifeHud').append(tray)
  const access=document.createElement('div')
  access.id='waterAccess'
  access.innerHTML=btn('life-cup-quick','')+btn('life-cup-pump',icon('well')+t('wellShort'))
  access.lastElementChild.title=t('pump')
  $('#lifeHud').append(access)
  const markers=new Map()
  let expanded=false,picked='',last=''
  const held=()=>heldCup(s,p)
  const quick=c=>c?.dirty&&c.user!==p.id?'wash':c?.ml?'drink':'quench'
  function options(place){
    const c=held(),ready=cups.filter(k=>k.place==='kitchen').length
    const stock=t('water')+' × '+s.stock.water
    if(place==='well'){
      const n=strokesLeft(s)
      const tip=c?t('hands'):!n?t('dry'):s.people[p.id].energy<pumpCost?t('tired'):t('left')+' '+n+' · '+t('cost')+' −'+pumpCost
      return [row('pump','well',tip,!!c||!n||s.people[p.id].energy<pumpCost)]
    }
    if(place==='map'){
      const placed=cups.find(k=>k.place==='table')
      if(placed&&!c)return [{...row('pick','hand',amount(placed)),id:'cup-pick-'+placed.id}]
      return c?[row('table','cup',placed?t('occupied'):'',!!placed)]:[]
    }
    const reason=c?.dirty&&c.user!==p.id?t('dirty'):!c&&!ready?t('none'):!c?.ml&&s.stock.water<1?t('emptyStock'):''
    const drinkIssue=reason||(hydrated(s.people[p.id])?t('full'):'')
    const children=[row(c?.ml?'drink':'quench','cup',drinkIssue||(c?.ml?amount(c):stock),!!drinkIssue)]
    if(!c?.ml)children.push(row('fill','drop',reason||t('carry'),!!reason))
    if(c)children.push(row('wash','soap',c.ml?t('discard'):''))
    else children.push(row('take','cup',ready?t('clean')+' × '+ready:t('none'),!ready))
    return place==='cups'?children:[{id:'water',shape:'cup',label:t('cups'),children}]
  }
  function amount(c){return c.ml?c.ml+' ml':t(c.dirty?'used':'emptyCup')}
  function command(key){
    if(key==='quick')key=quick(held())
    if(key==='toggle'){expanded=!expanded;return}
    if(key.startsWith('show-')){
      picked=key.slice(5)
      return
    }
    const [action,id]=key.split('-')
    const c=cups.find(k=>k.id===id)
    if(action==='pick'&&(!c||!samePlace(p,c)||!['floor','table'].includes(c.place)))return toast(t('gone'))
    expanded=false;picked=''
    const block=waterBlock(p)
    if(block)return toast(t(block))
    if((action==='quench'||action==='drink')&&hydrated(s.people[p.id]))return toast(t('full'))
    if(!hooks.stowCamera())return toast(t('recording'))
    endTalk(w,p)
    hooks.clear()
    if(p.walking)w.player.stop()
    const start=()=>{
      if(!hooks.stowCamera())return toast(t('recording'))
      const issue=handleWater(s,w.player,action,id,result=>{
        if(result)return toast(t(result))
        hooks.waterChanged()
        toast(t('done.'+(action==='quench'?'drink':action)))
      },hooks.waterChanged)
      if(issue)toast(t(issue))
    }
    if(c?.place==='floor'){
      if(besideCup(p,c))start()
      else move([c.x,c.y],start)
    }else if(c?.place==='table')reach('map',start)
    else if(destination[action])reach(destination[action],start)
    else start()
  }
  function update(frame,blocked,marks){
    const c=held()
    const busy=blocked||!!waterBlock(p)
    access.hidden=busy
    const shortcut=access.firstElementChild,action=quick(c)
    if(shortcut.dataset.action!==action){
      shortcut.dataset.action=action
      shortcut.innerHTML=icon('cup')+t(action==='quench'?'kitchenShort':action==='wash'?'washShort':'drink')
      shortcut.title=t(action)
    }
    shortcut.disabled=!!busy
    access.lastElementChild.disabled=!!busy||!!c
    if(!c||busy)expanded=false
    tray.hidden=!c||busy
    if(c){
      const dirty=c.dirty&&c.user!==p.id
      const state=[c.id,c.ml,dirty,expanded,!!busy,c.dirty].join()
      if(last!==state){
        const item=(id,shape)=>btn('life-cup-'+id,icon(shape)+t(id))
        tray.innerHTML=(expanded?'<div class="cupChoices">'+
          (dirty?'':c.ml?item('drink','drop'):item('fill','drop'))+item('table','cup')+
          item('wash','soap')+item('floor','hand')+'</div>':'')+
          btn('life-cup-toggle',icon('cup')+(dirty?t('soiled'):amount(c))+' <i></i>')
        const b=tray.lastElementChild
        b.setAttribute('aria-expanded',String(expanded))
        b.disabled=!!busy
        last=state
      }
    }
    for(const cup of cups){
      let mark=markers.get(cup.id)
      const onTable=cup.place==='table'
      if((!onTable&&cup.place!=='floor')||p.zone!==cup.zone||perception(p,cup,true)<.42){
        if(mark)mark.hidden=true
        if(picked===cup.id)picked=''
        continue
      }
      if(!mark){
        mark=document.createElement('button')
        mark.className='floorCup'
        mark.innerHTML=icon('cup')+'<span></span>'
        $('#places').append(mark)
        markers.set(cup.id,mark)
      }
      const [u,v]=onTable?tableFoot():[cup.x,cup.y]
      const a=frame[cup.zone],x=a.x+u*a.scale,y=a.y+v*a.scale
      mark.dataset.place=cup.place
      mark.hidden=!!busy||!!c||w.all.some(h=>h.active?.cupTarget===cup.id)||x<20||x>W-20||y<100||y>H-60
      if(mark.hidden){if(picked===cup.id)picked='';continue}
      const open=picked===cup.id
      const action='life-cup-'+(open?'pick-':'show-')+cup.id
      if(mark.dataset.do!==action){
        mark.dataset.do=action
        mark.setAttribute('aria-label',t('pick'))
        mark.setAttribute('aria-expanded',String(open))
        const text=mark.querySelector('span')
        text.hidden=!open
        if(open)text.textContent=t('pick')+' · '+amount(cup)
      }
      const pad=26,offset=open?100:pad
      const spots=[[0,-pad],[0,pad],[offset,-pad],[-offset,-pad],[0,3*pad],[0,-3*pad]]
      const [dx,dy]=spots.find(([u,v])=>x+u>=offset&&x+u<=W-offset&&y+v>=80&&y+v<H-65&&
        marks.every(([mx,my])=>Math.abs(my-y-v)>pad*2||Math.abs(mx-x-u)>pad+offset))||spots[0]
      const center=Math.max(offset,Math.min(W-offset,x+dx))
      mark.style.left=center/W*100+'%'
      mark.style.top=(y+dy)/H*100+'%'
      marks.push([center,y+dy])
    }
  }
  return {command,options,update,close(){
    const open=expanded||!!picked
    expanded=false;picked=''
    return open
  }}
}
