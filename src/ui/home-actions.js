import {gearHeight} from '../core/coat-hooks.js'
import {handleGear,takeHomeItem} from '../core/home-gear.js'
import {shelfItems} from '../core/house-items.js'
import {wildflowers,flowerState,flowerTip} from '../core/wildflowers.js'
import {pullPlant} from '../core/foot-plants.js'
import {onEstate} from '../core/property-space.js'
import {planPoint,planLocal} from '../core/plan-angle.js'
import {areas} from '../core/grounds.js'
import {depth} from '../core/country-space.js'
import {feet} from '../core/walk-plane.js'
import {fixtureAt,fixtureAction,useFixture,farmFixtures} from '../core/farm-fixtures.js'
import {penValve,tubAt} from '../core/pen-water.js'
import {channel} from '../core/pen-sips.js'
import {toast,m} from './paper.js'
import {msg} from '../languages.js'

const vertical=Math.sqrt(1-depth*depth)
const slots={KeyF:'flashlight',KeyU:'umbrella',KeyY:'raincoat'}
const names={flashlight:'手电筒',raincoat:'雨衣',umbrella:'雨伞'}
export const gearName=id=>m('gear.'+id,names[id])
const blooms={daisy:'雏菊',flax:'亚麻花',buttercup:'毛茛'}

// A point on a standing object moves with the floor beneath it. Undo
// projection at its actual height before testing the existing footprint.
function yardTarget(f,u,v){
  if(!f.angle)return fixtureAt(...planLocal(f,u,v))
  for(const h of [27,channel.level]){
    const [x,y]=planLocal(f,u,v,h*vertical)
    if(tubAt(x,y-h*vertical))return penValve
  }
  for(const item of farmFixtures){
    const rise=item.height*vertical
    const [x,y]=planLocal(f,u,v,rise)
    if(fixtureAt(x,y-rise)===item)return item
  }
}

