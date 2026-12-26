import {homeWindows,windowState,windowIssue,setWindow} from '../core/home-windows.js'
import {feet} from '../core/walk-plane.js'
import {msg} from '../languages.js'
import {toast} from './paper.js'

const commands={
  openSash:['sash',true],closeSash:['sash',false],
  openCurtain:['curtain',true],closeCurtain:['curtain',false]
}
const notice=reason=>msg(reason==='changed'?'window.changed':'bedroom.'+reason)
export function windowOptions(life,p,id){
  const {sash,curtain}=windowState(life,id)
  return [sash?'closeSash':'openSash',curtain?'closeCurtain':'openCurtain'].map(key=>{
    const [part,open]=commands[key]
    const reason=windowIssue(life,p,id,part,open,false)
    return {id:key,shape:part==='sash'?'window':'curtain',label:msg('window.'+key),
      blocked:!!reason,hint:reason&&notice(reason)}
  })
}

export function operateWindow(life,player,id,key,hooks,move){
  if(!Object.hasOwn(commands,key))return false
  const [part,open]=commands[key],p=player.person
  const {at,control}=homeWindows[id]
  function ready(near){
    const issue=windowIssue(life,p,id,part,open,near)
    if(issue)toast(notice(issue))
    return !issue
  }
  if(!ready(false))return true
  if(!hooks.stowCamera()){toast(msg('cup.recording'));return true}
  move(at,()=>{
    if(!ready(true))return
    player.face({x:control.x,y:p.y+control.y-feet(p)})
    player.perform('handleItem',1.55,()=>{
      if(ready(true)&&setWindow(life,id,part,open))hooks.save()
    })
    if(p.active)Object.assign(p.active,{fixture:id,windowPart:part,opening:open,homeReach:{moving:true}})
  })
  return true
}
