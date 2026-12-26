import assert from 'node:assert/strict'
import test from 'node:test'
import {registerHooks} from 'node:module'
import * as T from 'three'
import {mainPassage,sparePassage} from '../src/core/bedroom-passages.js'
import {feet,level,stops,target} from '../src/core/room.js'
import {siteAt} from '../src/core/grounds.js'
import {groundPoint} from '../src/core/property-space.js'
import {bathroomEntry} from '../src/core/estate-layout.js'
import {human} from '../src/core/humans.js'
import {walkY} from '../src/core/walk-plane.js'

registerHooks({resolve:(id,ctx,next)=>next(id==='/three/three.module.js'?'three':id,ctx)})
const {bedroomDoors}=await import('../src/render/estate-bedroom-doors.js')
const main=[285,393],spare=[1200,297],kitchen=[765,232]
const doors=[mainPassage,sparePassage]

test('卧室床边在室内，原浴室入口仍可选，床和门框外侧不能穿行',()=>{
  const hall={x:136,y:-218,scale:2}
  for(const [x,y] of [main,spare,[454,342],[1260,282]]){
    assert.ok(level.walkable([x,y]))
    const foot=feet({x,y})
    const p=groundPoint({hall},x*hall.scale+hall.x,foot*hall.scale+hall.y)
    assert.equal(p.zone,'hall')
    assert.equal(siteAt('hall',x,y),null)
    assert.equal(siteAt('hall',...p.local),null)
    assert.equal(target(...p.local),undefined)
  }
  assert.equal(siteAt('hall',...bathroomEntry.iconAt),'indoor')
  for(const point of [[274,310],[1140,240],[581,405],[1085,268],[505,372]])assert.ok(!level.walkable(point),String(point))
})

test('门厅和厨房往返卧室，人物过门时双扇完全退入墙内，人走后关门',()=>{
  const scene=new T.Scene()
  const update=bedroomDoors({scene,beam(){}})
  const opening=d=>scene.getObjectByName(d.name).getObjectByName('Right pocket door').position.x-d.width/4
  let t=0
  update(t)
  for(const d of doors)assert.equal(opening(d),0)
  for(const [start,end,n] of [[stops.exit,spare,1],[spare,main,2],[main,kitchen,1],[kitchen,spare,1],[spare,stops.exit,1]]){
    const actor=human('zhou',{start},[]),p=actor.person
    p.zone='hall'
    actor.go(end)
    const crossed=new Set()
    for(let i=0;i<1800&&p.walking;i++){
      actor.tick(1/60)
      update(t+=1/60,[p])
      for(const d of doors){
        const [along,out]=d.local(p.x,feet(p))
        if(along< -d.center||along>d.length-d.center)continue
        const gap=Math.hypot(Math.max(0,d.width/2-Math.abs(along)),Math.max(0,Math.abs(out)-18))
        assert.ok(gap>30,[d.name,p.x,feet(p),gap].join())
        if(Math.abs(out)<6){
          assert.ok(opening(d)>d.width/2)
          crossed.add(d)
        }
      }
    }
    assert.deepEqual([p.x,p.y],end)
    assert.equal(crossed.size,n)
    for(let i=0;i<60;i++)update(t+=1/60,[])
    for(const d of doors)assert.equal(opening(d),0)
  }
})

test('门框内头顶和脚边净空，门后没有整面实墙',()=>{
  const scene=new T.Scene(),box=new T.BoxGeometry(),material=new T.MeshBasicMaterial()
  const update=bedroomDoors({scene,beam(parent,kind,colour,x,y,z,w,h,d){
    const part=new T.Mesh(box,material)
    part.position.set(x,y,z)
    part.scale.set(w,h,d)
    parent.add(part)
  }})
  for(const d of doors){
    const root=scene.getObjectByName(d.name),[x,y]=d.point()
    function blocked(along,h){
      scene.updateMatrixWorld(true)
      const origin=root.localToWorld(new T.Vector3(along,h,-28))
      const forward=new T.Vector3(0,0,1).transformDirection(root.matrixWorld)
      return new T.Raycaster(origin,forward,0,56).intersectObject(root).length>0
    }
    update(0,[])
    assert.ok(blocked(7,114))
    update(.1,[{x,y:walkY(x,y,'hall'),zone:'hall'}])
    for(const along of [-50,0,50])for(const h of [3,114,239,256])assert.ok(!blocked(along,h),d.name)
    assert.ok(blocked(0,257),'205 cm 净空之上有连续轨道')
    assert.ok(blocked(d.width/2+7,114))
  }
})
