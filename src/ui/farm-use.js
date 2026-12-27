import {barnCut,barnHit,barnStops,inBarn,loftLanding} from '../core/barn-space.js'
import {climb,loftFloor,loftProjection} from '../core/barn-ladder.js'
import {feedAt,feedSpots,feedStatus} from '../core/livestock.js'
import {animalAt,penObservation} from '../core/pen-visit.js'
import {tubAt} from '../core/pen-water.js'
import {sites,door,yard} from '../core/grounds.js'
import {depth} from '../core/country-space.js'
import {ironEntry} from '../core/property-line.js'
import {hayBarn} from '../core/estate-layout.js'
import {perception} from '../core/senses.js'
import {doorAmount,doorStand,canOperateDoor,closeDoor} from '../core/doorways.js'
import {icon} from '../icons.js'
import {msg} from '../languages.js'
import {W,H} from '../render/lens.js'
import {toast} from './paper.js'
import {axeLabel} from './tree-work.js'

const t=id=>msg('yard.'+id)
const stations={...barnStops,manger:feedSpots.hay,scatter:feedSpots.grain,eggs:feedSpots.eggs,patrol:barnStops.entry}
const shapes={straw:'leaf',grain:'rice',wood:'axe',fieldaxe:'axe',stores:'crate',parcel:'mail',
  ladder:'ladder',loft:'leaf',manger:'leaf',scatter:'rice',eggs:'egg',patrol:'eye'}
const penParts=['manger','scatter','eggs']
const proximity=(p,[x,y])=>Math.hypot(x-p.x,(y-p.y)/depth)
const inside=p=>p.zone==='yard'&&barnCut(p.x,p.y)
const landing=p=>p.zone==='yard'&&inBarn(p.x,p.y)
const rackJob=(p,id)=>{
  if(id==='straw'||id==='loft')return p.feedCarry==='hay'?'returnHay':'straw'
  if(id==='grain'&&p.feedCarry==='grain')return 'returnGrain'
  return id==='manger'?'feed':id
}

