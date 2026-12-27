import {test} from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import * as T from 'three'
import {doorTarget,interiorHandle,onBathPanel} from '../src/ui/door-target.js'
import {door} from '../src/core/property-space.js'
import {ironEntry} from '../src/core/property-line.js'
import {atBarn,hayBarn} from '../src/core/estate-layout.js'
import {depth} from '../src/core/country-space.js'
import {mainPassage,sparePassage} from '../src/core/bedroom-passages.js'
import {primaryPassage} from '../src/core/primary-bath.js'
import {bathroomPassage} from '../src/core/wash-layout.js'
import {walkY} from '../src/core/walk-plane.js'

const hook=registerHooks({resolve:(key,context,next)=>next(key==='/three/three.module.js'?'three':key,context)})
const {porchDoor}=await import('../src/render/porch-door.js')
const {partition}=await import('../src/render/estate-bedroom-doors.js')
const {bathroomDoor}=await import('../src/render/bathroom-door.js')
const {fortify}=await import('../src/render/estate-perimeter.js')
const {estateCraft,ground,project}=await import('../src/render/estate-craft.js')
hook.deregister()

const hall={id:'zhou',zone:'hall',x:1330,y:710}
const outside={id:'zhou',zone:'yard',x:440,y:453}
const camera={x:-1052,y:-623,scale:1.6}
const frame={hall:camera}
const screen=(f,[x,y])=>[f.x+x*f.scale,f.y+y*f.scale]
const at=(object,...p)=>project(object.localToWorld(new T.Vector3(...p)))
const rise=Math.sqrt(1-depth**2)
const same=(hit,id,point)=>{
  assert.equal(hit?.id,id)
  assert.ok(Math.hypot(hit.anchor[0]-point[0],hit.anchor[1]-point[1])<1e-6)
}

test('前门旋转时只认实物把手，放大、开足和切墙后不选中门板和门框',()=>{
  const scene=new T.Scene(),grips=[]
  const move=porchDoor({scene,beam(){},rod(){},oval(parent,kind,tint,x,y,z,w){
    if(w===5.5)grips.push([x,y,z])
  }})
  assert.equal(grips.length,2)
  const leaf=scene.getObjectByName('Front door')
  for(const scale of [.8,2,9]){
    const f={...camera,scale},view={hall:f}
    let closed
    for(const front of [0,.25,.5,.75,1]){
      const life={doors:{front}}
      move(life,false)
      const pick=(point,p=hall)=>doorTarget(life,p,view,...point)
      const knob=screen(f,at(leaf,...grips[1]))
      const hit=pick(knob)
      same(hit,'front',knob)
      assert.equal(hit.open,front>=.5)
      assert.equal(hit.amount,front)
      for(const x of [-8,-58,-107])assert.equal(pick(screen(f,at(leaf,x,68,4))),undefined)
      if(front===0){
        closed=knob
        assert.equal(pick(screen(f,at(leaf,...grips[0]))),undefined)
      }
      if(front===1){
        assert.equal(pick(closed),undefined)
        const back=screen(f,at(leaf,...grips[0]))
        same(pick(back),'front',back)
        assert.equal(pick(back,outside),undefined)
      }
      move(life,true)
      if(front===.25)assert.equal(pick(knob,outside),undefined)
      else same(pick(knob,outside),'front',knob)
      assert.equal(pick(knob,{...outside,x:938,y:571}),undefined)
      assert.equal(pick(knob,{...hall,doorAction:{id:'front'}}),undefined)
    }
  }
  assert.equal(doorTarget({},hall,frame,...screen(camera,door.hall)),undefined)
})

test('谷仓把手沿双轨滑行，切去整扇门后不再触发',()=>{
  const view={yard:camera}
  for(const barn of [0,.36,1])for(const side of [-1,1]){
    const [x,y]=atBarn(side*(22+(hayBarn.opening/2+2)*barn),34)
    const p=screen(camera,[x,y-rise*145])
    const pick=(p,point)=>doorTarget({doors:{barn}},p,view,...point)
    for(const h of [129,145,161])same(pick(outside,screen(camera,[x,y-rise*h])),'barn',p)
    assert.equal(pick(outside,screen(camera,[x+20,y-rise*145])),undefined)
    const [u,v]=atBarn(0,-120)
    assert.equal(pick({...outside,x:u,y:v},p),undefined)
    assert.equal(pick(hall,p),undefined)
  }
})

test('铁门的两个锁扣随门扇转动，石柱后的把手不穿墙命中',()=>{
  const scene=new T.Scene(),base=ground(scene,ironEntry.x,ironEntry.y)
  base.rotation.y=ironEntry.yaw
  const grips=new Map()
  const hinges=fortify({piece(){},beam(){},shade(){},oval(parent,kind,tint,x,y,z){
    grips.set(parent,[x,y,z])
  }},scene,base)
  for(const gate of [0,.3,.6,1])for(const {leaf,s} of hinges){
    leaf.rotation.y=-s*1.46*gate
    const p=screen(camera,at(leaf,...grips.get(leaf)))
    const hit=doorTarget({doors:{gate}},outside,{yard:camera},...p)
    if(s<0&&gate>=.6)assert.equal(hit,undefined)
    else same(hit,'gate',p)
  }
})

