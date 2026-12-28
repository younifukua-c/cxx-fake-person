import test from 'node:test'
import assert from 'node:assert/strict'
import {newHousehold} from '../src/core/household.js'
import {estate} from '../src/core/estate.js'
import {initLife} from '../src/core/daily-life.js'
import {doorAmount,updateDoors} from '../src/core/doorways.js'
import {door,onEstate} from '../src/core/property-space.js'
import {moveZone,enterZone} from '../src/core/grounds.js'
import {inspectionBearing} from '../src/core/inspection-bearing.js'
import {seeHousehold} from '../src/core/room-sight.js'
import {porchPoint} from '../src/core/door-space.js'
import {watchRoute} from '../src/core/watch-route.js'
import {watchFrame,watchLive} from '../src/ui/watch-live.js'
import {feet} from '../src/core/walk-plane.js'
import {W,H} from '../src/render/lens.js'
import {planLocal} from '../src/core/plan-angle.js'
import {recordBathroom} from '../src/render/door-positions.js'

function setup(){
  const world=newHousehold(5),state=estate(world)
  initLife(state,world)
  const actor=world.player,dad=world.people.dad,p=actor.person,q=dad.person
  moveZone(actor,'hall',[1020,674],0)
  moveZone(dad,'hall',[1265,707],1)
  return {world,state,actor,dad,p,q,route:watchRoute(world,q)}
}

test('观察不预约父亲，镜头跟视不改脚下朝向，退出恢复目光',()=>{
  const {route,p,q,dad}=setup()
  dad.go([1310,730])
  const goal=q.goal,facing=p.target
  p.gaze=-.7
  assert.equal(route.step(0,true),'visible')
  assert.ok(Number.isFinite(p.gaze)&&p.gaze!==-.7)
  assert.equal(p.target,facing)
  assert.equal(q.goal,goal)
  assert.ok(!q.focus&&!p.walking)
  assert.equal(route.step(1,false),'hidden')
  assert.equal(p.gaze,-.7)
  assert.equal(route.step(2,true),'visible')
  route.stop()
  assert.equal(p.gaze,-.7)
  assert.equal(q.goal,goal)
})

test('点人跟随留出身位，手动改点、被打断或退出不抢新路线',()=>{
  const {route,p,q,actor}=setup()
  const oldGoal=actor.go([1090,685])
  route.step(0,true)
  assert.ok(p.walking&&p.goal===oldGoal)
  route.follow()
  route.step(.1,true)
  assert.ok(route.following&&p.walking)
  assert.notEqual(p.goal,oldGoal)
  assert.ok(Math.hypot(p.goal[0]-q.x,(p.goal[1]-q.y)*2.18)>90)
  const newGoal=actor.go([1090,685])
  route.step(.55,true)
  assert.ok(!route.following)
  route.stop()
  assert.equal(p.goal,newGoal)
  route.walk('hall',[1180,690])
  route.step(1,true,false)
  assert.ok(!p.walking)
})

test('临时遮挡只留最后可见方向，持续隔墙、隐私、缺席和远离均失去视线',()=>{
  const {route,q}=setup()
  assert.equal(route.step(0,false),'lost')
  route.step(1,true)
  assert.equal(route.step(2,false),'hidden')
  assert.equal(route.step(5.9,false),'hidden')
  assert.equal(route.step(6.1,false),'lost')
  route.step(7,true)
  q.private=true
  assert.equal(route.step(7.1,false),'lost')
  q.private=false;q.absent=true
  assert.equal(route.step(7.2,false),'lost')
  q.absent=false;q.x+=1700
  assert.equal(route.step(7.3,false),'lost')
})

