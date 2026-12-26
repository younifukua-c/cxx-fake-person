import {atHome,carriedItem,dropMisplaced,itemGrip,itemHome,operateItem,shelfIssue,useShelf} from '../core/house-items.js'
import {depth} from '../core/country-space.js'
import {areas} from '../core/grounds.js'
import {feet} from '../core/walk-plane.js'
import {msg} from '../languages.js'
import {toast} from './paper.js'
import {heldCleaner} from '../core/floor-care.js'
import {cleanHere,cleaningLabel} from './cleaning.js'

const t=id=>msg('house.'+id)
const name=id=>id==='twinDrawer'?'lighter':id
const isBook=id=>id==='fieldGuide'||id==='recipeBook'
function actions(s,p,id){
  const {life}=s
  const use=id==='firstAid'?'treat':id==='lighter'?(life.houseItems[id].on?'snuff':'ignite'):
    life.reading?.[id]?'next':'read'
  const hint=id==='firstAid'?t('med').replace('{n}',s.stock.med):''
  const issue=id==='firstAid'&&(!s.stock.med?'empty':s.people[p.id].health>=100?'healthy':'')
  return [{id:'useHeld',shape:id==='firstAid'?'heart':id==='lighter'?'stove':'book',
    label:t(use),hint:issue?t(issue):hint,blocked:!!issue},
    {id:'dropHeld',shape:'hand',label:t('drop').replace('{item}',t(id))}]
}

export function shelfActions(s,p,place){
  const id=name(place),life=s.life
  const take=atHome(life,id),current=carriedItem(life,p)
  if(id==='lighter'&&!life.bedrooms?.open?.twinDrawer)return []
  if(!take&&current!==id)return id==='lighter'?[]:[{id:'missing',shape:'hand',label:t('away'),blocked:true}]
  const issue=shelfIssue(life,p,id,take,false)
  const row={id:take?'takeItem':'returnItem',shape:take?'hand':'back',
    label:t(take?'take':'put').replace('{item}',t(id)),blocked:!!issue}
  if(issue)row.hint=msg('bedroom.'+issue)
  return take?[row]:[...actions(s,p,id),row]
}

function use(s,actor,id,key,save,note){
  const p=actor.person
  if(carriedItem(s.life,p)!==id||p.active||p.recovery)return
  if(p.walking)actor.stop()
  if(key==='dropHeld'){
    const here=[p.x,p.y],area=areas[p.zone]
    const at=area.nearest([p.x+55*Math.cos(p.heading),p.y+55*depth*Math.sin(p.heading)])
    if(p.seat||p.onLoft||!area.clear(here,at))return toast(t('stand'))
    actor.perform('handleItem',1.1,()=>{
      if(carriedItem(s.life,p)===id&&dropMisplaced(s.life,p,at))save()
    })
    if(p.active)p.active.homeReach={x:at[0],y:feet({zone:p.zone,x:at[0],y:at[1]}),h:6}
    return
  }
  actor.perform('look',isBook(id)?1.6:.95,()=>{
    if(!operateItem(s,p,id))return toast(t(id==='firstAid'?'unavailable':'away'))
    save()
    if(isBook(id)){
      const page=s.life.reading[id]
      note(t(id)+' · '+page+' / 3',t(id+page))
    }else if(id==='firstAid')toast(t('treated'))
    else toast(t(s.life.houseItems[id].on?'lit':'out'))
  },p.seat)
  if(p.active)p.active.itemUse=id
}

export function shelfAction(s,actor,place,key,hooks,move){
  const {life}=s,p=actor.person,id=name(place)
  if(!shelfActions(s,p,place).some(row=>row.id===key&&!row.blocked))return false
  if(!hooks.stowCamera()){toast(msg('cup.recording'));return true}
  if(key==='useHeld'||key==='dropHeld'){
    use(s,actor,id,key,hooks.save,hooks.note)
    return true
  }
  const take=key==='takeItem'
  move(itemHome(id),()=>{
    const problem=shelfIssue(life,p,id,take)
    if(problem)return toast(msg('bedroom.'+problem))
    const grip=itemGrip(id)
    actor.face({x:grip.x,y:p.y+grip.y-feet(p)})
    actor.perform('handleItem',1.18,()=>{
      const issue=useShelf(life,p,id,take)
      if(issue)return toast(msg('bedroom.'+issue))
      hooks.save()
      if(take)toast(t('inHand').replace('{item}',t(id)))
    })
    if(p.active)p.active.homeReach=grip
  })
  return true
}

export function pocketActions(s,actor,life,save,action){
  const tool=heldCleaner(s.life,actor.person)
  if(tool)return action('cleanFloor',cleaningLabel(tool),()=>cleanHere(s,actor,save))
  const id=carriedItem(s.life,actor.person)
  if(!id)return
  for(const row of actions(s,actor.person,id)){
    action(row.id,row.label,()=>{
      if(row.blocked)return toast(row.hint)
      if(!life.stowCamera())return toast(msg('cup.recording'))
      use(s,actor,id,row.id,save,life.note)
    })
  }
}
