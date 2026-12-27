import {project,depth} from '../render/estate-craft.js'
import {seats} from '../core/furniture.js'
import {bedrooms,mattresses,bedsideTop} from '../core/bedroom-layout.js'
import {homeWindows} from '../core/home-windows.js'
import {spices} from '../core/seasoning.js'
import {shelfItems} from '../core/house-items.js'
import {H} from '../render/lens.js'
import {tendWindowIvy} from './window-ivy.js'

// Select a physical fixture first. Arbitrary wall and floor hits must not
// fall through to the silhouette of a person projected behind it.
const fixtures={dining:'map',crate:'store',Well:'well',Crank:'well',
  ReceptionRadio:'radio',ParlourTV:'tv',pot:'kitchen','Vanity mirror':'bathVanity',
  'En suite door':'primaryDoor','Kitchen refrigerator':'fridge','Range hood':'hood',
  'Kitchen double sink':'basin','Pull-out faucet':'basin','Butcher block':'board',
  'Fire surround':'stove','Cleaning stand':'cleaningRack','Main bedroom door':'familyDoor',
  'Second bedroom door':'twinDoor','Bathroom door':'indoor','Water closet':'indoor',
  'Family mirror':'primaryMirror','Family washstand':'familyBasin','En suite toilet':'primaryWC','En suite bathtub':'primaryTub',
  Washstand:'bathVanity',Bathtub:'bathTub','family wardrobe':'familyCloset','twin wardrobe':'twinCloset',
  'family drawer tray':'familyDrawer','twin drawer tray':'twinDrawer',rail:'kitchen'}
const gear={'walking umbrella':'umbrella','field torch':'flashlight','waxed raincoat':'raincoat'}
const stocks={'Winter hay roll':'straw','Loft ladder':'ladder','Racked axe':'fieldaxe','Axe stand':'fieldaxe',
  'Stores ledger':'stores','Tied parcel':'parcel','Feed bin':'grain','Split kindling':'wood',
  'Cattle manger':'manger','Hen nest':'eggs','Scattered kernels':'scatter'}

// Several surfaces share one batched mesh. Resolve a part only in the
// coordinate system of the piece of furniture actually hit by the ray.
function part(hit,name){
  let node=hit.object
  while(node&&node.name!==name)node=node.parent
  if(!node)return
  const local=node.worldToLocal(hit.point.clone())
  if(name==='Bed'){
    const room=hit.names.includes('Main bedroom')?'family':'twin'
    const x=node.position.x+local.x
    if(Math.abs(x-bedrooms[room].table)<29&&local.z<68)
      return local.y>bedsideTop?room+'Light':room+'Drawer'
    return Object.keys(mattresses).find(id=>mattresses[id].room===room&&mattresses[id].axis===node.position.x)
  }
  if(name==='desk'){
    const base=node.children.find(o=>o.isGroup)
    if(!base)return
    const {x,y,z}=base.worldToLocal(hit.point.clone())
    if(y<86)return 'drawer'
    return x>51&&z<11?'phone':'ledger'
  }
  if(name==='Farmhouse kitchen'){
    const {x,y,z}=local
    if(x>30&&x<110&&y>91&&y<158&&z<-50)return 'pantry'
    if(y<=105&&z>-43)return x>=123&&x<=220?'basin':'kitchen'
  }
  if(name==='Office'&&local.x>122&&local.x<248&&local.y<178&&local.z>7)return 'drawer'
  if(name==='Store shelves'&&local.x>147&&local.x<343&&local.y<176&&local.z>7)return 'store'
}

function windowAt(hit){
  if(hit.windowId)return hit.windowId
  const pulls=hit.names.find(name=>name.endsWith(' pulls'))
  if(pulls)return pulls.slice(0,-6)
  const curtain=hit.object?.geometry?.name==='Window curtain'
  if(!curtain&&!hit.names.includes('North kitchen')&&!hit.names.includes('Wall by the stairs'))return
  for(const {id,point:[x,y],width,low,high} of Object.values(homeWindows)){
    if(hit.point.y<low-2||hit.point.y>high+16)continue
    if(Math.hypot(hit.point.x-x,hit.point.z-y/depth)<width/2+32)return id
  }
}
function place(hit){
  const windowId=windowAt(hit)
  if(windowId)return windowId
  for(const name of hit.names){
    if(Object.hasOwn(seats,name))return name
    if(Object.hasOwn(fixtures,name))return fixtures[name]
    if(spices.includes(name))return 'pantry'
    if(name.startsWith('Mug_'))return 'cups'
    if(name.startsWith('Household '))return 'cleaningRack'
    if(name==='Shampoo'||name==='Body wash'){
      const master=hit.names.includes('En suite bathtub')
      return name==='Shampoo'?(master?'primaryShampoo':'shampoo'):(master?'primaryGel':'gel')
    }
    if(['Bed','desk','Farmhouse kitchen','Office','Store shelves'].includes(name))return part(hit,name)
  }
}