test('小图足点反投影在灶台、门廊和铁门两侧一致',()=>{
  const {p,q}=setup()
  for(const [zone,x,y] of [['hall',850,289],['hall',1455,823],['yard',431,385],['yard',1210,434]]){
    Object.assign(p,{zone,x,y})
    const frame=watchFrame(p,q),[a,b]=planLocal(frame.hall,frame.feet[0]*W,frame.feet[1]*H)
    const [u,v]=onEstate(zone,x,feet(p))
    assert.ok(Math.hypot(a-u,b-v)<1e-6)
    assert.ok([...frame.feet,...frame.subject].every(n=>n>0&&n<1))
  }
})

test('小图点灶台与书桌边，实际目标落在所点足下且不会点穿卫浴门板',()=>{
  for(const [start,end,other] of [[[820,275],[780,289],[975,295]],[[1140,520],[1180,520],[1300,670]]]){
    const {world,state,p,q,actor,dad}=setup()
    moveZone(actor,'hall',start,0)
    moveZone(dad,'hall',other,0)
    const [x,y]=end,footY=feet({x,y,zone:'hall'})
    assert.ok(footY-y>10)
    const rect={left:84,top:163,width:320,height:180}
    const canvas=Object.assign(new EventTarget(),{dataset:{},getBoundingClientRect:()=>rect})
    let frame
    const live=watchLive(world,q,{access:()=>state.life,blocked:()=>false,occupied:()=>false,
      inset:(canvas,person,t,f)=>{frame=f}})
    live.step(0,{visible:true},true)
    live.inset(canvas,0)
    const tx=(frame.x+x*frame.scale)/W,ty=(frame.y+footY*frame.scale)/H
    assert.ok(tx>0&&tx<1&&ty>0&&ty<1)
    const tap=()=>canvas.dispatchEvent(Object.assign(new Event('click'),{button:0,
      clientX:rect.left+tx*rect.width,clientY:rect.top+ty*rect.height}))
    recordBathroom(world.all,[],{panels:[{left:x-20,right:x+20,base:footY+15}],slope:0,height:45})
    tap()
    assert.ok(!p.goal&&!p.walking)
    recordBathroom(world.all,[],null)
    tap()
    assert.ok(p.walking&&Math.hypot(p.goal[0]-x,p.goal[1]-y)<1e-6,JSON.stringify([end,p.goal]))
  }
})

test('观察中点地出门、回屋，先随走路开门再跨槛，不移走目标',()=>{
  const {state,world,p,q,dad,actor,route}=setup()
  moveZone(dad,'hall',[1116,665],0)
  const initial=[q.x,q.y]
  for(const [dest,at] of [['yard',porchPoint(0,120)],['hall',[1020,674]]]){
    let crossed=false
    route.step(0,true)
    route.walk(dest,at)
    for(let i=1;i<1800;i++){
      updateDoors(state,world)
      actor.tick(1/60)
      const zone=p.zone
      route.step(i/60,true)
      if(zone!==p.zone){
        assert.ok(!crossed&&p.zone===dest)
        assert.equal(doorAmount(state.life,'front'),1)
        assert.ok(Math.hypot(p.x-door[dest][0],p.y-door[dest][1])<2)
        crossed=true
      }
      if(crossed&&!p.walking)break
    }
    assert.ok(crossed&&Math.hypot(p.x-at[0],p.y-at[1])<2,JSON.stringify([p.zone,p.x,p.y,at]))
    assert.deepEqual([q.x,q.y],initial)
  }
})

