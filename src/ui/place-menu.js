import {icon} from '../icons.js'
import {msg} from '../languages.js'
import {visiblePlace,placeZone,roomPoints} from '../core/interaction-range.js'
import {sites} from '../core/grounds.js'
import {television} from '../core/estate-layout.js'
import {seats} from '../core/furniture.js'
import {shelfFoot} from '../render/cup-positions.js'
import {surface} from '../core/temperature.js'
import {height} from '../core/gait.js'
import {feet} from '../core/room.js'
import {W,H,clamp} from '../render/lens.js'
import {$} from './controls.js'

// Selectable marks and the art below them have distinct lifetimes. The TV
// and radio stay in the room even when the player's gaze moves away.
const fixtures={
  phone:['phone','heat.phone',1263,552],tv:['screen','place.tv',...television.screen],
  radio:['radio','place.radio',1337,514],kitchen:['pot','kitchen',685,180],
  cups:['cup','cup.cups',...shelfFoot(1.5)],
  ledger:['book','ledger',1151,517],rates:['list','heat.rates',1362,432],
  drawer:['drawer','drawer',1005,399],store:['crate','supplyBox',357,712],
  exit:['door','place.front',1370,626],stove:['stove','stove',350,411],
  map:['dining','place.table',810,298],
  ...Object.fromEntries(Object.entries(seats).map(([id,seat])=>[id,['chair','place.seat',...seat.pad]]))
}
const buildings={
  river:['drop','yard.river'],fishing:['fish','yard.fishing'],woodlot:['axe','yard.woodlot'],
  indoor:['toilet','place.indoor'],shed:['outhouse','heat.shed'],home:['door','yard.home'],
  garden:['sprout','heat.garden'],pen:['feather','heat.pen'],barn:['barn','heat.barn'],
  gate:['gate','heat.gate'],well:['well','cup.well']
}
const objects={...fixtures,...buildings}
const t=k=>msg('place.'+k)
const esc=v=>String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')