export function farmUse(s,w,hooks,work,town,cross,move,menu){
  const actor=w.player,p=actor.person
  const marks=new Map()
  const places=document.getElementById('places')
  const fixtures=Object.keys(shapes)
  const doors=['front','gate','barn']
  for(const id of [...fixtures,...doors]){
    const el=document.createElement('button')
    el.className='placeMark'
    el.hidden=true
    el.dataset.do='life-farm-'+id
    el.innerHTML=icon(shapes[id]??'door')
    places.append(el)
    marks.set(id,el)
  }
  function hit(x,y){
    if(tubAt(x,y))return ''
    if(inside(p)){
      const key=barnHit(x,y)
      if(key)return key
    }
    const food=feedAt(x,y)
    if(food)return food==='grain'?'scatter':food==='hay'?'manger':'eggs'
    return ''
  }
  function label(id){
    if(id==='patrol')return msg('rounds')+hooks.patrolAt('barn').time
    if(doors.includes(id))return t('close'+id)
    if(id==='ladder')return t(p.onLoft?'descend':'ascend')
    if(id==='fieldaxe')return axeLabel(s)
    if(id==='parcel'||id==='stores')return t(id)
    const job=rackJob(p,id)
    if(job==='straw'||job==='grain'){
      const food=feedStatus(s.life,s.day)
      const n=job==='grain'?food.stock.grain:id==='loft'?food.loftHay:food.floorHay
      return t(job)+' · '+n
    }
    return job?t(job):''
  }
  function update(frame,idle,occupied){
    // Eye-level actions use the object hit in the scene. The projected
    // buttons in #places belong exclusively to the floor plan.
    if(frame.eyes)return
    const f=frame[p.zone]
    const radius=28
    const px=f.x+p.x*f.scale,py=f.y+(p.y-(p.onLoft?loftProjection:0))*f.scale
    for(const [id,el] of marks){
      const manual=doors.includes(id)
      const exterior=penParts.includes(id)
      const here=manual?(id==='front'||p.zone==='yard')&&doorAmount(s.life,id)>.96:
        p.zone==='yard'&&(exterior||inside(p)&&(id!=='loft'||p.onLoft))
      if(!idle||!here||p.doorAction||p.onLoft&&!['loft','ladder'].includes(id)||
        id==='patrol'&&!hooks.patrolAt?.('barn')){el.hidden=true;continue}
      const at=manual?doorStand(p,id).at:stations[id].at
      if(proximity(p,at)>(manual?258:540)||!manual&&id!=='patrol'&&perception(p,{x:at[0],y:at[1]},true)<.42){
        el.hidden=true;continue
      }
      const pivot=id==='gate'?ironEntry:hayBarn
      const pt=manual?(id==='front'?door[p.zone]:[pivot.x,pivot.y]):stations[id].iconAt
      const x=f.x+pt[0]*f.scale,y=f.y+(pt[1]-(manual?80:0))*f.scale
      const place=[[0,0],[0,-58],[58,0],[-58,0],[0,58]].find(([dx,dy])=>{
        const u=x+dx,v=y+dy
        return u>radius&&u<W-radius&&v>108&&v<H-85&&
          (Math.abs(u-px)>45*f.scale||v<py-p.height*f.scale-radius||v>py+radius)&&
          occupied.every(([a,b])=>Math.hypot(a-u,b-v)>56)
      })
      el.hidden=!place
      if(!place)continue
      const title=label(id)
      if(title!==el.title){el.title=title;el.setAttribute('aria-label',title)}
      const u=x+place[0],v=y+place[1]
      el.style.left=u/W*100+'%'
      el.style.top=v/H*100+'%'
      occupied.push([u,v])
    }
  }
  function descend(done){
    move(loftLanding,()=>climb(actor,false,()=>{hooks.save();done?.()}))
  }
  function crossing(id){
    menu.close()
    if(id==='exit'||id==='home'){
      const hall=p.zone==='hall'
      cross(hall?'yard':'hall',()=>move(hall?[568,489]:w.people.gu.person.arriving?[1305,551]:[1116,665]))
      return
    }
    if(p.onLoft)return descend(()=>crossing(id))
    if(id==='barn')return cross('yard',()=>move(landing(p)?sites.barn.at:barnStops.entry.at))
    if(id==='pen'){
      if(p.feedCarry)return use(p.feedCarry==='hay'?'manger':'scatter')
      cross('yard',()=>move(sites.pen.at,()=>toast(t('penGuide'))))
    }
  }
  const busy=()=>p.active||p.absent||p.doorAction||p.private||p.recovery||s.ending
  function use(id){
    if(busy())return
    menu.close()
    if(doors.includes(id)){
      if(!doorAmount(s.life,id))return
      const end=()=>{if(!closeDoor(s,p,id))toast(t('swingClear'))}
      if(!p.walking&&canOperateDoor(s,p,id))end()
      else move(doorStand(p,id).at,end)
      return
    }
    if(id==='ladder'&&p.onLoft)return descend()
    if(p.onLoft&&id!=='loft')return descend(()=>use(id))
    if(!stations[id])return
    if(id==='loft'&&!p.onLoft)id='ladder'
    if(!penParts.includes(id)&&!inside(p))return crossing('barn')
    if(id==='patrol')return move(sites.barn.at,()=>hooks.inspectStop('barn'))
    if(p.cupId||p.holding||p.transfer||p.cupMotion||p.serving||!hooks.stowCamera())return toast(msg('cup.hands'))
    const station=stations[id]
    const approach=()=>move(station.at,()=>{
      if(proximity(p,station.at)>30||!!p.onLoft!==!!station.height)return
      p.target=station.face
      if(id==='ladder'){
        if(!climb(actor,true,()=>hooks.save()))toast(t('away'))
      }else if(id==='parcel'){
        const row=town.parcel()
        if(row)town.handle(row.id.slice(5))
        else toast(t('noParcel'))
      }else if(id==='stores'){
        hooks.note(t('stores'),t('storeHint'),['warehouse','plots'].map(key=>
          '<button data-do="life-open-'+key+'">'+t(key)+'</button>').join(''))
      }else work.start(rackJob(p,id))
    })
    if(p.onLoft)approach()
    else cross('yard',approach)
  }
  function visitAnimal(target){
    if(p.feedCarry===target.food)return use(target.food==='hay'?'manger':'scatter')
    if(busy())return
    menu.close()
    if(p.onLoft)return descend(()=>visitAnimal(target))
    const at=feedSpots[target.food].at
    cross('yard',()=>move(at,()=>{
      if(p.zone!=='yard'||proximity(p,at)>36)return
      actor.face(target.focus)
      toast(t(target.species)+' · '+t(penObservation(s.life,target.id)))
    }))
  }
  function point(x,y,zone,repeat){
    if(p.active?.ladder)return true
    if(zone==='yard'){
      const target=animalAt(s.life,x,y)
      if(target){visitAnimal(target);return true}
      const obj=hit(x,y)
      if(obj){use(obj);return true}
      if(p.onLoft&&loftFloor.walkable([x,y+loftProjection])){
        move([x,y+loftProjection])
        return true
      }
      if(inside(p)&&inBarn(x,y)&&!p.onLoft){
        move(yard.nearest([x,y]))
        return true
      }
    }
    if(p.onLoft){
      if(!p.active)descend(repeat)
      return true
    }
    return false
  }
  function hint(x,y){
    const target=animalAt(s.life,x,y)
    if(!target){
      const id=hit(x,y)
      return id?label(id):''
    }
    return t(target.species)+' · '+t(p.feedCarry===target.food?(target.food==='hay'?'feed':'scatter'):'lookAnimal')
  }
  return {update,crossing,use,point,descend,hint}
}
