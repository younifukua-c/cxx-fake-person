import {riverX} from '../src/core/valley-space.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {newHousehold} from '../src/core/household.js'
import {estate} from '../src/core/estate.js'
import {initLife,advanceLife} from '../src/core/daily-life.js'
import {checkpoint,restoreWorld} from '../src/core/checkpoint.js'
import {stops} from '../src/core/room.js'
import {yard,door,moveZone,sites,siteAt} from '../src/core/grounds.js'
import {gateOffset,ironEntry,perimeter,approachingEntry} from '../src/core/property-line.js'
import {orchardTrees,orchardCart} from '../src/core/orchard.js'
import {chores,finishChore,obstacle} from '../src/core/yard-work.js'
import {riverTools,toolHit,troutAt,immersion,rearGrip,gripRange,diveAt,spearImpact,canSpear,spearTools,strikeFish,limitAim,fishLevel} from '../src/core/river.js'
import {depth} from '../src/core/gait.js'
import {rackAt,riverTarget,waterPoint,bankAngle} from '../src/render/river-camera.js'
import {rackSegment,fishingPose} from '../src/render/fishing-motion.js'

test('a missed strike sends the trout away, a submerged fish cannot be caught, it returns naturally',()=>{
  const now=.35,fish=troutAt(now)
  const miss={tool:'branch',hit:[fish[0]+47,fish[1]],pull:1}
  const wave=spearImpact(miss,now)
  assert.equal(miss.caught,false)
  assert.deepEqual(troutAt(now,wave),fish)
  const t=now+.45,diving=troutAt(t,wave)
  assert.ok(diving[0]<troutAt(t)[0]&&diveAt(t,wave)>.32)
  const deep={tool:'spear',hit:diving,pull:1}
  spearImpact(deep,t,wave)
  assert.equal(deep.caught,false)
  const back=now+2.5
  assert.deepEqual(troutAt(back,wave),troutAt(back))
  const contact={tool:{pointed:true},hit:troutAt(back,wave),pull:1}
  assert.equal(spearImpact(contact,back,wave),null)
  assert.equal(contact.caught,true)
})

test('physical shafts pick separately and aiming reverses the camera without tracking the fish',()=>{
  const [x,y]=sites.fishing.at
  const vertical=Math.sqrt(1-depth*depth)
  for(const id of ['spear','branch']){
    const [[a,b,c],[u,v,w]]=rackSegment(id)
    assert.equal(rackAt((a+u)/2,((c+w)*depth-(b+v)*vertical)/2),id)
  }
  assert.equal(rackAt(x,y),null)
  for(const angle of [0,.34,.85,bankAngle]){
    for(let n=0;n<30;n++){
      const t=n*.44
      const cursor=riverTarget('spear',{x,y},t,angle)
      const [u,v]=waterPoint({x,y},cursor,angle)
      const fish=troutAt(t)
      assert.ok(Math.hypot(u-fish[0],v-fish[1])<1e-6)
      assert.notDeepEqual(waterPoint({x,y},cursor,angle),troutAt(t+1))
    }
  }
})

function game(){
  const w=newHousehold(3),s=estate(w)
  initLife(s,w)
  return {s,w,p:w.player.person}
}
function reload({s,w}){
  const data=JSON.parse(JSON.stringify(checkpoint(s,w,{box:{},soup:{}},{})))
  const world=restoreWorld(data)
  return {s:data.estate,w:world,p:world.player.person}
}
function at({w},id){
  const site=chores[id].site
  if(site==='kitchen')moveZone(w.player,'hall',stops.mother,-1.6)
  else moveZone(w.player,'yard',sites[site].at,riverTools[id].face)
}
const finish=({s,w,p},id,day=s.day,strike)=>finishChore(s,w,p,id,day,strike)

