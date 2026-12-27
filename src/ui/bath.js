import {bathMode,doses,missingDose,washAtBasin} from '../core/bath-care.js'
import {handsBusy} from '../core/drinking.js'
import {placePoint} from '../core/interaction-range.js'
import {bathFixtures,bathroomFloor,bathroomPassage,familyBasin,primaryFixtures,primaryLanding} from '../core/wash-layout.js'
import {bathroomEntry} from '../core/estate-layout.js'
import {floorClearance} from '../core/navigation.js'
import {inPrimaryBath} from '../core/primary-bath.js'
import {feet,walkY} from '../core/walk-plane.js'
import {msg} from '../languages.js'
import {toast} from './paper.js'

const t=key=>msg('bath.'+key)
const row=(id,shape='soap')=>({id:'care-'+id,shape,label:t(id)})
const sharedBath=floorClearance(bathroomFloor,[])
export function bathOptions(life,fixture){
  const room=primaryFixtures[fixture]?'primary':'indoor'
  const selected=(primaryFixtures[fixture]??bathFixtures[fixture])?.mode
  const choices=(selected?[selected,'full']:['rinse','hair','bathe','full']).map(mode=>{
    const {uses}=bathMode(mode)
    const hint=uses.map(key=>t(key)+' × '+doses(life,key,room))
    return {...row(mode,uses.length?'soap':'drop'),blocked:!!missingDose(life,mode,room),
      hint:hint.join(' · ')||t('fresh')}
  })
  return {id:'bathing',shape:'drop',label:t('tub'),children:choices}
}
export const basinOptions=()=>[row('hands'),row('face','drop')]

// Approaching a menu must not let a player bypass the privacy queue.
export function browsingPoint(id,plan){
  if(Object.hasOwn(primaryFixtures,id)&&(plan.primary||plan.primaryQueue?.length))return 'primaryDoor'
  if(Object.hasOwn(bathFixtures,id)&&(plan.indoor||plan.indoorQueue?.length))return 'indoor'
  return id
}

export function useCare(s,w,id,key,hooks,move,interact){
  const p=w.player.person,mode=key.slice(5)
  const primary=primaryFixtures[id]
  if(id==='indoor'&&mode==='cross'){
    if(p.zone!=='hall')return
    // The walk polygon spans both sides of the sill. Only its inner half counts as occupied space.
    if(sharedBath.walkable([p.x,p.y])&&bathroomPassage.local(p.x,feet(p))[1]<0)
      return move(bathroomEntry.at)
    if(s.life.plan.indoor||s.life.plan.indoorQueue?.length)return toast(msg('yard.busy'))
    const [x,y]=bathroomPassage.point(0,-86)
    return move([x,walkY(x,y,'hall')])
  }
  if(id==='primaryDoor'){
    const inside=inPrimaryBath(p.x,feet(p))
    if(!inside&&(s.life.plan.primary||s.life.plan.primaryQueue?.length))return toast(msg('yard.busy'))
    return move(primaryLanding(!inside))
  }
  if(handsBusy(p)||p.active)return toast(msg('cup.hands'))
  if(!hooks.stowCamera())return toast(msg('cup.recording'))
  if(id==='primaryWC'&&mode==='toilet')return interact('primary',mode)
  const selected=(primary??bathFixtures[id])?.mode
  if((id==='indoor'||id==='bathTub'||id==='primaryTub'||selected&&(selected===mode||mode==='full'))&&bathMode(mode))
    return interact(primary?'primary':'indoor',mode)
  if(!['basin','familyBasin'].includes(id))return
  const at=placePoint(id)
  move(at,()=>{
    if(handsBusy(p)||p.active||Math.hypot(p.x-at[0],p.y-at[1])>6)return toast(msg('yard.away'))
    const [x,y]=id==='familyBasin'?familyBasin.origin:[at[0]-15,at[1]-88]
    w.player.face({x,y})
    w.player.perform('wash',mode==='face'?4.8:3.1,()=>{
      if(!washAtBasin(s,p,id,mode))return toast(msg('yard.away'))
      hooks.save()
      toast(t('done'))
    })
    if(p.active)p.active.washing=id
  })
}