test('缩图在遮挡时不泄漏目标坐标，点人跟随、点地打断，退出移除监听',()=>{
  const {world,state,q,p}=setup()
  const canvas=Object.assign(new EventTarget(),{dataset:{},getBoundingClientRect:()=>({left:0,top:0,width:W,height:H})})
  const tap=(x,y)=>canvas.dispatchEvent(Object.assign(new Event('click'),{clientX:x,clientY:y,button:0}))
  const attrs=new Set(),old=globalThis.document
  globalThis.document={body:{toggleAttribute:(k,on)=>on?attrs.add(k):attrs.delete(k),removeAttribute:k=>attrs.delete(k)}}
  try{
    const live=watchLive(world,q,{access:()=>state.life,blocked:()=>false,occupied:()=>false,clear(){},inset(){}})
    live.step(0,{visible:true},true)
    live.inset(canvas,0)
    tap(canvas.dataset.subjectX*W,canvas.dataset.subjectY*H)
    assert.equal(canvas.dataset.following,'true')
    live.step(.1,{visible:true},true)
    assert.ok(p.walking)
    const {hall:f}=watchFrame(p,q)
    tap(f.x+1090*f.scale,f.y+685*f.scale)
    assert.equal(canvas.dataset.following,'false')
    assert.ok(Math.abs(p.goal[0]-1090)<1)
    live.step(.2,{visible:false},true)
    live.inset(canvas,.2)
    assert.ok(attrs.has('data-watch-blind'))
    assert.equal(canvas.dataset.subjectX,undefined)
    live.stop()
    tap(W/2,H/2)
    assert.ok(!p.walking&&!attrs.size)
  }finally{globalThis.document=old}
})

test('父亲先出门又折返，主角看见他回屋就放弃原出门路线，继续在屋里跟随',()=>{
  const {world,p,q,dad,actor,route}=setup()
  moveZone(actor,'hall',[1230,720],0)
  moveZone(dad,'hall',door.hall,1)
  route.step(0,true)
  route.follow()
  assert.ok(enterZone(world,dad,'yard'))
  assert.equal(route.step(.1,false),'hidden')
  assert.deepEqual(p.goal,door.hall)
  actor.tick(.1)
  assert.ok(enterZone(world,dad,'hall'))
  dad.go([1280,735])
  let rejoined=false
  for(let i=0;i<200;i++){
    assert.equal(route.step(.2+i*.05,true),'visible')
    assert.equal(p.zone,'hall')
    if(Math.hypot(q.x-p.x,(q.y-p.y)*2.18)<150)rejoined=true
    dad.tick(.05)
    actor.tick(.05)
  }
  assert.ok(rejoined&&route.following&&!q.focus)
  assert.ok(p.x<1230,'跟着继续往屋内走的父亲，而非留在门框')
})

test('父亲按原路线自行出门，跟随者等他离开门槛后同门通行，重新入镜',()=>{
  for(const hz of [20,30,60]){
    const {state,world,p,q,dad,actor,route}=setup()
    moveZone(actor,'hall',[1230,720],0)
    moveZone(dad,'hall',[1390,769],1)
    const end=porchPoint(0,216)
    let crossed=0,blocked=false,recovered=false,arrived=false
    const order=dad.go(door.hall,()=>{
      assert.ok(enterZone(world,dad,'yard'))
      dad.go(end,()=>{arrived=true})
    })
    for(let i=0;i<20*hz;i++){
      updateDoors(state,world)
      seeHousehold(p,world.all,state.life,0)
      const visible=inspectionBearing(p,q).visible
      const before=p.zone
      const status=route.step(i/hz,visible)
      if(!i){assert.equal(status,'visible');route.follow()}
      assert.notEqual(status,'lost',JSON.stringify([hz,i,p.zone,p.x,p.y,q.zone,q.x,q.y]))
      if(before!==p.zone){
        assert.equal(q.zone,'yard')
        assert.ok(Math.hypot(q.x-p.x,(q.y-p.y)*2.18)>53)
        crossed++
      }
      if(status==='hidden')blocked=true
      else if(blocked)recovered=true
      if(q.zone==='hall')assert.equal(q.goal,order)
      assert.ok(!q.focus)
      if(arrived&&recovered&&!p.walking)break
      dad.tick(1/hz)
      actor.tick(1/hz)
    }
    assert.ok(arrived&&recovered&&crossed===1,JSON.stringify([hz,arrived,recovered,crossed,p.zone,q.zone]))
    assert.ok(route.following)
    route.stop()
  }
})
