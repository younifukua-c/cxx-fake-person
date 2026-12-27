import {leafAt,leafAction,leafStand,leafGrip,finishLeaf,putDownSpot,sweepPlan,broomPass,finishSweep} from '../core/leaf-gather.js'
import {planLocal} from '../core/plan-angle.js'
import {toast} from './paper.js'
import {msg} from '../languages.js'

const text=key=>msg('field.'+key)
const outOfReach=()=>toast(text('leafAway'))
const blocked=()=>toast(msg('cup.hands'))

// Commit only once the person has finished reaching or sweeping. Cancelling
// the walk drops the callback, so no reservation survives a change of plan.
export function leafGather(s,actor,life,room,save){
  const p=actor.person
  let selected
  const available=()=>!p.active&&life.free()&&!life.work.valid()
  function handle(action,item){
    function reach(){
      if(!available()||leafAction(s,p)!==action)return blocked()
      actor.face(item)
      if(actor.perform('handleItem',1.12,()=>{
        if(!finishLeaf(s,p,action,item))return outOfReach()
        save()
      })!==false)p.active.homeReach=leafGrip(p,item)
    }
    if(action==='dropLeaf')return reach()
    const goal=leafStand(p,item)
    if(!goal)return outOfReach()
    actor.go(goal,reach)
  }
  function sweep(item,to){
    const plan=sweepPlan(s,p,item,to)
    if(!plan)return toast(text('sweepSpace'))
    let step=0
    function next(){
      if(step===plan.length)return
      const leg=plan[step++]
      actor.go([leg.at.x,leg.at.y],()=>{
        if(!available())return
        const pass=broomPass(s,p,leg)
        if(!pass)return outOfReach()
        p.target=leg.face
        if(actor.perform('handleItem',1.55,()=>{
          if(!finishSweep(s,p,pass))return outOfReach()
          save()
          next()
        })!==false)p.active.floorTool={tool:'broom',cleaning:true,leafSweep:pass}
      })
    }
    next()
  }
  function choose(action,item){
    if(action==='dropLeaf'&&p.zone!=='yard')return toast(text('outdoors'))
    if(!available()||leafAction(s,p)!==action)return blocked()
    if(!life.stowCamera())return toast(msg('cup.recording'))
    life.menu.close()
    if(action==='sweepLeaves'){
      if(p.walking)actor.stop()
      selected=item
      return
    }
    if(action==='dropLeaf'){
      if(item?.id!==p.heldLeaf?.id)return
      if(p.walking)actor.stop()
      const at=putDownSpot(p)
      if(!at||p.seat)return outOfReach()
      item={...item,...at}
    }
    handle(action,item)
  }
  function offer(u,v,leafId){
    const f=room.frame().yard
    if(!f||p.zone!=='yard'||!available())return
    const action=leafAction(s,p)
    if(!action||action==='dropLeaf')return
    const [x,y]=planLocal(f,u,v)
    const source=selected
    const item=source??leafAt(s,p,x,y,f.scale,leafId,f.angle)
    if(!item)return
    const id=source?'pileHere':action
    const tap=()=>{
      if(source){
        if(selected!==source)return
        selected=null
        if(available())sweep(source,{x,y})
      }else choose(action,item)
    }
    const shape=action==='pickLeaf'?'leaf':'broom'
    const key=id+':'+item.id+(source?':'+Math.round(x/5)+','+Math.round(y/3):'')
    return {key,rows:[{id,shape,label:text(id),run:tap}],tap,item}
  }
  function own(action){
    const item=p.heldLeaf,id=item?'dropLeaf':leafAction(s,p)
    if(id==='dropLeaf'&&p.zone==='yard')action(id,text(id),()=>choose(id,item))
    else return false
    return true
  }
  function cancel(){
    if(!selected)return false
    selected=null
    return true
  }
  function refresh(blocked){
    if(selected&&(blocked||!available()||life.menu.showing()||leafAction(s,p)!=='sweepLeaves'))cancel()
  }
  return {own,offer,cancel,refresh,aiming:()=>!!selected}
}
