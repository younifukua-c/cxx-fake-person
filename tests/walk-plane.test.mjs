import assert from 'node:assert/strict'
import test from 'node:test'
import {angle,depth} from '../src/core/gait.js'
import {feet,level,standingPoint} from '../src/core/room.js'
import {walkY} from '../src/core/walk-plane.js'
import {newHousehold} from '../src/core/household.js'
import {human} from '../src/core/humans.js'
import {plan} from '../src/core/navigation.js'

const footing=p=>[p.x,feet(p),p.heading]
function checkForward([x,y,yaw],p,dt){
  const dx=p.x-x,dz=(feet(p)-y)/depth
  const forward=dx*Math.cos(p.heading)+dz*Math.sin(p.heading)
  assert.ok(forward>=-1e-6,`${p.id} 在 ${x},${y} 向后滑动 ${-forward}`)
  assert.ok(Math.abs(angle(p.heading-yaw))<=5.6*dt+1e-7,'转身不能瞬间跳转')
}

test('绕行点可从灶台、柜台脚下平面反算回导航坐标，院外坐标不偏移',()=>{
  for(const x of [750,854,903,1004,1014,1090,1167,1275,1311,1394]){
    for(const y of [195,228,263,345,520,541,576,654,810]){
      const footY=feet({x,y,zone:'hall'})
      assert.ok(Math.abs(walkY(x,footY,'hall')-y)<1e-8)
      assert.equal(feet({x,y,zone:'yard'}),y)
      assert.equal(walkY(x,y,'yard'),y)
    }
  }
  assert.ok(feet({x:900,y:270})-feet({x:900,y:249})<15)
})

function pass(start,end,standing,swap=false,dt=1/90){
  const w=newHousehold(181),a=w.player,b=w.people.mom
  for(const p of w.all){
    p.daily=true
    p.zone='hall'
    p.absent=p!==a.person&&p!==b.person
  }
  const heading=Math.atan2((end[1]-start[1])/depth,end[0]-start[0])
  a.relocate(level,'hall',start,heading)
  if(standing)b.relocate(level,'hall',standing,swap?heading+Math.PI:1.57)
  let arrived=0,nearest=Infinity
  a.go(end,()=>arrived++)
  if(swap)b.go(start,()=>arrived++)
  for(let i=0;i*dt<20;i++){
    const before=footing(a.person),other=footing(b.person)
    w.tick(dt)
    const p=a.person,q=b.person
    checkForward(before,p,dt)
    checkForward(other,q,dt)
    nearest=Math.min(nearest,Math.hypot(p.x-q.x,(feet(p)-feet(q))/depth))
    if(!p.walking&&!q.walking)break
  }
  assert.equal(arrived,swap?2:1)
  assert.deepEqual([a.person.x,a.person.y],standingPoint(end))
  if(swap)assert.deepEqual([b.person.x,b.person.y],start)
  return nearest
}

test('厨房双向经过切菜者，压缩区经过站立者，按实际脚距留出摆臂空间',()=>{
  assert.ok(pass([700,210],[815,210])>61)
  assert.ok(pass([853,216],[687,209])>61)
  assert.ok(pass([827,249],[967,249],[900,270])>70)
})

test('大厅侧身擦肩及两人迎面换位，保持衣袖间距且到达回调不重复',()=>{
  assert.ok(pass([900,610],[900,738],[958,675])>90)
  assert.ok(pass([900,610],[900,738],[900,738],true)>98)
})

test('厨房狭道迎面换位，让路后还能绕开已停步的同行者',()=>{
  for(const dt of [1/60,1/90]){
    assert.ok(pass([850,243],[970,258],[970,258],true,dt)>68)
    assert.ok(pass([830,248],[933,247],[933,247],true,dt)>64)
  }
})

