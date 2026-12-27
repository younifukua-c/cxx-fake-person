import test from 'node:test'
import assert from 'node:assert/strict'
import {depth} from '../src/core/country-space.js'
import {clearOverSofa,level} from '../src/core/room.js'
import {jumpHeadroom} from '../src/core/player-jump.js'
import {jumpFromStride} from '../src/core/sofa-vault.js'
import {walkingKeys} from '../src/ui/walking-keys.js'
import {newHousehold} from '../src/core/household.js'
import {moveZone} from '../src/core/grounds.js'
import {estate} from '../src/core/estate.js'
import {initLife} from '../src/core/daily-life.js'

function setup(at=[496,568],yaw=Math.PI/2-.45){
  const world=newHousehold(1),run=estate(world)
  initLife(run,world)
  const actor=world.player,p=actor.person
  for(const other of world.all)other.absent=other!==p
  moveZone(actor,'hall',at,yaw)
  const dx=Math.cos(yaw),dz=Math.sin(yaw)
  const scene={world,run,visit:{focus:{view:'room'},showActions(){}},
    props:{cancel(){},eyes:{direction:(_,z)=>[-dx*z,-dz*z]}},
    life:{free:()=>true,gardening:()=>false,work:{current:()=>null},menu:{showing:()=>false}},panels:{}}
  const keys=walkingKeys(()=>scene,()=>false)
  const w={code:'KeyW',shiftKey:false}
  return {world,actor,p,keys,w,dx,dz}
}

test('空沙发两侧正对与略斜翻越，动作连续、越过靠背、落在地板上且只响一次',()=>{
  for(const [at,side] of [[[496,568],1],[[631,695],-1]])for(const angle of [-.13,0,.13]){
    const {p,world,dx,dz}=setup(at,side*Math.PI/2-.45+angle)
    assert.ok(jumpFromStride(world,dx,dz))
    assert.ok(p.jump?.vault)
    assert.equal(jumpFromStride(world,dx,dz),false)
    let sounds=0,high=0
    for(let frame=0;frame<110&&p.jump;frame++){
      const {x,y}=p,last=p.jump.height
      world.tick(1/60,()=>sounds++)
      const h=p.jump?.height??0
      high=Math.max(high,h)
      assert.ok(Math.abs(h-last)<10&&Math.hypot(x-p.x,(y-p.y)/depth)<9)
      assert.ok(h<=jumpHeadroom(p))
    }
    assert.ok(high>104)
    assert.equal(sounds,1)
    assert.equal(p.jump,null)
    const landing=[p.x,p.y]
    assert.ok(level.walkable(landing)&&clearOverSofa(at,landing))
    assert.equal(level.clear(at,landing),false)
    assert.ok(side*(p.y-at[1])>100)
  }
})

test('W 贴着沙发仍能起跳，空中松手或按住均落稳，继续按住才续走',()=>{
  for(const hold of [false,true]){
    const {p,world,actor,keys,w}=setup()
    keys.down(w)
    function tick(){keys.step();world.tick(1/60)}
    for(let i=0;i<20;i++)tick()
    assert.ok(p.y<575)
    assert.ok(keys.jump()&&p.jump?.vault)
    for(let i=0;i<27;i++)tick()
    assert.equal(actor.go([980,625]),false)
    if(!hold)keys.up(w)
    for(let i=0;i<80&&p.jump;i++)tick()
    assert.equal(p.jump,null)
    assert.ok(Math.abs(p.x-629)<2&&Math.abs(p.y-694)<2)
    const start=p.y
    for(let i=0;i<10;i++)tick()
    assert.ok(hold?p.y>start+1:p.y===start)
    assert.equal(p.walking,hold)
  }
})

test('不跳过茶几、吊灯、坐着的人和被占落点，空格单按仍原地跳',()=>{
  for(const [at,yaw] of [[[719,673],-Math.PI/2-.45],[[464,575],Math.PI/2-.45]]){
    const {world,p,dx,dz}=setup(at,yaw)
    jumpFromStride(world,dx,dz)
    assert.ok(!p.jump?.vault)
  }
  for(const [x,y,seat] of [[563,631,'sofa'],[630,694,null]]){
    const {world,p,dx,dz}=setup()
    world.all.push({zone:'hall',x,y,seat})
    jumpFromStride(world,dx,dz)
    assert.ok(!p.jump?.vault)
  }
  const {world,p}=setup()
  assert.ok(jumpFromStride(world,0,0))
  assert.ok(!p.jump.vault)
})

test('翻越途中有人站到落点时返回原侧，脚落地一次',()=>{
  const {p,world,dx,dz}=setup()
  assert.ok(jumpFromStride(world,dx,dz)&&p.jump?.vault)
  const start=[p.x,p.y]
  let contacts=0
  world.tick(.6)
  assert.ok(p.x>545)
  world.all.push({zone:'hall',x:629,y:694})
  world.tick(1,()=>contacts++)
  assert.equal(p.jump,null)
  assert.deepEqual([p.x,p.y],start)
  assert.equal(contacts,1)
})