export function placeMenu(s,w,actions,run){
  const hero=w.player.person,root=$('#placeMenu'),places=$('#places'),props=$('#props')
  const markers=new Map()
  let current='',category='',signature='',options=[],anchor,lastTemp=''
  let panelWidth=0,panelHeight=0,keeperX=0,lastSize=''
  root.hidden=true
  places.replaceChildren()
  props.replaceChildren()
  for(const [id,[shape,label,x,y]] of Object.entries(objects)){
    const el=document.createElement('button')
    el.hidden=true
    el.className='placeMark'
    el.setAttribute('aria-label',msg(label))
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

  function setMeal(ready){
    const table=markers.get('map')
    if(!!table.ready===ready)return
    table.ready=ready
    table.el.innerHTML=icon(ready?'bowl':fixtures.map[0])
    table.el.setAttribute('aria-label',msg(ready?'heat.table':fixtures.map[1]))
    table.el.classList.toggle('mealReady',ready)
  }
  function close(){
    if(current)markers.get(current).el.setAttribute('aria-expanded','false')
    current=category=signature=''
    options=[]
    root.hidden=true
    root.replaceChildren()
  }
  function fill(){
    const [shape,label]=anchor.ready?['bowl','heat.table']:objects[current]
    const groups=actions(current)
    const group=category&&groups.find(row=>row.id===category&&row.children)
    if(!group)category=''
    options=group?group.children:groups
    const name=msg(label),temp=surface(s,anchor.ready?'table':current).toFixed(1)+' °C'
    const state=JSON.stringify([current,category,options])
    if(state===signature){
      if(lastTemp!==temp)root.querySelector('small').textContent=lastTemp=temp
      return
    }
    signature=state
    lastTemp=temp
    lastSize=''
    const title=group?esc(group.label):esc(name)
    const head=group?'<button data-do="life-up" aria-label="'+t('back')+'">'+icon('back')+'</button>':icon(shape)
    root.innerHTML='<div class="placeHead">'+head+'<strong id="placeTitle">'+title+'</strong><small>'+temp+
      '</small><button data-do="life-dismiss" aria-label="'+t('close')+'">'+icon('close')+'</button></div>'+
      '<div class="placeRows">'+options.map(({id,shape,label,hint,children,done,blocked})=>
        '<button data-do="life-'+(children?'group-':'choose-')+id+'"'+(done?' disabled':'')+
        (blocked?' aria-disabled="true"':'')+'>'+icon(done?'check':shape)+'<span>'+esc(label)+
        (hint?'<em>'+esc(hint)+'</em>':'')+'</span>'+(children?'<b aria-hidden="true">›</b>':'')+'</button>'
      ).join('')+'</div>'
  }
  function open(id,group=''){
    close()
    current=id
    category=group
    anchor=markers.get(id)
    anchor.el.setAttribute('aria-expanded','true')
    fill()
    root.hidden=false
    position()
  }
  function position(){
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
  function command(key){
    if(!current)return
    if(key==='dismiss'){close();return}
    if(key==='up'){back();return}
    const row=options.find(r=>key===(r.children?'group-':'choose-')+r.id)
    if(!row||row.done||row.blocked)return
    if(row.children){category=row.id;fill();position();return}
    const target=current
    close()
    run(target,row.id)
  }
  function update(frame,free,hideStore,blocked,atEntrance){
    const idle=free&&!blocked&&!hero.active&&!hero.holding&&!hero.rising
    const fHero=frame[hero.zone]
    const px=fHero.x+hero.x*fHero.scale,py=fHero.y+feet(hero)*fHero.scale
    keeperX=px
    const margin=22+42*fHero.scale,top=py-height(hero)*fHero.scale-18
    const faces=w.all.filter(p=>p!==hero&&!p.absent&&!p.private&&p.zone===hero.zone&&p.visibility>=.42)
      .map(p=>[fHero.x+p.x*fHero.scale,fHero.y+(feet(p)-height(p)*.86)*fHero.scale])
    const radius=Math.max(19,Math.min(36,27*W/(2*Math.min(window.innerWidth,window.innerHeight*W/H))))
    const used=[]
    for(const [id,mark] of markers){
      const {el,at,appliance}=mark
      const f=frame[placeZone(id)]
      const x=f.x+at[0]*f.scale,y=f.y+at[1]*f.scale
      if(appliance){
        appliance.style.left=x/W*100+'%'
        appliance.style.top=y/H*100+'%'
        appliance.style.setProperty('--size',f.scale)
      }
      mark.x=x
      const raised=appliance?40*f.scale+17:id==='cups'?12*f.scale+radius:0
      const minY=x>W*.38&&x<W*.59?128:96
      mark.y=clamp(y-raised,minY+radius,H-85-radius)
      const available=idle&&!(hideStore&&id==='store')&&!(id==='gate'&&atEntrance)&&
        (!seats[id]||w.player.available(id))&&
        visiblePlace(hero,id)&&x>0&&x<W&&y>0&&y<H
      el.hidden=!available
      if(!available)continue
      // Keep the marker off the keeper's face and out of other hit areas.
      // Test sight BEFORE moving the UI, so moving a dot cannot reveal a prop.
      const shift=Math.max(margin,2*radius)
      const safe=(cx,cy)=>cx>=radius&&cx<=W-radius&&cy>=minY+radius&&cy<=H-85-radius&&
        (Math.abs(cx-px)>=margin-1||cy<top||cy>py+radius)&&
        faces.every(([u,v])=>Math.hypot(cx-u,cy-v)>radius+24*fHero.scale)&&
        used.every(([u,v])=>Math.hypot(cx-u,cy-v)>=radius*2)
      const center=clamp(x,radius,W-radius),gap=radius*2+3
      const offsets=[[0,0],[0,-gap],[0,gap],[-shift,0],[shift,0],[-shift,-gap],[shift,-gap],
        [-shift,gap],[shift,gap],[-2*shift,0],[2*shift,0]]
      const [dx,dy]=offsets.find(([u,v])=>safe(center+u,mark.y+v))||[0,0]
      mark.x=center+dx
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
  return {open,close,command,back,update,setMeal,showing:()=>!!current,
    selected:id=>id===current,known:id=>markers.has(id),shown:id=>markers.get(id)?.el.hidden===false}
}
