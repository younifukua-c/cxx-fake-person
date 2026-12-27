import {icon} from '../icons.js'
import {actionButton,availableAction} from './action-button.js'
import {onBathPanel} from './door-target.js'
import {onPorchPanel} from './porch-ground.js'
import {kitchenLayout,kitchenStations,pantryIcon,counterHeight,fridgeHeight,hoodLift,counterLift} from '../core/kitchen-layout.js'
import {bedroomItems,mattressTop,bedsideTop,drawerGrip} from '../core/bedroom-layout.js'
import {bathFixtures,primaryFixtures,bathCaddy,vanityRim} from '../core/wash-layout.js'
import {homeWindows} from '../core/home-windows.js'
import {centimeters} from '../core/home-scale.js'
import {depth} from '../core/country-space.js'
import {wellFoot} from '../core/well-site.js'
import {planPoint} from '../core/plan-angle.js'
import {msg} from '../languages.js'
import {visiblePlace,placeZone,roomPoints} from '../core/interaction-range.js'
import {sites} from '../core/grounds.js'
import {television} from '../core/estate-layout.js'
import {furniture,seats} from '../core/furniture.js'
import {shelfFoot,tableFoot,diningTableHeight} from '../render/cup-positions.js'
import {cushionPoint} from '../render/actor-contacts.js'
import {height} from '../core/gait.js'
import {feet} from '../core/room.js'
import {W,H,clamp} from '../render/lens.js'
import {$} from './controls.js'
import {localized} from './localized-view.js'

// Selectable marks and the art below them have distinct lifetimes. The TV
// and radio stay in the room even when the player's gaze moves away.
const fixtures={
  ...Object.fromEntries(Object.entries({...primaryFixtures,...bathFixtures}).map(([id,item])=>[id,item.icon])),
  pantry:pantryIcon,
  ...Object.fromEntries(Object.entries(kitchenStations).map(([id,item])=>[id,item.icon])),
  ...Object.fromEntries(Object.entries(bedroomItems).map(([id,item])=>[id,item.icon])),
  phone:['phone','heat.phone',1263,552],tv:['screen','place.tv',...television.screen],
  radio:['radio','place.radio',1337,514],kitchen:['pot','kitchen',...kitchenLayout.pot],
  cups:['cup','cup.cups',...shelfFoot(1.5)],
  ledger:['book','ledger',1151,517],rates:['list','heat.rates',1362,432],
  drawer:['drawer','drawer',1005,399],store:['crate','supplyBox',302,748],
  stove:['stove','stove',350,411],
  map:['dining','place.table',...tableFoot()],
  ...Object.fromEntries(Object.entries(seats).map(([id,seat])=>[id,['chair','place.seat',...seat.pad]]))
}
const buildings={
  river:['drop','yard.river'],fishing:['fish','yard.fishing'],woodlot:['axe','yard.woodlot'],
  indoor:['toilet','place.indoor'],shed:['outhouse','heat.shed'],
  garden:['sprout','heat.garden'],
  gate:['gate','heat.gate'],well:['well','cup.well']
}
const objects={...fixtures,...buildings}
const directTargets=new Set(['familyDoor','twinDoor','primaryDoor','cups','pantry'])
const rise=Math.sqrt(1-depth*depth)
const surfaceHeight={
  kitchen:counterHeight,basin:counterHeight,board:counterHeight+3,cups:counterHeight,
  pantry:counterHeight+30,fridge:fridgeHeight/2,hood:179+hoodLift+counterLift,
  bathTub:bathCaddy.height,primaryTub:bathCaddy.height,primaryWC:centimeters(43),
  bathVanity:10/rise,familyBasin:vanityRim,map:diningTableHeight,tv:television.height,
  phone:(furniture.desk?.shape?.height??100)+12,ledger:(furniture.desk?.shape?.height??100)+6,
  drawer:60,radio:65,well:(wellFoot[1]-sites.well.iconAt[1])/rise,shed:130
}
const bedroomHeight={closet:107,light:bedsideTop+40,drawer:drawerGrip,bed:mattressTop+7,tools:85}

// The old illustration markers already include a vertical offset.
// Restore the footprint before rotating, then apply that same offset.
function pinRise(id){
  const opening=homeWindows[id],seat=seats[id],item=bedroomItems[id]
  if(opening)return (opening.facade?opening.low:(opening.low+opening.high)/2)*rise
  if(seat)return (seat.surface??(id==='stool'?63:57.5))*rise
  if(primaryFixtures[id]?.mode||bathFixtures[id]?.mode)return (bathCaddy.height+15)*rise
  return (item?.grip?.h??bedroomHeight[item?.kind]??surfaceHeight[id]??0)*rise
}
const t=k=>msg('place.'+k)

