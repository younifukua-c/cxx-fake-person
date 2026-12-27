import {depth} from '../core/country-space.js'
import {areas} from '../core/grounds.js'
import {feet,walkY} from '../core/walk-plane.js'
import {throughWall} from '../core/room-sight.js'
import {bitePlant,canBite} from '../core/held-plant.js'
import {setDown} from '../core/hand-placement.js'
import {msg} from '../languages.js'

function beside(p){
  const {zone}=p,area=areas[zone]
  if(!area||p.seat||p.onLoft)return
  for(let i=0;i<8;i++){
    const angle=p.heading+Math.ceil(i/2)*(i%2?-1:1)*Math.PI/4
    const x=p.x+48*Math.cos(angle),v=feet(p)+48*depth*Math.sin(angle)
    const y=walkY(x,v,zone)
    if(!area.walkable([x,y])||!area.clear([p.x,p.y],[x,y]))continue
    if(zone!=='hall'||!throughWall([p.x,feet(p)],[x,v]))return {zone,x,y,height:0}
  }
}

export function plantActions(s,actor,life,save,action){
  const p=actor.person,item=p.heldPlant
  if(!item||p.active)return
  const {id,bites}=item
  function ready(){
    if(!life.free()||life.work.valid()||p.active||p.heldPlant!==item||item.bites!==bites||!life.stowCamera())return false
    if(p.walking)actor.stop()
    return true
  }
  if(!item.rejected)action('eatPlant',msg('field.eatPlant'),()=>{
    if(!ready()||!canBite(s,p))return
    if(actor.perform('handleItem',1.52,()=>{
      if(bitePlant(s,p,id,bites))save()
    },p.seat)!==false&&p.active)p.active.plantBite={id,bites,bad:item.toxic||item.rejectAt===bites+1}
  },item.kind==='fruit'?'fruit':'hand')
  if(!p.seat&&!p.onLoft)action('dropHeld',msg('field.dropPlant'),()=>{
    if(!ready())return
    const spot=beside(p)
    if(!spot)return
    actor.face(spot)
    if(actor.perform('handleItem',1.06,()=>{
      if(setDown(s,p,{kind:'plant',id},spot))save()
    })!==false&&p.active)p.active.homeReach={x:spot.x,y:feet(spot),h:5,groundLeaf:true}
  })
}
