import * as T from '/three/three.module.js'
import {contact} from './interior-craft.js'
import {stoneWell,wellFoot,crankHandle,axleFoot,crankPhase} from './stone-well.js'
import {enamelCup,fraction} from './enamel-cup.js'
import {shelfFoot,tableFoot} from './cup-positions.js'
import {stops} from '../core/room.js'
import {smooth} from '../core/gait.js'
import {clipStructure} from './lodge-occlusion.js'

// Coordinates here are the projected bases, never navigation targets.
const levels=8
export function cupFoot(cup,cups,table){
  if(cup.place==='floor')return [cup.x,cup.y]
  const slot=cups.indexOf(cup)
  if(cup.place==='table')return table
  return shelfFoot(slot)
}

// The simulation changes ownership only when the action finishes. Project
// the transfer without moving a saved cup or allocating a second vessel.
export function movingCups(cups,people,placing,table){
  if(!cups)return
  let result=cups
  for(const p of people){
    const action=p.cupMotion
    // The free patch of floor is decided at contact by the simulation.
    // Finish the reach towards that exact patch, then let the hand open.
    const drop=placing.get(p)
    if(drop){
      const c=cups.find(c=>c.id===drop.id)
      const age=p.elapsed-drop.time
      if(!action&&c?.place==='floor'&&c.zone===p.zone&&age>=0&&age<.21&&
        !p.absent&&!p.private&&!p.holding&&!p.transfer&&!p.phonePose&&!p.serving){
        if(result===cups)result=cups.slice()
        result[cups.indexOf(c)]={...c,holder:p.id,place:'hand',destination:'floor',
          contact:cupFoot(c,cups,table),settle:smooth(0,.21,age)}
        continue
      }
      placing.delete(p)
    }
    if(!['take','set','wash'].includes(action)||p.absent||p.private)continue
    const near=([x,y],r)=>p.zone==='hall'&&Math.hypot(p.x-x,p.y-y)<r
    let cup=cups.find(c=>c.holder===p.id)
    if(action==='set'||action==='wash'){
      if(!cup)continue
      const destination=action==='wash'?'kitchen':p.active?.cupAction||
        (p.seat?.startsWith('dining-')||near(stops.map,55)?'table':'floor')
      const landing=p.active?.cupLanding
      const contact=landing?[landing.x,landing.y]:destination==='floor'?null:destination==='table'?table:cupFoot(cup,cups,table)
      if(destination==='floor'&&!landing)placing.set(p,{time:p.elapsed,id:cup.id})
      if(result===cups)result=cups.slice()
      result[cups.indexOf(cup)]={...cup,destination,contact,height:landing?.height}
      continue
    }
    if(cup)continue
    const target=p.active?.cupTarget
    if(target){
      cup=cups.find(c=>c.id===target&&c.place!=='hand')
      if(!cup)continue
    }
    if(!cup&&action==='take'){
      const range=c=>Math.hypot(p.x-c.x,p.y-c.y)
      cup=cups.filter(c=>c.zone===p.zone&&c.place==='floor'&&range(c)<86)
        .sort((a,b)=>range(a)-range(b))[0]
      if(!cup&&(near(stops.map,55)||p.seat?.startsWith('dining-')))cup=cups.find(c=>c.place==='table')
    }
    if(!cup&&near(stops.mother,55))cup=cups.find(c=>c.place==='kitchen')
    if(!cup||result[cups.indexOf(cup)]!==cup)continue
    if(result===cups)result=cups.slice()
    result[cups.indexOf(cup)]={...cup,pickup:cup.place,holder:p.id,
      contact:cupFoot(cup,cups,table),place:p.cupProgress<.32?cup.place:'hand'}
  }
  return result
}
export function waterModels(render,clip,layout){
  const cache=new Map()
  const placing=new WeakMap()
  const tablePoint=()=>tableFoot(layout)
  let well,model,crank,pin
  function paintCup(c,cup,cups){
    const [x,y]=cupFoot(cup,cups,tablePoint())
    if(!Number.isFinite(x+y))return
    const amount=Math.ceil(fraction(cup)*levels)
    const state=amount+(cup.dirty?levels+1:0)
    let image=cache.get(state)
    if(!image){
      const base=new T.Group()
      model??=enamelCup(base)
      base.add(model.root)
      model.root.rotation.y=.47
      model.fill(amount/levels,cup.dirty)
      contact(base,0,0,0,48,39)
      base.scale.setScalar(.208)
      image=render(base,false,false)
      cache.set(state,image)
    }
    c.save()
    if(cup.place==='floor'&&cup.zone==='hall'){
      clipStructure(c,cup.x,cup.y)
      clip(c,cup)
    }
    image.paint(c,x,y)
    c.restore()
  }
  function paint(c,cups,zone,people){
    if(zone==='yard'){
      well??=render(stoneWell(),true,false)
      well.paint(c,...wellFoot)
      const angle=crankPhase(people?.find(p=>p.zone==='yard'&&!p.absent&&(p.cupMotion==='pump'||p.active?.cupSource==='well')))
      crank??=crankHandle()
      if(!pin||angle!==crank.lever.rotation.x){
        crank.lever.rotation.x=angle
        pin=render(crank.root,false,false)
      }
      pin.paint(c,...axleFoot)
    }
    if(zone==='hall')for(const cup of cups||[]){
      if(cup.place==='kitchen'||cup.place==='table')paintCup(c,cup,cups)
    }
  }
  return {paint,paintCup,movingCups:(cups,people)=>movingCups(cups,people,placing,tablePoint())}
}