export function homeTarget(state,fixtures,frame,u,v){
  if(!frame.hall||!state)return
  const f=frame.hall
  let hit,best=1
  function match(a,b,rx,ry,item,part,height=0){
    const h=f.angle?height*vertical:0
    const anchor=planPoint(f,a,b+h,h)
    const d=((u-anchor[0])/(rx*f.scale))**2+((v-anchor[1])/(ry*f.scale))**2
    if(!(d<best))return
    best=d
    hit={...item,anchor}
    if(part){
      const on=state.switches?.[item.id]??item.on
      hit.part=part
      hit.on=on
      hit.hint=item.candle?(on?m('blow','吹灭蜡烛'):m('light','点燃蜡烛')):(on?m('switchOff','关灯'):m('switchOn','开灯'))
    }
  }
  const floor=zone=>zone==='yard'?((frame.yard?.rise??0)-(f.rise??0))/vertical:0
  for(const item of Object.values(state.gear??{})){
    if(item.held||item.carrier||item.storedIn)continue
    const [a,b]=onEstate(item.zone,item.x,item.y)
    const h=gearHeight(item.id,item.hanging)
    const small=item.id==='flashlight'
    match(a,b-vertical*h,small?17:25,item.hanging?(small?23:56):19,
      {...item,hint:m('pickUp','拿起')+gearName(item.id)},null,h+floor(item.zone))
  }
  for(const id of shelfItems){
    const item=state.houseItems?.[id]
    if(!item?.zone||item.carrier)continue
    const [a,b]=onEstate(item.zone,item.x,feet(item))
    match(a,b-5,21,17,{...item,id,kind:'loose',height:6,hint:msg('house.take').replace('{item}',msg('house.'+id))},
      null,5/vertical+floor(item.zone))
  }
  for(const flower of wildflowers){
    if(flowerState(state,flower.id)!=='fresh')continue
    const tip=flowerTip(state,flower)
    const [a,b]=onEstate('yard',tip.x,tip.y)
    match(a,b-vertical*tip.height*.86,23,19,
      {...flower,kind:'flower',zone:'yard',bloom:flower.kind,hint:m('pluck','采摘')+m('bloom.'+flower.kind,blooms[flower.kind])},
      null,tip.height*.86+floor('yard'))
  }
  // Keep the device easy to tap from a distance without letting the
  // extra margin grow over a neighbouring object as the player zooms.
  const pad=Math.min(8,12/f.scale)
  for(const lamp of fixtures??[]){
    if(!lamp.hidden){
      if(lamp.edgeAt)match(...lamp.edgeAt,8,14,lamp,'lamp',lamp.edgeHeight??lamp.height)
      else match(...(lamp.lampAt??[lamp.u,lamp.v]),21,23,lamp,'lamp',lamp.lampHeight??lamp.height)
      if(lamp.pull)match(...lamp.pull.at,4+pad,7+pad,lamp,'lamp',lamp.pull.height)
    }
    if(lamp.switchAt)match(...lamp.switchAt,7+pad,10+pad,lamp,'switch',lamp.switchHeight??lamp.height)
  }
  if(hit||!frame.yard)return hit
  const yard=frame.yard
  const fixture=yardTarget(yard,u,v)
  if(fixture){
    const action=fixtureAction(state,fixture)
    const anchor=planPoint(yard,fixture.x,fixture.y,vertical*fixture.height)
    return {...fixture,fixture,action,anchor,hint:m('farm.'+action)}
  }
}
export function homeActions(s,actor,life,props,visit,save){
  const p=actor.person
  function approach(item){
    if(p.active||p.transfer)return
    life.menu.close()
    visit.showActions(false)
    props.cancel()
    life.cross(item.zone,()=>{
      if(item.part==='lamp'&&item.pull)return life.useBedsideLight(item.pull.id,!item.on)
      const h=item.height??gearHeight(item.id,item.hanging)
      const angle=Math.atan2((item.y-p.y)/depth,item.x-p.x)
      const stand=item.fixture?item.stand:item.hanging?[item.x-43,item.y+23]:item.kind==='light'?(item.stand??[item.x,item.y]):
        [item.x-55*Math.cos(angle),item.y-depth*55*Math.sin(angle)]
      const goal=areas[item.zone].nearest(stand)
      // The same light can be operated manually or by a presence sensor
      // while the player is walking. Don't turn it back on arrival.
      const changed=()=>item.kind==='light'&&
        (s.life.switches?.[item.id]??props.fixtures?.find(light=>light.id===item.id)?.on)===!item.on
      actor.go(goal,()=>{
        if(changed())return
        actor.face(item.kind==='light'?{x:item.x,y:p.y+feet(item)-feet(p)}:item)
        if(actor.perform('handleItem',item.fixture?1.42:h<55?1.04:.7,finish)===false)return
        if(item.fixture&&['rinse','scoop','pour','stack','openValve','shutValve'].includes(item.action))p.active.farmFixture=item.id
        p.active.homeReach={x:item.x,y:item.tap?.[1]??feet(item),h:Math.min(h,197)}
        if(item.kind==='light'&&item.stand){
          p.active.lightSwitch=item.id
          p.active.homeReach.moving=true
        }
        if(p.active.farmFixture&&item.kind!=='logs')p.active.homeReach.moving=true
        if(item.candle&&!item.on&&p.houseCarry==='lighter')p.active.ignite=true
      })
      let finished=false
      function finish(){
        if(finished)return
        finished=true
        if(item.fixture){
          const result=useFixture(s,p,item.fixture,item.action)
          if(['washed','lifted','returned','scooped','flowing','stopped'].includes(result))save()
          return toast(m('farm.'+result))
        }
        if(changed())return
        const plant=item.kind==='grass'||item.kind==='flower'
        if(!(plant?pullPlant(s,p,item.id):takeHomeItem(s,p,item)))return toast(m('reach','够不到，或手上还拿着东西'))
        save()
        if(item.kind==='loose')return toast(msg('house.inHand').replace('{item}',msg('house.'+item.id)))
        if(item.kind==='grass')return toast(msg('field.pulled')+item.species)
        if(item.kind==='flower')return toast(m('plucked','摘下了')+m('bloom.'+item.bloom,item.species??blooms[item.bloom]))
        if(item.kind==='light'){
          const lit=s.life.switches[item.id]
          return toast(item.candle?(lit?m('lit','点燃了蜡烛'):m('extinguished','吹灭了蜡烛')):(lit?m('lightOn','灯已打开'):m('lightOff','灯已关闭')))
        }
        const key=Object.keys(slots).find(k=>slots[k]===item.id).slice(-1)
        const hint=item.id==='flashlight'?msg('house.torchKeys'):m('useKeys','{key} 使用 · Shift + {key} 放下').replaceAll('{key}',key)
        toast(m('pickUp','拿起')+gearName(item.id)+' · '+hint)
      }
    })
  }
  function use(code,drop){
    const id=slots[code]
    if(!id||!life.free()||p.active||life.work.current()||life.menu.showing())return
    const item=s.life.gear?.[id]
    if(item?.storedIn)return toast(msg('bedroom.keptIn').replace('{gear}',gearName(id))
      .replace('{place}',msg('bedroom.'+item.storedIn)))
    if(!item?.held)return toast((item?.hanging?m('getRack','先从玄关挂架拿起{gear}'):m('findGear','要先找回{gear}')).replace('{gear}',gearName(id)))
    const area=areas[p.zone]
    const ground=drop&&area.nearest([p.x+50*Math.cos(p.heading+.72),p.y+depth*50*Math.sin(p.heading+.72)])
    if(!handleGear(s.life,p,id,drop,ground))return toast(id==='umbrella'&&p.zone==='hall'?m('outside','出门再撑伞'):m('free','先腾出手来'))
    save()
    const action=drop?m('dropGear','放下'):item.on?m('on.'+id,id==='raincoat'?'穿上':'打开'):m('off.'+id,id==='raincoat'?'脱下':'收起')
    toast(action+gearName(id))
  }
  return {approach,use}
}