export function placeMenu(s,w,actions,run){
  const hero=w.player.person,root=$('#placeMenu'),places=$('#places'),props=$('#props')
  const markers=new Map()
  let current='',category='',signature='',options=[],anchor
  let panelWidth=0,panelHeight=0,keeperX=0,lastSize=''
  root.hidden=true
  places.replaceChildren()
  props.replaceChildren()
  for(const [id,[shape,,x,y]] of Object.entries(objects)){
    const el=document.createElement('button')
    el.hidden=true
    el.className='placeMark'
    el.setAttribute('aria-controls','placeMenu')
    el.setAttribute('aria-expanded','false')
    el.innerHTML=icon(shape)
    if(Object.hasOwn(roomPoints,id))el.dataset.item=id
    else{
      el.dataset.site=id
      el.dataset.do='life-place-'+id
    }
    let appliance
    if(id==='tv'||id==='radio'){
      appliance=document.createElement('div')
      appliance.dataset.appliance=id
      appliance.setAttribute('aria-hidden','true')
      appliance.innerHTML='<i></i>'
      props.append(appliance)
    }
    places.append(el)
    markers.set(id,{el,appliance,at:fixtures[id]?[x,y]:sites[id].iconAt||sites[id].at})
  }

  function caption(id,mark){
    mark.el.setAttribute('aria-label',msg(mark.ready?'heat.table':objects[id][1]))
  }
  localized(places,()=>{
    for(const [id,mark] of markers)caption(id,mark)
    if(!current)return
    const focus=root.contains(document.activeElement)&&document.activeElement.dataset.do
    const scroll=root.querySelector('.placeRows').scrollTop
    signature=''
    fill()
    if(!current)return
    position()
    root.querySelector('.placeRows').scrollTop=scroll
    if(focus)root.querySelector('[data-do="'+focus+'"]')?.focus({preventScroll:true})
  })
  function setMeal(ready){
    const table=markers.get('map')
    if(!!table.ready===ready)return
    table.ready=ready
    table.el.innerHTML=icon(ready?'bowl':fixtures.map[0])
    caption('map',table)
    table.el.classList.toggle('mealReady',ready)
  }
  function close(){
    if(current)markers.get(current).el.setAttribute('aria-expanded','false')
    current=category=signature=''
    options=[]
    root.hidden=true
    root.replaceChildren()
  }
  function choices(id){
    return markers.has(id)?(actions(id)??[]).filter(availableAction):[]
  }
  function navigation(command,shape,label){
    const button=document.createElement('button')
    button.type='button'
    button.dataset.do='life-'+command
    button.ariaLabel=t(label)
    button.innerHTML=icon(shape)
    return button
  }
  function fill(){
    const groups=choices(current)
    if(!groups.length)return close()
    const group=category&&groups.find(row=>row.id===category&&row.children)
    if(!group)category=''
    options=group?group.children.filter(availableAction):groups
    const name=group?group.label:msg(anchor.ready?'heat.table':objects[current][1])
    const state=JSON.stringify([current,category,name,options,hero.seat])
    if(state===signature)return
    signature=state
    lastSize=''
    root.removeAttribute('aria-labelledby')
    root.ariaLabel=name
    const head=document.createElement('div'),rows=document.createElement('div')
    head.className='placeHead'
    rows.className='placeRows'
    if(group)head.append(navigation('up','back','back'))
    head.append(navigation('dismiss','close','close'))
    options.forEach((row,i)=>{
      const stand=row.id==='seat'&&hero.seat===current
      const button=actionButton(stand?{...row,glyph:'stand'}:row,i)
      button.dataset.do='life-'+(row.children?'group-':'choose-')+row.id
      rows.append(button)
    })
    root.replaceChildren(head,rows)
  }
  function open(id,group=''){
    close()
    current=id
    category=group
    anchor=markers.get(id)
    if(eyeAvailable){anchor.x=W*.54;anchor.y=H*.51}
    anchor.el.setAttribute('aria-expanded','true')
    fill()
    if(!current)return
    root.hidden=false
    position()
  }
  function position(){
    if(!current)return
    const size=window.innerWidth+'x'+window.innerHeight
    if(lastSize!==size){
      if(!places.clientWidth)return
      panelWidth=root.offsetWidth/places.clientWidth*100
      panelHeight=root.offsetHeight/places.clientHeight*100
      lastSize=size
    }
    const width=panelWidth,height=panelHeight
    const x=anchor.x/W*100,y=anchor.y/H*100
    const right=x+width+3<99&&(keeperX<=anchor.x||x<width+3)
    root.style.left=clamp(right?x+2.25:x-width-2.25,1,99-width)+'%'
    root.style.top=clamp(y-height*.5,11,89-height)+'%'
  }
  function back(){
    if(category){category='';fill();position()}
    else close()
  }
  function invoke(id,key,group){
    if(hiddenByWall(id)||!markers.has(id))return
    const rows=choices(id)
    const parent=group&&rows.find(row=>row.id===group)
    if(group&&(!parent?.children||parent.blocked||parent.done))return
    const row=(parent?parent.children:rows).find(row=>row.id===key)
    if(!availableAction(row))return
    if(row.children)open(id,key)
    else run(id,key)
  }
  function command(key){
    if(!current)return
    if(key==='dismiss'){close();return}
    if(key==='up'){back();return}
    const before=category
    fill()
    if(!current||before!==category)return
    const row=options.find(r=>key===(r.children?'group-':'choose-')+r.id)
    if(!row)return
    if(row.children){category=row.id;fill();position();return}
    const target=current
    close()
    run(target,row.id)
  }
  let clipped,eyeAvailable
  const hiddenByWall=id=>!!clipped?.has(id)
  function update(frame,free,hideStore,blocked,atEntrance,hiddenPlaces){
    clipped=hiddenPlaces
    const idle=free&&!blocked&&!hero.active&&!hero.holding&&!hero.rising
    const available=id=>idle&&!hiddenByWall(id)&&!(hideStore&&id==='store')&&!(id==='gate'&&atEntrance)&&
      (!seats[id]||w.player.available(id))&&visiblePlace(hero,id)
    // First person picks in 3D. Only the selected menu needs a screen
    // anchor. Resolve other objects on demand without laying out hidden pins.
    eyeAvailable=frame.eyes?available:null
    if(eyeAvailable){
      keeperX=W/2
      if(current){
        if(!available(current))close()
        else{fill();position()}
      }
      return []
    }
    const fHero=frame[hero.zone]
    const [px,py]=planPoint(fHero,hero.x,feet(hero))
    keeperX=px
    const margin=22+42*fHero.scale,top=py-height(hero)*fHero.scale-18
    const faces=w.all.filter(p=>p!==hero&&!p.absent&&!p.private&&p.zone===hero.zone&&p.visibility>=.42)
      .map(p=>planPoint(fHero,p.x,feet(p),height(p)*.86))
    const radius=Math.max(19,Math.min(36,27*W/(2*Math.min(window.innerWidth,window.innerHeight*W/H))))
    const covered=(x,y)=>onBathPanel(hero,frame,x,y)||onPorchPanel(s.life,hero,frame,x,y)
    const used=[]
    for(const [id,mark] of markers){
      const {el,at,appliance}=mark
      // Door handles, mugs and jars own their projected hit area in the plan view.
      if(directTargets.has(id)){el.hidden=true;continue}
      const f=frame[placeZone(id)]
      const ownSeat=seats[id]&&hero.seat===id
      const pin=ownSeat&&hero.seatContact&&hero.gait?.seat?cushionPoint(hero):at
      const lift=f.angle?pinRise(id):0
      const [x,y]=planPoint(f,pin[0],pin[1]+lift,lift)
      if(appliance){
        appliance.style.left=x/W*100+'%'
        appliance.style.top=y/H*100+'%'
        appliance.style.setProperty('--size',f.scale)
      }
      mark.x=x
      const minY=x>W*.38&&x<W*.59?128:96
      mark.y=clamp(y,minY+radius,H-85-radius)
      el.hidden=!(x>0&&x<W&&y>0&&y<H&&available(id))||covered(x,y)
      if(el.hidden)continue
      // Keep the marker off the keeper's face and out of other hit areas.
      // Test sight BEFORE moving the UI, so moving a dot cannot reveal a prop.
      const shift=Math.max(margin,2*radius)
      const seat=seats[id]
      const body=seat&&py-y<height(hero)*f.scale*.55?20*f.scale:margin
      const safe=(cx,cy)=>cx>=radius&&cx<=W-radius&&cy>=minY+radius&&cy<=H-85-radius&&
        (ownSeat||Math.abs(cx-px)>=body-1||cy<top||cy>py+radius)&&
        faces.every(([u,v])=>Math.hypot(cx-u,cy-v)>radius+24*fHero.scale)&&
        used.every(([u,v])=>Math.hypot(cx-u,cy-v)>=radius*2)&&!covered(cx,cy)
      const center=clamp(x,radius,W-radius),gap=radius*2+3
      // Keep short moves within the cushion or tabletop, never on the aisle.
      const edge=seat?Math.min(seat.hit[0]-4,17)*f.scale:0
      const offsets=seat?[[0,0],[-edge,0],[edge,0]]:
        id==='map'?[[0,-12*f.scale],[58*f.scale,-16*f.scale],[-45*f.scale,-7*f.scale]]:
        [[0,0],[0,-gap],[0,gap],[-shift,0],[shift,0],[-shift,-gap],[shift,-gap],
        [-shift,gap],[shift,gap],[-2*shift,0],[2*shift,0]]
      const pinned=seat||id==='map'
      if(pinned){mark.y=y;mark.x=x}
      const start=pinned?x:center
      const fit=offsets.find(([u,v])=>safe(start+u,mark.y+v))
      if(!fit&&(pinned&&!ownSeat&&current!==id||covered(start,mark.y))){el.hidden=true;continue}
      const [dx,dy]=fit||[0,0]
      mark.x=start+dx
      mark.y+=dy
      used.push([mark.x,mark.y])
      el.style.left=mark.x/W*100+'%'
      el.style.top=mark.y/H*100+'%'
    }
    if(current){
      if(anchor.el.hidden)close()
      else{fill();position()}
    }
    return used
  }
  return {open,close,command,invoke,back,update,setMeal,hiddenByWall,showing:()=>!!current,
    selected:id=>id===current,known:id=>markers.has(id),choices,
    shown:id=>eyeAvailable?markers.has(id)&&eyeAvailable(id):markers.get(id)?.el.hidden===false}
}