test('river gestures use the right tool, stroke direction and current fish position',()=>{
  for(const [key,tool] of [['woodlot','split'],['river','draw'],['fishing','spear']]){
    assert.equal(siteAt('yard',...sites[key].iconAt),key)
    assert.equal(chores[tool].site,key)
  }
  assert.ok(toolHit('draw',[riverX(2508),955],[riverX(2508),920],0))
  assert.ok(!toolHit('draw',[riverX(2508),955],[riverX(2508),921],0))
  assert.ok(!toolHit('draw',[riverX(2600),955],[riverX(2600),830],0))
  assert.ok(toolHit('split',[riverX(2180),1100],[riverX(2180),1145],0))
  assert.ok(!toolHit('split',[riverX(2180),1100],[riverX(2180),1055],0))
  assert.ok(!toolHit('split',[riverX(2300),1100],[riverX(2300),1180],0))
  const origin=sites.fishing.at
  for(let i=0;i<1800;i++){
    const t=i/30
    const [x,y]=troutAt(t)
    assert.equal(siteAt('yard',x,y),'fishing')
    assert.deepEqual(limitAim([x,y]),[x,y])
    assert.ok(Math.abs(x-riverX(2775))<=84&&Math.abs(y-914)<=14)
    const [nx,ny]=troutAt(t+1/30)
    assert.ok(Math.hypot(nx-x,ny-y)<4,'fish jumped between frames')
    assert.ok(!toolHit('spear',origin,[x,y],t),'clicking the fish must not catch it')
  }
  assert.ok(!toolHit('boil',origin,troutAt(0),0))
  assert.notDeepEqual(troutAt(0),troutAt(2*Math.PI/.83))
})

test('both real rod tips reach the requested spot at the rule contact frame',()=>{
  const [x,y]=sites.fishing.at
  for(const tool of ['branch','spear'])for(let n=0;n<80;n++){
    const hit=troutAt(n*.42)
    const active={started:true,chore:'spear',tool,duration:1.6,hit,pull:1}
    const p={x,y,active,height:220,phase:0}
    const before=fishingPose(p)
    assert.ok(before.tip[1]>fishLevel)
    p.phase=active.duration*immersion
    const {tip}=fishingPose(p)
    assert.ok(Math.abs(tip[0]-hit[0])<1e-5)
    assert.ok(Math.abs(tip[1]-fishLevel)<1e-5)
    assert.ok(Math.abs(tip[2]*depth-tip[1]*Math.sqrt(1-depth*depth)-hit[1])<1e-5)
  }
})

test('the flank turns with the fish, and an improvised point lifts the catch out of the river',()=>{
  const hit=troutAt(1.7),along=[hit[0]+15,hit[1]],branch={pointed:true}
  assert.ok(strikeFish(branch,along,hit,1,0))
  assert.ok(!strikeFish(branch,along,hit,1,Math.PI/2))
  const [x,y]=sites.fishing.at
  const active={started:true,chore:'spear',tool:branch,duration:1.6,hit,pull:1}
  spearImpact(active,1.7)
  const p={x,y,active,height:220,phase:1.32,fishing:{tool:branch}}
  const pose=fishingPose(p)
  assert.equal(pose.tool,'branch')
  assert.ok(pose.hooked&&pose.tip[1]>28)
  assert.equal(pose.heading,active.heading)
  assert.ok(Math.abs(Math.hypot(...pose.tip.map((v,i)=>v-pose.center[i]))-273)<1e-6)
})

test('the pointer follows a ray on the water without pulling the hand off the shaft',()=>{
  const x=riverX(2772),y=937,vertical=Math.sqrt(1-depth*depth)
  assert.deepEqual(limitAim([x,y]),[x,y])
  for(let i=0;i<360;i++){
    const dx=850*Math.cos(i*Math.PI/180),dy=850*Math.sin(i*Math.PI/180)
    const [u,v]=limitAim([x+dx,y+dy])
    assert.ok((u-x)*dx+(v-y)*dy>0)
    assert.ok(Math.abs((u-x)*dy-(v-y)*dx)<1e-7)
    const [gx,gy,gz]=rearGrip(u-x)
    assert.ok(Math.hypot(u-x-gx,gy-fishLevel,(v+fishLevel*vertical-997)/depth-gz)<=gripRange+.00001)
    assert.ok(v<=951&&u>=x-110&&u<=x+110)
    assert.ok(v+.295*(u-x)<=954.00001)
  }
})

test('fish catch requires a pointed tool, sufficient pull and contact at impact',()=>{
  const fish=troutAt(1.8),[x,y]=fish
  const stick={pointed:true}
  for(const tool of ['spear','branch',spearTools.spear,stick]){
    assert.ok(canSpear(tool))
    assert.ok(strikeFish(tool,fish,fish,1))
    assert.ok(!strikeFish(tool,fish,fish,0))
    assert.ok(!strikeFish(tool,troutAt(0),fish,1),'fish has left the aimed position')
    assert.ok(!strikeFish(tool,[x,y+14],fish,1))
  }
  for(const tool of [null,'axe','constructor',{}, {pointed:false},{pointed:true,width:-1}]){
    assert.ok(!canSpear(tool))
    assert.ok(!strikeFish(tool,fish,fish,1))
  }
  for(const pull of [NaN,-1,1.1,null])assert.ok(!strikeFish(stick,fish,fish,pull))
  assert.ok(!strikeFish('spear',undefined,fish,1))
  assert.ok(strikeFish('spear',fish,fish,.4))
  assert.ok(!strikeFish(stick,fish,fish,.4))
  assert.ok(!strikeFish('branch',[x+23,y],fish,1))
  assert.ok(!strikeFish('spear',[x+23,y],fish,.4))
  assert.ok(strikeFish('spear',[x+23,y],fish,1))
  assert.ok(strikeFish({...stick,width:18},[x+23,y],fish,1))
  assert.ok(!strikeFish(stick,[x,y+7],fish,1))
  assert.ok(strikeFish('spear',[x,y+7],fish,1))
})

