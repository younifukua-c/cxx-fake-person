import {areas} from '../core/grounds.js'
import {feet,walkY} from '../core/walk-plane.js'
import {depth} from '../core/country-space.js'
import {furniture} from '../core/furniture.js'
import {planPoint,planLocal} from '../core/plan-angle.js'
import {leafGrip} from '../core/leaf-gather.js'
import {throughWall} from '../core/room-sight.js'
import {heldForPlacement,placementStand,canRetrieve,retrieve,setDown,throwHeld} from '../core/hand-placement.js'
import {throwStand} from '../core/hand-flight.js'
import {diningTable} from '../render/dining-layout.js'
import {msg} from '../languages.js'

const up=Math.sqrt(1-depth*depth)
const text=(take,id)=>msg(id==='leaf'?(take?'field.pickLeaf':'field.dropLeaf'):
  take?'house.take':'house.drop').replace('{item}','').trim()

// Work on the horizontal top, then transform the contact back to the
// walking grid. A tilted plan must not put a mug on the floor behind it.
export function tableLanding(frame,u,v){
  const {height,yaw,width,depth:length}=diningTable
  const [x,y]=planLocal(frame,u,v,height*up)
  const [a,b]=furniture.dining.origin
  const dx=x-a-diningTable.x,dz=(y-b)/depth-diningTable.z
  const c=Math.cos(yaw),s=Math.sin(yaw)
  if(Math.abs(dx*c-dz*s)>width/2-8||Math.abs(dx*s+dz*c)>length/2-8)return
  return {zone:'hall',x,y:walkY(x,y,'hall'),height}
}

export function handPlacement(s,room,actor,life,field,save){
  const p=actor.person
  function handle(spot,held){
    if(!life.free()||life.work.valid()||!life.stowCamera())return
    const goal=placementStand(p,spot)
    if(!goal)return
    life.menu.close()
    actor.go(goal,()=>{
      if(!life.free()||life.work.valid()||p.zone!==spot.zone)return
      actor.face(spot)
      if(actor.perform('handleItem',1.12,()=>{
        const changed=held?setDown(s,p,held,spot):retrieve(s,p,spot)
        if(changed)save()
      })!==false&&p.active){
        const kind=held?.kind??spot.kind
        const ground=!spot.height&&['leaf','plant','supply'].includes(kind)
        const grip=ground&&spot.zone==='yard'?leafGrip(p,spot):{x:spot.x,y:feet(spot),h:spot.height||0,groundLeaf:ground}
        if(kind!=='leaf')grip.h+=6
        p.active.homeReach=grip
      }
    })
  }
  function toss(held,spot){
    if(!life.free()||life.work.valid()||!life.stowCamera())return
    const goal=throwStand(p,held,spot)
    if(!goal)return
    life.menu.close()
    function start(){
      const now=heldForPlacement(s.life,p)
      if(!life.free()||life.work.valid()||p.zone!==spot.zone||now?.id!==held.id||now.kind!==held.kind)return
      actor.face(spot)
      if(actor.perform('handleItem',.72,()=>{
        if(throwHeld(s,p,held,spot))save()
      })!==false&&p.active)p.active.throwItem={...spot,...held}
    }
    if(p.x===goal[0]&&p.y===goal[1]){
      actor.stop()
      start()
    }else actor.go(goal,start)
  }
  function pickup(u,v){
    const f=room.frame()[p.zone]
    if(!s.life.placed||!f)return
    let hit,anchor,best=1
    for(const item of Object.values(s.life.placed)){
      if(item.zone!==p.zone||!canRetrieve(s.life,p,item))continue
      if(p.zone==='hall'&&throughWall([p.x,feet(p)],[item.x,feet(item)]))continue
      const [x,y]=planPoint(f,item.x,feet(item),((item.height||0)+6)*up)
      const r=Math.max(10,(item.kind==='feed'?22:14)*f.scale)
      const d=((u-x)/r)**2+((v-y)/r)**2
      if(d<best){hit=item;anchor=[x,y];best=d}
    }
    if(!hit)return
    const tap=()=>handle(hit)
    return {key:'placed:'+hit.key,anchor,precise:true,tap,
      rows:[{id:'pickUp',shape:'hand',glyph:({leaf:'pickLeaf',jar:'takeBottle'})[hit.kind],label:text(true,hit.kind),run:tap}]}
  }
  function pin(u,v,zone,[x,y],surface=false){
    const held=heldForPlacement(s.life,p)
    if(!held||p.zone!==zone||p.seat||!life.free()||life.work.valid()||field.leaves.aiming())return false
    let spot
    if(surface){
      if(zone!=='hall'||!['jar','cup','leaf','plant','supply'].includes(held.kind)||life.menu.hiddenByWall('map'))return false
      spot=tableLanding(room.frame().hall,u,v)
      if(!spot)return false
    }else{
      spot={x,y:walkY(x,y,zone),zone,height:0}
      if(!areas[zone]?.walkable([x,spot.y]))return false
    }
    if(!placementStand(p,spot))return false
    const run=()=>{
      if(p.zone!==zone)return
      if(held.kind==='cup'){
        if(p.cupId===held.id)life.water.put([spot.x,feet(spot)-spot.height*up],spot.height)
      }else handle(spot,held)
    }
    const id=held.kind==='leaf'?'dropLeaf':'dropHeld'
    const rows=[{id,shape:'hand',glyph:({cup:'cup-drop',jar:'returnBottle'})[held.kind],label:text(false,held.kind),run}]
    if(!surface&&throwStand(p,held,spot))rows.push({id:'throwItem',shape:'hand',label:msg('field.throwItem'),run:()=>toss(held,spot)})
    return field.pin({zone,x:spot.x,y:feet(spot),height:spot.height/.56,drop:true},rows)
  }
  return {pin,pickup}
}
