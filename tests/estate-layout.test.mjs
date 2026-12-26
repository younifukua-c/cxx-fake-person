import assert from 'node:assert/strict'
import test from 'node:test'
import {human} from '../src/core/humans.js'
import {newHousehold} from '../src/core/household.js'
import {estate} from '../src/core/estate.js'
import {checkpoint,restoreWorld} from '../src/core/checkpoint.js'
import {feet,level,standingPoint,stops,target} from '../src/core/room.js'
import {seats} from '../src/core/furniture.js'
import {depth,height} from '../src/core/gait.js'
import {sites,siteAt,yard,door} from '../src/core/grounds.js'
import {onEstate,groundPoint} from '../src/core/property-space.js'
import {manorCamera,minEstateScale} from '../src/render/manor-camera.js'
import {W,H} from '../src/render/lens.js'
import {hayBarn,television,bathroomEntry} from '../src/core/estate-layout.js'

test('短距离步行与转身保留手动取景，走出画面才平移，过门不改倍率',()=>{
  const lens=manorCamera(),p={zone:'hall',x:1020,y:674,height:225}
  lens.connect(p)
  lens.zoom(.84,836,470)
  lens.pan(40,16)
  const before=lens.frame().hall
  p.walking=true
  for(let i=0;i<30;i++){
    p.x-=3;p.heading=i
    lens.step(1/60)
  }
  assert.deepEqual(lens.frame().hall,before)
  p.x=(W*.82-before.x)/before.scale
  lens.step(1/60)
  assert.ok(before.x>lens.frame().hall.x&&before.x-lens.frame().hall.x<20)
  p.walking=false;lens.step(.1)
  lens.pan(-2100,0)
  const panned=lens.frame().hall
  p.walking=true;lens.step(1/60)
  assert.ok(lens.frame().hall.x>panned.x&&lens.frame().hall.x-panned.x<20)
  ;[p.x,p.y]=door.hall
  lens.homestead()
  const wide=lens.frame().hall
  assert.equal(wide.scale,1.56)
  assert.ok(Math.abs(wide.x+p.x*wide.scale-W*.52)<1e-8)
  assert.ok(Math.abs(wide.y+(p.y-72)*wide.scale-H*.59)<1e-8)
  p.walking=false;lens.step(.1)
  Object.assign(p,{zone:'yard',x:door.yard[0],y:door.yard[1],walking:true})
  lens.step(.05)
  assert.deepEqual(lens.frame().hall,wide)
  p.x+=1300
  lens.step(.05)
  assert.equal(lens.frame().hall.scale,wide.scale)
  assert.ok(lens.frame().hall.x<wide.x)
})

test('电视、卫生间和谷仓均能从画面命中，电视不占操作位，谷仓净高留有余量',()=>{
  assert.equal(target(...television.screen)[0],'tv')
  assert.notEqual(target(891,412)?.[0],'tv')
  assert.equal(level.walkable(television.base),false)
  assert.equal(level.walkable(television.stand),true)
  const [sx,sy]=television.base
  const toSeat=Math.atan2(655-sx,(615-sy)/depth)
  assert.ok(Math.abs(toSeat-television.yaw)<.08)
  assert.equal(siteAt('hall',...bathroomEntry.iconAt),'indoor')
  for(const at of [bathroomEntry.at,stops.tv,stops.radio,stops.phone])
    assert.deepEqual(level.route([1020,674],at).at(-1),at)
  const lens=manorCamera()
  lens.connect({x:1020,y:674,zone:'hall'})
  lens.homestead()
  const f=lens.frame()
  lens.zoom(minEstateScale/f.scale,0,0)
  const [east,north]=onEstate('yard',...sites.barn.iconAt)
  lens.pan(W/2-f.hall.x-east*minEstateScale,H/2-f.hall.y-north*minEstateScale)
  const view=lens.frame().hall
  for(const offset of [-241,-193,-43]){
    const [x,y]=onEstate('yard',hayBarn.x,hayBarn.y+offset)
    const point=[x*view.scale+view.x,y*view.scale+view.y]
    assert.ok(point[0]>0&&point[0]<W&&point[1]>0&&point[1]<H)
    const hit=groundPoint(lens.frame(),...point)
    assert.equal(hit.zone,'yard')
    assert.equal(siteAt(hit.zone,...hit.local),'barn')
  }
  for(const id of ['well','barn','pen','shed']){
    const site=sites[id]
    assert.equal(siteAt('yard',...site.iconAt),id)
    assert.deepEqual(yard.route(sites.home.at,site.at).at(-1),site.at)
  }
  assert.ok(yard.walkable([hayBarn.x,hayBarn.y]))
  const p=human('gu',{start:sites.barn.at},[]).person
  assert.ok(hayBarn.clearance>1.2*height({...p,zone:'yard'}))
})

function walk(start,end,sample){
  const h=human('zhou',{start},[])
  h.person.zone='hall'
  h.go(end)
  for(let i=0;i<1800&&h.person.walking;i++){
    h.tick(1/90)
    sample(h.person.x,feet(h.person))
  }
  assert.deepEqual([h.person.x,h.person.y],end)
}

test('电话和抽屉之间不抄近路穿柜台，往返厨房给空椅留出跨步距离',()=>{
  for(const [start,end] of [[stops.phone,stops.drawer],[stops.drawer,stops.phone]]){
    walk(start,end,(x,y)=>{
      const dx=x-1194,dz=(y-620)/depth
      const u=dx*Math.cos(.6)+dz*Math.sin(.6),v=dz*Math.cos(.6)-dx*Math.sin(.6)
      assert.ok(Math.abs(u)>130||Math.abs(v)>71,[x,y,u,v].join())
    })
  }
  const a=[1020,674],b=[765,232]
  for(const [start,end] of [[a,b],[b,a]])walk(start,end,(x,y)=>{
    assert.ok(Math.hypot(x-723,(y-384)/depth)>55,[x,y].join())
  })
})

test('独立站位避开空椅，指定的入座通道保持可达',()=>{
  for(const [name,chair] of Object.entries(seats)){
    if(!name.startsWith('dining-'))continue
    assert.ok(level.clear(chair.entry,chair.at),name)
    const safe=standingPoint(chair.at)
    assert.notDeepEqual(safe,chair.at,name)
    assert.ok(level.walkable(safe),name)
    assert.deepEqual(standingPoint(safe),safe)
  }
  const far=seats['dining-far']
  assert.notDeepEqual(standingPoint(far.entry),far.entry)
})

test('旧档落在空椅的出入点，读档站回过道，原本在座的人仍坐在原位',()=>{
  const w=newHousehold(181)
  const save=JSON.parse(JSON.stringify(checkpoint(estate(w),w,{box:{},soup:{}},{})))
  const far=seats['dining-far'],west=seats['dining-west']
  ;[save.hero.x,save.hero.y]=far.entry
  ;[save.activities.mom.x,save.activities.mom.y]=west.at
  const next=restoreWorld(save)
  const hero=next.player.person,mom=next.people.mom.person
  assert.deepEqual([hero.x,hero.y],standingPoint(far.entry))
  assert.deepEqual([mom.x,mom.y],standingPoint(west.at))
  assert.equal(next.people.dad.person.seat,'fireside')
  assert.deepEqual(next.people.gu.person.traits,w.people.gu.person.traits)
})
