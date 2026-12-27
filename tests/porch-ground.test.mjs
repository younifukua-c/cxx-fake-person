import test from 'node:test'
import assert from 'node:assert/strict'
import {newHousehold} from '../src/core/household.js'
import {estate} from '../src/core/estate.js'
import {initLife} from '../src/core/daily-life.js'
import {door,groundPoint,onEstate} from '../src/core/property-space.js'
import {doorLocal,porchPoint} from '../src/core/door-space.js'
import {doorAmount,updateDoors} from '../src/core/doorways.js'
import {yard,enterZone,moveZone} from '../src/core/grounds.js'
import {level,target} from '../src/core/room.js'
import {manorCamera} from '../src/render/manor-camera.js'
import {walkPoint,onPorchPanel} from '../src/ui/porch-ground.js'

function project(f,[x,y]){
  return [f.hall.x+x*f.hall.scale,f.hall.y+y*f.hall.scale]
}
const estatePoint=(along,out)=>onEstate('yard',...porchPoint(along,out))

test('从大厅和院落两侧看同一块地板，按斜门槛区分落脚点，平移放大不改变分区',()=>{
  for(const zone of ['hall','yard']){
    const lens=manorCamera(),[x,y]=door[zone]
    lens.connect({zone,x,y})
    for(const factor of [1,2,3]){
      lens.zoom(factor,760,445)
      lens.pan(23,-13)
      const f=lens.frame()
      const check=(at,expected)=>{
        const hit=walkPoint(f,...project(f,at))
        assert.equal(hit.zone,expected,zone+' '+at)
        const [u,v]=onEstate(hit.zone,...hit.local)
        assert.ok(Math.hypot(u-at[0],v-at[1])<1e-6)
      }
      check(door.hall,zone)
      check([1400,780],'hall')
      check([1530,810],'hall')
      check([1450,850],'yard')
      check([1550,850],'yard')
      for(const out of [-90,-20,-1,1,20,67,120,188,230,264]){
        check(estatePoint(0,out),out>0?'yard':'hall')
      }
    }
  }
})

test('门廊可走面沿实际导航边界取点，立柱、门内可走面和其它区域保留原判定',()=>{
  const f={hall:{x:0,y:0,scale:1}}
  let terrace=0,lounge=0
  for(let x=1350;x<=1615;x+=5)for(let y=755;y<=875;y+=5){
    const hit=walkPoint(f,x,y)
    const [along,out]=doorLocal('hall','front',x,y)
    const indoors=level.walkable([x,y]),outside=yard.walkable(porchPoint(along,out))
    if(indoors&&(!outside||out<0)){
      assert.equal(hit.zone,'hall',[x,y].join())
      lounge++
    }else if(outside&&out>0){
      assert.equal(hit.zone,'yard',[x,y].join())
      terrace++
    }
  }
  assert.ok(lounge>100&&terrace>100)
  for(const at of [[734,58],[1424,556],[1074,656],[-170,384],[1843,911],[2135,969],[2900,230]]){
    assert.deepEqual(walkPoint(f,...at),groundPoint(f,...at))
  }
  for(const frame of [f.hall,{...f,eyes:true}]){
    assert.deepEqual(walkPoint(frame,1450,850),groundPoint(frame,1450,850))
  }
})

test('地面点选进出门各先停手开门，返回门厅后点室内地面不会再次经过前门',()=>{
  const w=newHousehold(4),s=estate(w),h=w.player,p=h.person
  initLife(s,w)
  p.nature.caution=85
  const lens=manorCamera()
  lens.connect(p)
  function click(at,expected,passes){
    const f=lens.frame(),hit=walkPoint(f,...project(f,at))
    assert.equal(hit.zone,expected)
    let crossed=0,opening=false,arrived=false
    const finish=()=>h.go(hit.local,()=>{arrived=true})
    if(p.zone===hit.zone)finish()
    else h.go(door[p.zone],()=>{
      assert.equal(doorAmount(s.life,'front'),1)
      assert.ok(enterZone(w,h,hit.zone))
      crossed++
      finish()
    })
    for(let i=0;i<2000&&!arrived;i++){
      updateDoors(s,w)
      h.tick(1/60)
      if(p.doorAction?.id==='front'&&!p.doorAction.closing){
        assert.equal(p.speed,0)
        if(doorAmount(s.life,'front')>0&&doorAmount(s.life,'front')<1)opening=true
      }
    }
    assert.ok(arrived)
    assert.equal(crossed,passes)
    assert.equal(opening,passes>0)
    assert.equal(p.zone,expected)
    assert.ok(Math.hypot(p.x-hit.local[0],p.y-hit.local[1])<2)
  }
  moveZone(h,'hall',[1020,674],0)
  click(estatePoint(0,120),'yard',1)
  click(estatePoint(0,-130),'hall',1)
  click([1400,780],'hall',0)
})
test('门板挡住屋内地面，门扇转开后空出的门洞允许点地通行',()=>{
  const f={hall:{x:52,y:-12,scale:2}}
  const covered=(front,x,y)=>onPorchPanel({doors:{front}},{zone:'yard'},f,52+x*2,-12+y*2)
  assert.equal(covered(0,1455,704),true)
  assert.equal(covered(1,1455,704),false)
  assert.equal(covered(0,1455,855),false)
  assert.equal(covered(0,1380,704),false)
  const inside={zone:'hall'}
  assert.notEqual(target(1455,704)?.[0],'ledger')
  assert.equal(target(1455,704,true)?.[0],'ledger')
  for(const [x,y] of [[1455,730],[1455,740]]){
    assert.equal(onPorchPanel({},inside,f,...project(f,[x,y])),true)
    assert.equal(onPorchPanel({doors:{front:1}},inside,f,...project(f,[x,y])),false)
  }
  // The hinge side remains behind the turned panel.
  for(const front of [0,1])
    assert.equal(onPorchPanel({doors:{front}},inside,f,...project(f,[1485,715])),true)
  assert.equal(onPorchPanel({},inside,f,...project(f,[1455,704])),false)
})