test('raw river water survives loading and needs fuel and a kitchen before it becomes drinkable',()=>{
  const first=game(),stock={...first.s.stock},energy=first.s.people.zhou.energy
  at(first,'boil')
  assert.equal(obstacle(first.s,first.p,'boil'),'bucketEmpty')
  assert.ok(!finish(first,'draw'))
  at(first,'draw')
  assert.ok(finish(first,'draw'))
  assert.equal(first.s.life.riverBucket,true)
  assert.deepEqual(first.s.stock,stock)
  const next=reload(first)
  assert.equal(next.s.life.riverBucket,true)
  assert.ok(!finish(next,'draw'))
  assert.ok(!finish(next,'boil'))
  at(next,'boil')
  next.s.stock.wood=0
  assert.equal(obstacle(next.s,next.p,'boil'),'noWood')
  assert.ok(!finish(next,'boil'))
  assert.ok(next.s.life.riverBucket)
  next.s.stock.wood=stock.wood
  assert.ok(finish(next,'boil'))
  const {s,w,p}=reload(next)
  assert.ok(!finishChore(s,w,p,'boil',s.day))
  assert.equal(s.life.riverBucket,false)
  assert.deepEqual(s.stock,{...stock,wood:stock.wood-1,water:stock.water+3})
  assert.equal(s.people.zhou.energy,energy-4)
})

test('a checkpoint drops unfinished axe callbacks and never repeats settled fish or wood rewards',()=>{
  const first=game(),before={...first.s.stock}
  at(first,'split')
  const job=chores.split
  first.w.player.perform(job.task,job.seconds,()=>finish(first,'split'))
  first.p.active.chore='split'
  for(let i=0;i<30;i++)first.w.player.tick(1/60)
  assert.ok(first.p.active.started&&first.p.phase>0)
  let next=reload(first)
  for(let i=0;i<300;i++)next.w.player.tick(1/60)
  assert.deepEqual(next.s.stock,before)
  assert.ok(!next.p.active)
  for(const id of ['split','spear']){
    at(next,id)
    const {s,p}=next
    const energy=s.people.zhou.energy
    const strike=id==='spear'?{tool:'branch',caught:true}:undefined
    if(strike){
      assert.ok(!finish(next,id))
      assert.ok(!finish(next,id,s.day,{tool:'spear',caught:false}))
      assert.ok(!finish(next,id,s.day,{tool:'axe',caught:true}))
      assert.ok(!finish(next,id,s.day,{tool:'spear',caught:1}))
      assert.equal(s.people.zhou.energy,energy)
      assert.equal(s.stock.food,before.food)
      assert.ok(!s.life.plan.chores?.spear)
    }
    s.people.zhou.energy=0
    assert.equal(obstacle(s,p,id),'tired')
    assert.ok(!finish(next,id,s.day,strike))
    s.people.zhou.energy=energy
    assert.ok(!finish(next,id,s.day-1,strike))
    assert.ok(finish(next,id,s.day,strike))
    next=reload(next)
    assert.equal(next.s.people.zhou.energy,energy-chores[id].effort)
    assert.equal(obstacle(next.s,next.p,id),id==='spear'?'':'done')
    assert.ok(!finish(next,id,next.s.day,strike))
  }
  assert.deepEqual(next.s.stock,{...before,wood:before.wood+3,food:before.food+2})
})

