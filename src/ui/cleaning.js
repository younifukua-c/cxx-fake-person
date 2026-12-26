import {cleaningRack} from '../core/house-stations.js'
import {heldCleaner,rackIssue,changeCleaner,finishFloor,floorHeading} from '../core/floor-care.js'
import {msg} from '../languages.js'
import {toast} from './paper.js'

const text=key=>msg('house.'+key)
export const cleaningLabel=id=>text(id==='broom'?'sweepHere':'mopHere')

export function cleaningOptions(life,p){
  const current=heldCleaner(life,p)
  if(current)return [{id:'hangTool',shape:'back',label:text('hangTool')}]
  return Object.keys(cleaningRack).map(id=>{
    const issue=rackIssue(life,p,id,true)
    return {id,shape:id==='broom'?'broom':'drop',label:text(id==='broom'?'takeBroom':'takeMop'),
      blocked:!!issue,hint:issue?msg(issue):''}
  })
}

export function operateCleaner(s,actor,key,hooks,move){
  const p=actor.person,take=key!=='hangTool'
  const id=take?key:heldCleaner(s.life,p)
  const issue=rackIssue(s.life,p,id,take)
  if(issue){toast(msg(issue));return true}
  if(!hooks.stowCamera()){toast(msg('cup.recording'));return true}
  const {stand,at}=cleaningRack[id]
  move(stand,()=>{
    const problem=rackIssue(s.life,p,id,take,true)
    if(problem)return toast(msg(problem))
    actor.face({x:at[0],y:at[1]})
    actor.perform('handleItem',1,()=>{
      const failure=changeCleaner(s,p,id,take)
      if(failure)return toast(msg(failure))
      hooks.save()
      if(take)toast(text('toolHint'))
    })
    if(p.active)p.active.floorTool={tool:take?null:id,reach:at}
  })
  return true
}

export function cleanHere(s,actor,save){
  const p=actor.person,tool=heldCleaner(s.life,p)
  if(!tool||p.active||p.recovery||p.private||p.bed)return
  if(p.zone!=='hall'||p.seat||p.rising)return toast(text('indoorFloor'))
  const heading=floorHeading([p.x,p.y],tool,p.heading)
  if(heading===undefined)return toast(text('needSpace'))
  if(p.walking)actor.stop()
  p.target=heading
  actor.perform('handleItem',4.5,()=>{
    if(finishFloor(s,p,tool)){
      save()
      toast(text('floorDone'))
    }
  })
  if(p.active)p.active.floorTool={tool,cleaning:true}
}
