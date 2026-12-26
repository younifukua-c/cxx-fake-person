import {group} from './estate-craft.js'
import {trackHandle} from './house-reach.js'
import {smooth} from '../core/gait.js'
import {windowState} from '../core/home-windows.js'

// Each house owns its own leaf and cord transforms. Multiple views can
// render a single save at different times without sharing mutable meshes.
const installations=new WeakMap()
function pulls(a,parent,window){
  const {id,handle:[x,z,y],high,low,facade}=window
  const length=high+11-y,side=facade?-1:1
  const pair=group(parent,x,high+11,z)
  pair.name=id+' pulls'
  const {rod,oval,beam}=a
  const brass=0xb48348
  const out=side*8-z
  // Short brackets above the curtain track and the deep sink return.
  rod(pair,'iron',0x5b4227,[0,0,out],[0,0,0],1.7)
  if(Math.abs(out)>40)rod(pair,'iron',0x58412c,[0,-Math.min(high-low-15,42),out],[0,0,out*.35],1.1)
  beam(pair,'brass',brass,0,0,0,13,4,4)
  const grips={}
  for(const part of ['sash','curtain']){
    const line=group(pair,part==='sash'?-4:4)
    rod(line,'linen',0xc49e6b,[0,0,0],[0,-length,0],.57)
    const handle=group(line,0,-length)
    handle.name=id+' '+part+' pull'
    rod(handle,'brass',brass,[0,-4,0],[0,6,0],1.4)
    oval(handle,'wood',part==='sash'?0x795133:0xc59359,0,-3,0,2.5,4,2.5)
    grips[part]={line,handle}
  }
  return (person,progress)=>{
    for(const part in grips){
      const {line,handle}=grips[part]
      const active=person?.active?.windowPart===part
      line.scale.y=1+(active?progress*13/length:0)
      if(active)trackHandle(person.active.homeReach,handle)
    }
  }
}

export function fitWindow(a,parent,window,panes,curtain,shade,section){
  const {id}=window
  const pull=pulls(a,parent,window)
  const frame=panes.parent
  frame.userData.windowId=id
  let last,raised=1,drawn=1
  function update(time,life,people){
    const p=people.find(p=>p.active?.fixture===id)
    const action=p?.active
    const u=action?.started?p.phase/action.duration:0
    pull(p,smooth(.28,.65,u)*(1-smooth(.72,.93,u)))
    const saved=windowState(life,id)
    const delta=last==null||time<last?1:Math.max(0,time-last)*3
    function position(key,value){
      if(action?.started&&action.windowPart===key){
        const slide=smooth(.28,.79,u)
        return action.opening?slide:1-slide
      }
      const target=Number(saved[key])
      return value+Math.max(-delta,Math.min(delta,target-value))
    }
    raised=position('sash',raised)
    drawn=position('curtain',drawn)
    frame.userData.sash=raised
    frame.userData.curtain=drawn
    panes.position.y=raised*panes.userData.travel
    curtain(drawn)
    shade?.(raised)
    section?.(raised,drawn)
    last=time
  }
  if(!installations.has(a))installations.set(a,[])
  installations.get(a).push(update)
  update(0,null,[])
  last=undefined
}

export function advanceWindows(a,time,life,people=[]){
  for(const update of installations.get(a)??[])update(time,life,people)
}
