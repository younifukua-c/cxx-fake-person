import {icon} from '../icons.js'
import {msg} from '../languages.js'
import {visiblePlace,placeZone,roomPoints} from '../core/interaction-range.js'
import {sites} from '../core/grounds.js'
import {surface} from '../core/temperature.js'
import {height} from '../core/gait.js'
import {feet} from '../core/room.js'
import {W,H,clamp} from '../render/lens.js'
import {$} from './controls.js'

// Selectable marks and the art below them have distinct lifetimes. The TV
// and radio stay in the room even when the player's gaze moves away.
const fixtures={
  phone:['phone','heat.phone',1263,552],tv:['screen','place.tv',891,412],
  radio:['radio','place.radio',1337,514],kitchen:['stove','kitchen',649,193],
  drawer:['drawer','drawer',1005,399],store:['crate','supplyBox',357,712],
  exit:['door','place.front',1370,626],stove:['stove','stove',350,411],
  map:['map','tableMap',810,326]
}
const buildings={
  indoor:['drop','place.indoor'],shed:['drop','heat.shed'],home:['door','yard.home'],
  garden:['sprout','heat.garden'],pen:['feather','heat.pen'],barn:['barn','heat.barn'],
  gate:['key','heat.gate']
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
    table.el.innerHTML=icon(ready?'bowl':'map')
    table.el.setAttribute('aria-label',msg(ready?'heat.table':'tableMap'))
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
      mark.y=y-(appliance?40*f.scale+17:0)
      const available=idle&&!(hideStore&&id==='store')&&!(id==='gate'&&atEntrance)&&
        visiblePlace(hero,id)&&x>26&&x<W-26&&mark.y>92&&mark.y<H-96
      el.hidden=!available
      if(!available)continue
      // Keep the marker off the keeper's face and out of other hit areas.
      // Test sight BEFORE moving the UI, so moving a dot cannot reveal a prop.
      const shift=Math.max(margin,2*radius)
      const offsets=[0,-shift,shift,-shift*2,shift*2]
      const safe=offsets.map(dx=>x+dx).find(cx=>
        cx>radius&&cx<W-radius&&
        (Math.abs(cx-px)>=margin-1||mark.y<top||mark.y>py+radius)&&
        used.every(([u,v])=>Math.hypot(cx-u,mark.y-v)>=radius*2))
      mark.x=safe??x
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
