import {msg} from '../languages.js'
import {jarOption} from './seasoning.js'
import {atGate} from '../core/grounds.js'
import {seats} from '../core/furniture.js'
import {wateringCup} from '../core/tree-work.js'
import {treeHint} from './tree-work.js'

export function single(key,id,shape,label,run,anchor){
  return {key,rows:[{id,shape,label,run}],anchor}
}

export function personOffer(person,hero,walkTo,watch){
  const {id}=person
  const hit=single('person:'+id,'talk','talk',msg('talk'),()=>walkTo(id==='gu'?'visitor':id))
  // An outside visitor can only be examined from the iron gate.
  if(person.zone!=='outside'||atGate(hero)){
    hit.rows.push({id:'watch',shape:'eye',label:msg('watch'),run:()=>watch(id)})
  }
  const zone=person.zone,side=hero.zone
  return {...hit,person:id,reachable:()=>!person.private&&!person.absent&&!(person.visibility<.42)&&
    person.zone===zone&&hero.zone===side&&(zone!=='outside'||!hit.rows[1]||atGate(hero))}
}

export function doorOffer({id,open,anchor},farm){
  const verb=open?'closeDoor':'openDoor'
  const tap=()=>farm.operate(id,open)
  return {...single('door:'+id,verb,'door',msg('place.'+verb),tap,anchor),precise:true,tap}
}

export function passageOffer({id,anchor},life){
  const tap=()=>life.passDoor(id)
  return {...single('door:'+id,'openDoor','door',msg('place.openDoor'),tap,anchor),precise:true,tap}
}

export function homeOffer(item,run){
  const id=item.kind==='light'?(item.candle?(item.on?'blow':'light'):(item.on?'switchOff':'switchOn')):
    item.action??(item.kind==='flower'?'pluck':'pickUp')
  const shape=({rinse:'soap',scoop:'drop',pour:'drop',stack:'crate',lift:'hand',return:'back'})[id]??'hand'
  const hit=single('home:'+item.id+':'+(item.part??''),id,shape,item.hint,run,item.anchor)
  if(item.part==='switch'){hit.precise=true;hit.tap=run}
  return hit
}

export function spiceOffer(s,p,jar,life){
  const row=jarOption(s,p,jar.id)
  const tap=()=>life.takeJar(jar.id,row.id)
  return {key:'jar:'+jar.id,anchor:[jar.x,jar.y],below:jar.below,clearance:jar.clearance,
    precise:true,tap,rows:[{...row,run:tap}]}
}

export function selfOffer(field,torch){
  const rows=[]
  field.ownActions((id,label,run)=>rows.push({id,label,run,shape:'hand',
    glyph:id==='torch'?(torch?.on?'torchOff':'torchOn'):id}))
  return {key:'self',rows}
}

export function treeOffer(s,p,tree,run){
  const shape=tree.fruit?'sprout':!tree.rack&&wateringCup(s,p,tree)?'drop':
    tree.tree?.fruit&&(tree.crown||!s.life.timber?.axe)?'walk':'axe'
  return single('tree:'+(tree.fruit?.id??tree.tree?.id??'rack'),tree.fruit?'harvest':'tree',shape,treeHint(s,tree,p),run)
}

export function placeOffer(life,hero,id){
  const key='place:'+id
  const inspect=()=>life.inspect(id)
  if(id==='primaryMirror')return single(key,id,'eye',msg('self.mirror'),inspect)
  if(['exit','home','pen','barn','primaryDoor','familyDoor','twinDoor'].includes(id))return
  const menu=life.menu
  if(!menu.known(id)||menu.hiddenByWall(id)||!menu.shown(id))return
  // Offer concrete actions directly. A question with consequences still needs
  // an explicit confirmation, even when the pointer is already on the object.
  function choice(row,group){
    return {...row,glyph:seats[id]&&hero.seat===id?'stand':row.id,run(){
      if(menu.shown(id))life.inspect(id,null,row.id,group)
    }}
  }
  const rows=menu.choices(id).flatMap(row=>{
    if(row.done)return []
    if(!row.children||row.children.some(child=>child.id==='confirm'))return [choice(row)]
    return row.blocked?[]:row.children.filter(child=>!child.done).map(child=>choice(child,row.id))
  })
  return {key,rows}
}

export function pinOffer(mark,life,p){
  const {site,item,do:command}=mark.dataset
  if(site||item)return placeOffer(life,p,site??item)
  const title=mark.getAttribute('aria-label')
  if(!command||!title)return
  if(command.startsWith('life-cup-')){
    const key=command.replace(/^life-cup-(show|pick)-/,'cup-pick-')
    return single(key,'pickUp','hand',title,()=>life.command(key))
  }
  if(!command.startsWith('life-farm-'))return
  const id=command.slice('life-farm-'.length)
  return single(command,mark.dataset.glyph??id,mark.dataset.shape,title,()=>life.command('farm-'+id))
}