const openFloor=plan([[0,440],[1100,440],[1100,860],[0,860]],[])
test('背向起步、走路和跑动中反向改点，根节点原地转正后再向前走',()=>{
  for(const dt of [1/90,1/50]){
    for(const kind of ['起步','走路','跑步','斜转']){
      const start=kind==='起步'
      const h=human('zhou',{area:openFloor,start:[350,650],heading:start?Math.PI:0},[])
      const p=h.person,goal=start?[970,650]:[210,kind==='斜转'?788:650]
      if(!start){
        h.go([970,650],()=>assert.fail('取消的路线不能触发回调'))
        p.running=kind==='跑步'
        for(let i=0;i*dt<.6;i++)h.tick(dt)
        assert.ok(p.speed>100)
      }
      const at=footing(p)
      let done=0,held=0
      h.go(goal,()=>done++)
      for(let i=0;i*dt<8&&!done;i++){
        const before=footing(p)
        h.tick(dt)
        checkForward(before,p,dt)
        if(p.speed===0&&!done){
          held++
          assert.equal(p.x,at[0])
          assert.equal(feet(p),at[1])
          assert.ok(!p.blocker&&!p.yielding)
        }
      }
      assert.ok(held>0)
      assert.equal(done,1)
      assert.deepEqual([p.x,p.y],goal)
    }
  }
})

function meet({laziness=0,lookAway=false,offset=0,cross=0}={}){
  const occupants=[]
  const start=cross?[540,650-cross*260*depth]:[840,650+offset]
  const a=human('zhou',{area:openFloor,start:[200,650],heading:0,occupants},[])
  const b=human('mom',{area:openFloor,start,heading:cross?cross*Math.PI/2:Math.PI,occupants},[])
  const p=a.person,q=b.person
  occupants.push(p,q)
  p.nature={pace:50,laziness}
  if(lookAway)q.gaze=0
  const arrived=[0,0],first=[0,0],max=[0,0]
  let nearest=Infinity
  a.go([840,650],()=>arrived[0]++)
  b.go(cross?[540,650+cross*260*depth]:[200,start[1]],()=>arrived[1]++)
  for(let i=0;i<1350&&(!arrived[0]||!arrived[1]);i++){
    a.tick(1/90);b.tick(1/90)
    const d=Math.hypot(p.x-q.x,(feet(p)-feet(q))/depth)
    nearest=Math.min(nearest,d)
    const deviations=[(p.y-650)/depth,cross?q.x-start[0]:(q.y-start[1])/depth]
    for(const [k,side] of deviations.entries()){
      if(Math.abs(side)>1){
        first[k]||=d
        if(max[k])assert.equal(Math.sign(side),Math.sign(max[k]),'途中不能反复抢同一侧')
        if(Math.abs(side)>Math.abs(max[k]))max[k]=side
      }
      if(i>45&&occupants[k].walking)assert.ok(occupants[k].speed>0,'宽敞路面不应急停')
    }
  }
  assert.deepEqual(arrived,[1,1])
  assert.ok(nearest>95)
  return {first,max}
}

test('迎面先各让半步，视线转开的人不预判，原本错开的两人不改道',()=>{
  const normal=meet()
  assert.ok(normal.first.every(d=>d>250))
  assert.ok(normal.max[0]>35&&normal.max[1]<-35)
  const unaware=meet({lookAway:true})
  assert.equal(unaware.first[1],0)
  assert.ok(unaware.max[0]>normal.max[0]+30)
  assert.deepEqual(meet({offset:80}).max,[0,0])
})

test('不愿绕路的人少走侧向距离，交叉时从先行者身后绕行',()=>{
  const lazy=meet({laziness:100})
  assert.ok(Math.abs(lazy.max[0])<15&&lazy.max[1]<-85)
  const north=meet({cross:1}),south=meet({cross:-1})
  assert.ok(north.max[0]===0&&north.max[1]<-40)
  assert.ok(south.max[0]>40&&south.max[1]===0)
})

test('前路临时堵塞时在岔口之前走另一条路，无需挤到人跟前再后退',()=>{
  const area=plan([[0,480],[960,480],[960,760],[0,760]],[[[415,530],[590,530],[590,690],[415,690]]])
  const occupants=[]
  const walker=human('zhou',{area,start:[100,505],heading:0,occupants},[])
  const other=human('mom',{area,start:[500,505],heading:Math.PI/2,occupants},[]).person
  const p=walker.person
  occupants.push(p,other)
  other.absent=true
  let arrived=0,turn,peak=0
  walker.go([850,505],()=>arrived++)
  for(let i=0;i<1350&&!arrived;i++){
    if(p.x>160)other.absent=false
    walker.tick(1/90)
    if(p.y>506)turn??=p.x
    if(i>45&&p.walking)assert.ok(p.speed>0)
    peak=Math.max(peak,p.y)
  }
  assert.ok(turn<365&&peak>=690)
  assert.equal(arrived,1)
  assert.deepEqual([p.x,p.y],[850,505])
})