test('an empty pool still allows a thrust and another fish can be caught before nightfall',()=>{
  const first=game()
  at(first,'spear')
  const action=()=>({tool:{pointed:true},hit:troutAt(1),pull:1})
  const catchOne=action(),food=first.s.stock.food
  spearImpact(catchOne,1)
  assert.ok(finish(first,'spear',first.s.day,catchOne))
  const {s,w,p}=reload(first),last=s.life.plan.chores.spear
  assert.ok(last.quiet>0&&last.count===1)
  assert.equal(obstacle(s,p,'spear'),'')
  const empty=action()
  spearImpact(empty,1,null,last)
  assert.equal(empty.caught,false)
  for(let i=0;i<300&&last.quiet>0;i++)advanceLife(s,w,.25)
  assert.equal(last.quiet,0)
  assert.ok(!finishChore(s,w,p,'spear',s.day,catchOne))
  const next=action()
  spearImpact(next,1,null,last)
  assert.ok(finishChore(s,w,p,'spear',s.day,next))
  assert.equal(s.life.plan.chores.spear.count,2)
  assert.equal(s.stock.food,food+4)
})

test('tree rows and wheelbarrow are solid, aisles and chopping stance stay accessible',()=>{
  const [l,t,r,b]=orchardCart
  for(const point of [...orchardTrees,[(l+r)/2,(t+b)/2],[riverX(2180),1250],[riverX(2350),1230],[riverX(2290),1204]]){
    assert.ok(!yard.walkable(point),point.join(','))
  }
  for(const goal of [[-415,1570],[-825,1590],[311,1447],sites.woodlot.at]){
    const path=yard.route(door.yard,goal)
    assert.deepEqual(path.at(-1),goal)
    let from=door.yard
    for(const step of path){
      assert.ok(yard.clear(from,step))
      from=step
    }
  }
})

function crosses(a,b,c,d){
  const side=([x,y],[u,v],[m,n])=>(u-x)*(n-y)-(v-y)*(m-x)
  return side(a,b,c)*side(a,b,d)<0&&side(c,d,a)*side(c,d,b)<0
}

// The gate swings into the yard. A line that clears the posts can still
// cross a leaf on the approach from the livestock pen.
function monitor(person){
  const [west]=gateOffset(...perimeter[0]),[east]=gateOffset(...perimeter.at(-1))
  let previous=[person.x,person.y],swings=0,opening=0
  return dt=>{
    const now=[person.x,person.y]
    for(let i=1;i<perimeter.length;i++){
      assert.ok(!crosses(previous,now,perimeter[i-1],perimeter[i]),'crossed outer fence '+i)
    }
    if(crosses(previous,now,perimeter[0],perimeter.at(-1)))swings++
    const open=approachingEntry(person)
    opening=Math.max(0,Math.min(1.46,opening+dt*(open?4.5:-4.5)))
    const [across,forward]=gateOffset(...now)
    const length=ironEntry.post-26
    for(const sign of [-1,1]){
      const dx=length-sign*across,dz=-forward
      const reach=Math.max(0,Math.min(length,dx*Math.cos(opening)+dz*Math.sin(opening)))
      const clearance=Math.hypot(dx-reach*Math.cos(opening),dz-reach*Math.sin(opening))
      assert.ok(clearance>=25,'gate leaf at '+now.join(','))
    }
    if(Math.abs(forward)<30&&across>west&&across<east){
      assert.ok(open&&Math.abs(across)<length-25,'outside the gate opening')
    }
    previous=now
    return swings
  }
}

test('the player can run from the pen through the moving gate, cross the bridge, return and visit the orchard',()=>{
  const {w,p}=game()
  moveZone(w.player,'yard',sites.pen.at,0)
  const sample=monitor(p)
  let gates=0
  for(const goal of [sites.river.at,sites.fishing.at,[riverX(3350),712],sites.woodlot.at,sites.gate.at,[-415,1580],door.yard]){
    let arrived=false
    w.player.go(goal,()=>{arrived=true})
    p.running=true
    for(let i=0;i<5400&&!arrived;i++){
      w.player.tick(1/30)
      assert.ok(yard.walkable([p.x,p.y]))
      gates=sample(1/30)
    }
    assert.ok(arrived)
    assert.deepEqual([p.x,p.y],goal)
  }
  assert.equal(gates,2)
})

test('a visitor enters from outside through the same clear gate after admission',()=>{
  const {w}=game(),guest=w.people.gu.person
  assert.equal(guest.zone,'outside')
  assert.equal(approachingEntry(guest),false)
  guest.memory.say('sign')
  assert.ok(w.admit())
  const sample=monitor(guest)
  let gates=0
  for(let i=0;i<1500&&guest.arriving==='gate';i++){
    w.tick(1/60)
    gates=sample(1/60)
  }
  assert.equal(gates,1)
  assert.equal(guest.arriving,'porch')
})
