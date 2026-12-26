import {bathMode,doses,missingDose,washAtBasin} from '../core/bath-care.js'
import {handsBusy} from '../core/drinking.js'
import {placePoint} from '../core/interaction-range.js'
import {bathFixtures,familyBasin} from '../core/wash-layout.js'
import {msg} from '../languages.js'
import {toast} from './paper.js'

const t=key=>msg('bath.'+key)
const row=(id,shape='soap')=>({id:'care-'+id,shape,label:t(id)})
export function bathOptions(life,fixture){
  const selected=bathFixtures[fixture]?.mode
  const choices=(selected?[selected,'full']:['rinse','hair','bathe','full']).map(mode=>{
    const {uses}=bathMode(mode)
    const hint=uses.map(key=>t(key)+' × '+doses(life,key))
    return {...row(mode,uses.length?'soap':'drop'),blocked:!!missingDose(life,mode),
      hint:hint.join(' · ')||t('fresh')}
  })
  return {id:'bathing',shape:'drop',label:t('tub'),children:choices}
}
export const basinOptions=()=>[row('hands'),row('face','drop')]

// Approaching a menu must not let a player bypass the privacy queue.
export function browsingPoint(id,plan){
  if(Object.hasOwn(bathFixtures,id)&&(plan.indoor||plan.indoorQueue?.length))return 'indoor'
  return id
}

export function useCare(s,w,id,key,hooks,move,interact){
  const p=w.player.person,mode=key.slice(5)
  if(handsBusy(p)||p.active)return toast(msg('cup.hands'))
  if(!hooks.stowCamera())return toast(msg('cup.recording'))
  const selected=bathFixtures[id]?.mode
  if((id==='indoor'||id==='bathTub'||selected&&(selected===mode||mode==='full'))&&bathMode(mode))
    return interact('indoor',mode)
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