// Wall plates are tagged, but working shades and candles share materials
// with unrelated objects. Match only a nearby bulb on the same fixture.
function lampAt(hit,fixtures){
  if(hit.lightId)return fixtures.find(f=>f.id===hit.lightId)
  if(hit.floor||hit.yard)return
  for(let assembly=hit.object?.parent;assembly&&!assembly.isScene;assembly=assembly.parent){
    for(const source of assembly.children){
      if(!source.isPointLight||source.userData.appliance)continue
      const bulb=source.getWorldPosition(hit.point.clone())
      if(bulb.distanceTo(hit.point)>(source.distance===96?39:28))continue
      const [u,v]=project(bulb)
      const lamp=fixtures.find(f=>!f.hidden&&Math.abs(f.u-u)<.01&&Math.abs(f.v-v)<.01)
      if(lamp)return lamp
    }
  }
}

export function eyeActions(room,run,actor,{life,visit,walkTo,sitHere,field,home,props}){
  const {eyes}=room
  function at(hit){
    const {x,y,scale}=room.frame().hall
    const [u,v]=project(hit.point)
    return [x+u*scale,y+v*scale]
  }
  function direct(hit){
    if(hit.yard&&(hit.object?.userData?.litter||hit.names.includes('Fallen leaves')||
      hit.floor&&field?.leaves?.aiming())){
      const leaf=field?.leaves?.offer(...at(hit),hit.object?.userData?.leafIds?.[hit.instanceId])
      if(leaf){leaf.tap();return true}
    }
    if(hit.id){
      walkTo(hit.id==='gu'?'visitor':hit.id)
      return true
    }
    if(hit.names.includes('Front door')){
      life.inspect(actor.person.zone==='hall'?'exit':'home')
      return true
    }
    const lamp=lampAt(hit,props.fixtures??[])
    if(lamp){home.approach(lamp);return true}
    for(const name of hit.names){
      if(name.startsWith('Mug_')){
        const cup=run.life?.drinking?.cups[Number(name.slice(4))]
        if(cup)life.water.command((cup.place==='kitchen'?'take-':'pick-')+cup.id)
        return true
      }
      if(name==='Drinking kettle'&&actor.person.cupId){
        life.water.command('fill-kitchen')
        return true
      }
      if(name.startsWith('Rain cask ')&&actor.person.cupId){
        const action=life.water.options(name.slice('Rain cask '.length))[0]
        if(action){action.run();return true}
      }
      if(name==='South window ivy')return tendWindowIvy(run,actor,life,visit,props)
      const stop=name.startsWith('Hay allowance ')?'straw':name.startsWith('Loft hay ')?'loft':
        Object.hasOwn(stocks,name)&&stocks[name]
      if(stop){
        life.farm.use(stop)
        return true
      }
      if(Object.hasOwn(gear,name)){
        const item=run.life.gear?.[gear[name]]
        if(item&&!item.carrier&&!item.held&&!item.storedIn)home.approach(item)
        else if(item?.storedIn)life.inspect(item.storedIn)
        return true
      }
      if(name.startsWith('house item ')){
        const id=name.slice('house item '.length)
        if(!shelfItems.includes(id))return true
        const item=run.life.houseItems?.[id]
        if(item?.zone&&!item.carrier)home.approach({...item,id,kind:'loose',height:6})
        else if(!item?.carrier)life.inspect(id==='lighter'?'twinDrawer':id)
        return true
      }
    }
    const id=place(hit)
    if(id){
      if(Object.hasOwn(seats,id))sitHere(id)
      else if(id==='primaryMirror'||life.menu.known(id))life.inspect(id)
      return true
    }
    if(hit.floor){
      if(actor.person.onLoft&&hit.yard)return false
      const {zone,local}=hit.floor
      visit.showActions(false)
      life.menu.close()
      props.cancel()
      life.cross(zone,()=>actor.go(local))
      return true
    }
    // Only the outdoor picking rules need the projected work-site map.
    // A wall without an action must never be a route to another room.
    return !hit.yard||hit.names.includes('Entry porch')
  }
  function context(u,v){
    if(field?.leaves?.cancel())return
    const hit=eyes.hit(u,v)
    if(hit?.id){
      walkTo(hit.id==='gu'?'visitor':hit.id)
      return
    }
    if(hit?.yard)return field.context(...at(hit),hit.object?.userData?.leafIds?.[hit.instanceId])
    if(!hit||v>H*.75)field.self()
  }
  return {at,direct,context}
}