test('卧室与卫生间命中可见的实物拉手，入墙、切墙和重新闭合时同步',()=>{
  const scene=new T.Scene(),hero={...hall}
  const a={scene,beam(){},rod(){}}
  for(const [wall,id] of [[mainPassage,'familyDoor'],[sparePassage,'twinDoor'],
    [primaryPassage,'primaryDoor'],[bathroomPassage,'indoor']]){
    const shared=wall===bathroomPassage
    const outer=new T.Group()
    scene.add(outer)
    outer.rotation.y=wall.angle
    outer.position.set(wall.x,0,wall.y/depth)
    const update=shared?bathroomDoor(a,outer):partition(a,wall)
    let t=0
    const tick=(who=[])=>update(t+=.2,[hero,...who])
    tick()
    const base=scene.getObjectByName(wall.name)
    const leaf=base.getObjectByName('Left pocket door')
    const pull=leaf.getObjectByName('Folding brass pull')
    const pt=()=>screen(camera,pull?at(pull,0,0,9):
      at(leaf,wall.width/4+(shared?8:0)-6,114,Math.sign(Math.cos(wall.angle))*5.5))
    const pick=p=>interiorHandle(hero,frame,...p)
    const closed=pt()
    same(pick(closed),id,closed)
    assert.equal(interiorHandle({...hero},frame,...closed),undefined)
    assert.equal(pick(screen(camera,at(leaf,0,45,0))),undefined)
    const [x,y]=wall.point()
    tick([{id:'guest',zone:'hall',x,y:walkY(x,y,'hall')}])
    assert.equal(pick(closed),undefined)
    assert.equal(pick(pt()),undefined)
    if(pull)assert.ok(Math.abs(pull.rotation.y)>1.5)
    for(let i=0;i<6;i++)tick()
    same(pick(closed),id,closed)
    if(pull)assert.equal(Math.abs(pull.rotation.y),0)
    if(shared)outer.visible=false
    else base.visible=false
    tick()
    assert.equal(pick(closed),undefined)
  }
})

test('主卫斜看时射线先碰到实体拉手，原来的凹扣确实被门框遮挡',t=>{
  t.mock.method(T.TextureLoader.prototype,'load',()=>new T.Texture())
  const old=globalThis.document
  const ctx={createRadialGradient:()=>({addColorStop(){}}),fillRect(){}}
  globalThis.document={createElement:()=>({getContext:()=>ctx})}
  t.after(()=>{if(old)globalThis.document=old;else delete globalThis.document})
  const scene=new T.Scene(),a=estateCraft(scene)
  a.surfaces.plaster=a.surfaces.matte
  const render=partition(a,primaryPassage)
  a.flush()
  const hero={...hall}
  render(0,[hero])
  scene.updateMatrixWorld(true)
  const dir=new T.Vector3(0,-depth,-rise)
  const strike=point=>{
    const ray=new T.Raycaster(point.clone().addScaledVector(dir,-500),dir,0,500)
    return ray.intersectObject(scene,true)[0]
  }
  for(const name of ['Left pocket door','Right pocket door']){
    const leaf=scene.getObjectByName(name)
    const pull=leaf.getObjectByName('Folding brass pull')
    const grip=pull.localToWorld(new T.Vector3(0,0,9))
    const handle=screen(camera,project(grip))
    same(interiorHandle(hero,frame,...handle),'primaryDoor',handle)
    assert.equal(strike(grip).object.parent,pull)
    const plate=pull.localToWorld(new T.Vector3(0,0,-.5))
    assert.ok(strike(plate).point.distanceTo(plate)>60)
  }
})

test('公卫双轨移门只遮住门板投影内的洁具，露出的开口和剖切后的视野可选',()=>{
  const outer=new T.Group(),wall=bathroomPassage
  outer.rotation.y=wall.angle
  outer.position.set(wall.x,0,wall.y/depth)
  const render=bathroomDoor({beam(){}},outer)
  const front=outer.getObjectByName('Left pocket door')
  const rear=outer.getObjectByName('Right pocket door')
  const hero={...hall},[x,y]=wall.point()
  const guest={id:'guest',zone:'hall',x,y:walkY(x,y,'hall')}
  for(const scale of [.8,1.6,8]){
    const f={...camera,scale},view={hall:f}
    const blocked=point=>onBathPanel(hero,view,...screen(f,point))
    const toilet=[1232,354]
    render(0,[hero])
    for(const point of [toilet,[1260,376],[1236,376],[1265,356],at(front,0,114,0),at(rear,-23,114,0)]){
      assert.equal(blocked(point),true,point.join())
      assert.equal(interiorHandle(hero,view,...screen(f,point)),undefined)
    }
    const handle=screen(f,at(front,wall.width/4+2,114,5.5))
    same(interiorHandle(hero,view,...handle),'indoor',handle)
    assert.equal(blocked([1350,339]),false)
    assert.equal(blocked(at(front,0,-20,0)),false)
    assert.equal(blocked(at(front,0,274,0)),false)
    assert.equal(onBathPanel(hero,{...view,eyes:true},...screen(f,toilet)),false)
    assert.equal(onBathPanel({...hero},view,...screen(f,toilet)),false)
    render(.2,[hero,guest])
    assert.equal(blocked(toilet),false)
    assert.equal(blocked([1275,359]),false)
    assert.equal(interiorHandle(hero,view,...handle),undefined)
    render(.4,[hero])
    assert.equal(blocked(toilet),false)
    assert.equal(blocked([1275,359]),true)
    render(.6,[hero])
    render(.8,[hero])
    assert.equal(blocked(toilet),true)
    outer.visible=false
    render(1,[hero])
    assert.equal(blocked(toilet),false)
    outer.visible=true
  }
})
