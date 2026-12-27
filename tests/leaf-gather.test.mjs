import {test} from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import * as T from 'three'
import {actorScale} from '../src/core/gait.js'
import {planPoint,planLocal} from '../src/core/plan-angle.js'
import {yardOrigin} from '../src/core/property-space.js'
import {newHousehold} from '../src/core/household.js'
import {estate} from '../src/core/estate.js'
import {initLife} from '../src/core/daily-life.js'
import {checkpoint,restoreWorld} from '../src/core/checkpoint.js'
import {moveZone} from '../src/core/grounds.js'
import {depth} from '../src/core/country-space.js'
import {cleaningRack} from '../src/core/house-stations.js'
import {changeCleaner} from '../src/core/floor-care.js'
import {handsBusy} from '../src/core/drinking.js'
import {leavesNear,placeLeaf,moveLeaf,settleLeaves} from '../src/core/leaf-litter.js'
import {leafAt,leafAction,leafStand,finishLeaf,sweepPlan,broomPass,finishSweep} from '../src/core/leaf-gather.js'
import {leafGather} from '../src/ui/leaf-gather.js'

const x=-1120,y=670
function sample(t,broom=false,yard={x:0,y:0,scale:1}){
  const w=newHousehold(2),s=estate(w),actor=w.player,p=actor.person
  initLife(s,w)
  if(broom){
    moveZone(actor,'hall',cleaningRack.broom.stand,0)
    assert.equal(changeCleaner(s,p,'broom',true),undefined)
  }
  moveZone(actor,'yard',[x-97,y],0)
  const toast={}
  globalThis.document={getElementById:()=>toast}
  t.after(()=>delete globalThis.document)
  t.mock.method(globalThis,'setTimeout',()=>{})
  const put=(id,a=x,b=y)=>{
    const item={id,kind:'leaf',zone:'yard',x:a,y:b,height:1,born:s.minute-60,species:'maple',angle:.6,size:14,age:1/96}
    assert.equal(placeLeaf(s,item,a,b),true)
    return item
  }
  const get=(id,run=s)=>leavesNear(run,x+80,y,302).find(o=>o.id===id)
  const load=()=>{
    const data=JSON.parse(JSON.stringify(checkpoint(s,w,{box:{},soup:{}},{})))
    const actor=restoreWorld(data).player
    return {actor,p:actor.person,s:data.estate,actions:actions(data.estate,actor)}
  }
  const tick=(until=()=>false)=>{
    for(let i=0;i<450&&!until();i++)w.tick(.04)
  }
  const saves=[]
  function actions(s,a){
    const life={free:()=>true,work:{valid:()=>false},menu:{close(){},showing:()=>false},stowCamera:()=>true}
    return leafGather(s,a,life,{frame:()=>({yard})},()=>saves.push(1))
  }
  return {w,p,actor,s,load,put,get,tick,actions:actions(s,actor),saves}
}

test('走近落叶再弯腰，打断或读档不拿走地上的叶，拿起后放回保留叶龄',t=>{
  const {p,actor,s,load,put,get,tick,actions,saves}=sample(t)
  const item=put('stem')
  assert.equal(leafAt(s,p,x,y).id,item.id)
  const pick=()=>actions.offer(x,y).tap()
  pick()
  tick(()=>p.active?.started)
  assert.equal(p.active.homeReach.h,-2.35)
  assert.ok(get(item.id))
  const pending=load()
  assert.ok(get(item.id,pending.s))
  assert.equal(pending.p.active,null)
  actor.stop()
  tick()
  assert.equal(saves.length,0)
  assert.ok(get(item.id))
  pick()
  tick()
  assert.equal(saves.length,1)
  assert.equal(p.houseCarry,'leaf')
  assert.ok(handsBusy(p))
  assert.equal(p.heldLeaf.id,item.id)
  assert.equal(get(item.id),undefined)
  const saved=load()
  assert.equal(saved.p.heldLeaf.born,item.born)
  assert.equal(saved.p.houseCarry,'leaf')
  let drop
  saved.actions.own((name,label,run)=>{assert.equal(name,'dropLeaf');drop=run})
  drop()
  assert.ok(saved.p.active.homeReach)
  saved.actor.stop()
  assert.ok(saved.p.heldLeaf)
  drop()
  for(let i=0;i<60;i++)saved.actor.tick(.06)
  assert.equal(saved.s.life.keptLeaf,undefined)
  assert.ok(!handsBusy(saved.p))
  assert.equal(get(item.id,saved.s).born,item.born)
})

test('不隔空拾取，原叶移走、位置变化、手中有物、旧菜单重放均不重复拿取',t=>{
  const {p,s,put,get}=sample(t)
  const item=put('twig')
  assert.equal(finishLeaf(s,p,'pickLeaf',item),false)
  p.x=x-51
  p.cupId='mug'
  assert.equal(leafAction(s,p),undefined)
  delete p.cupId
  assert.ok(moveLeaf(s,item,x+8,y))
  assert.equal(finishLeaf(s,p,'pickLeaf',item),false)
  const fresh=get(item.id)
  assert.ok(finishLeaf(s,p,'pickLeaf',fresh))
  assert.equal(finishLeaf(s,p,'pickLeaf',fresh),false)
  assert.equal(finishLeaf(s,p,'dropLeaf',{...fresh,id:'other'}),false)
  assert.ok(finishLeaf(s,p,'dropLeaf',fresh))
  assert.equal(finishLeaf(s,p,'dropLeaf',fresh),false)
})

test('选点、取消、连续扫拢和中途存档，只有刷头经过的落叶移动',t=>{
  const {p,actor,s,put,get,actions,tick,load,saves}=sample(t,true)
  const first=put('first')
  put('neighbour',x+17,y-7*depth)
  put('other',x+57,y+50*depth)
  put('path',x+86,y+6*depth)
  assert.equal(leafAction(s,p),'sweepLeaves')
  const start=()=>actions.offer(x,y).tap()
  start()
  assert.ok(actions.cancel())
  assert.equal(saves.length,0)
  assert.equal(sweepPlan(s,p,first,{x:x+400,y}),undefined)
  const sweep=()=>{start();actions.offer(x+180,y).tap()}
  sweep()
  tick(()=>p.active?.started)
  assert.ok(p.active.floorTool.leafSweep.moves.length>=2)
  actor.stop()
  tick()
  assert.equal(get('first').x,x)
  sweep()
  tick(()=>saves.length===1)
  const loaded=load()
  assert.equal(loaded.p.houseCarry,'broom')
  assert.ok(get('first',loaded.s).x>x+40&&get('first',loaded.s).x<x+80)
  assert.equal(get('path',loaded.s).x,x+86)
  tick()
  assert.equal(saves.length,3)
  for(const id of ['first','neighbour','path']){
    const o=get(id)
    assert.ok(Math.hypot(o.x-x-180,(o.y-y)/depth)<12,id)
    assert.equal(o.born,first.born)
  }
  assert.equal(get('other').x,x+57)
  assert.ok(!s.life.housekeeping.floor)
})

test('扫帚离手、角色离位和重复结算都不会搬动叶片',t=>{
  const {p,s,put,get}=sample(t,true)
  const item=put('one')
  const [leg]=sweepPlan(s,p,item,{x:x+60,y})
  assert.equal(broomPass(s,p,leg),undefined)
  Object.assign(p,leg.at,{heading:leg.face})
  const pass=broomPass(s,p,leg)
  delete p.houseCarry
  assert.equal(finishSweep(s,p,pass),0)
  p.houseCarry='broom'
  p.x+=132
  assert.equal(finishSweep(s,p,pass),0)
  assert.equal(get(item.id).x,item.x)
  Object.assign(p,leg.at)
  assert.equal(finishSweep(s,p,pass),1)
  assert.equal(finishSweep(s,p,pass),0)
})

test('新局场景的原生落叶可捡，改变行进目标、重读或放下都不产生第二片',t=>{
  const {p,actor,s,tick,actions,load,saves}=sample(t)
  settleLeaves(s)
  const leaf=leavesNear(s,p.x,p.y,205).find(item=>leafStand(p,item))
  assert.ok(leaf)
  const pick=()=>actions.offer(leaf.x,leaf.y-1).tap()
  const count=run=>leavesNear(run,p.x,p.y,450).filter(item=>item.id===leaf.id).length
  pick()
  tick(()=>p.walking)
  actor.go([x-103,y])
  tick()
  assert.equal(count(s),1)
  assert.equal(saves.length,0)
  pick()
  tick()
  assert.equal(p.heldLeaf.id,leaf.id)
  assert.equal(count(load().s),0)
  actions.own((name,label,drop)=>drop())
  tick()
  assert.equal(count(load().s),1)
})

// Exercise the real actor and both picking paths without a renderer.
const aliases={'/three/three.module.js':'three','/three/utils/BufferGeometryUtils.js':'three/addons/utils/BufferGeometryUtils.js'}
const hook=registerHooks({resolve:(id,ctx,next)=>next(aliases[id]??id,ctx)})
const {actorRig}=await import('../src/render/actor-rig.js')
const {socket}=await import('../src/render/arm-reach.js')
const {roomPointer}=await import('../src/ui/room-pointer.js')
const {eyeActions}=await import('../src/ui/eye-actions.js')
hook.deregister()

test('弯腰贴近地面抓叶，扫帚从源叶扫到指定区，刷头在地面',t=>{
  for(const broom of [false,true]){
    const {p,put,actions,tick}=sample(t,broom)
    put('wet')
    actions.offer(x,y).tap()
    if(broom)actions.offer(x+61,y).tap()
    tick(()=>p.active?.started)
    const rig=actorRig(new T.Group(),p.profile.appearance.model),scale=actorScale(p)
    for(let i=0;i<=91;i++){
      p.phase=p.active.duration*i/100
      rig.update(p,p.active.duration/100)
      rig.root.parent.updateWorldMatrix(true,true)
      if(broom&&(i===22||i===87)){
        const at=rig.cleaners.broom.group.position.clone().multiplyScalar(scale)
        assert.ok(Math.abs(at.x+p.x-x-(i===87?61:0))<.1)
        assert.ok(Math.abs(at.z*depth+p.y-y)<.1&&Math.abs(at.y+3)<.1)
      }
    }
    if(!broom){
      const hand=socket(rig.limbs[0].hand).multiplyScalar(scale)
      assert.ok(hand.distanceTo(new T.Vector3(x-p.x,-2.35,(y-p.y)/depth))<.1,hand.toArray().join(','))
    }
  }
})

test('眼高逐片取叶根据射线命中的实例区分叠在一起的叶子',t=>{
  const {s,actor,put,actions,tick,p,get}=sample(t)
  put('under')
  put('over')
  const room={frame:()=>({hall:{x:0,y:0,scale:1}})}
  const {direct}=eyeActions(room,s,actor,{field:{leaves:actions}})
  const hit={yard:true,object:{userData:{litter:true,leafIds:['under','over']}},instanceId:1,
    names:['Fallen leaves'],point:new T.Vector3(x,1,y/depth)}
  assert.ok(direct(hit))
  tick()
  assert.equal(p.heldLeaf.id,'over')
  assert.ok(get('under'))
})

test('叶堆中点中的是旋转后的叶片中心，土面落差不会把拾取偏到另一片',t=>{
  const yard={x:50,y:10,scale:2,angle:Math.PI/2,cx:x,cy:y}
  const {put,actions}=sample(t,false,yard)
  put('centre')
  put('adjacent',x+5,y+1)
  const aim=planPoint(yard,x,y,(-3+.52+.09*Math.sin(.6))*Math.sqrt(1-depth*depth))
  assert.equal(actions.offer(...aim).item.id,'centre')
})

test('转动、缩放后的庭院中，点叶取物，点自身放下，右键仍可选取',t=>{
  const {w,s,p,put,tick}=sample(t)
  const node=()=>({style:{setProperty(){}},classList:{toggle(){}},dataset:{},children:[],remove(){},addEventListener(){},
    append(child){this.children.push(child)},replaceChildren(...children){this.children=children},getBoundingClientRect:()=>({width:1672,height:941})})
  const game=node(),toast=node()
  globalThis.window={addEventListener(){}}
  t.after(()=>delete globalThis.window)
  Object.assign(document,{createElement:node,getElementById:id=>id==='game'?game:id==='toast'?toast:null,
    querySelector:()=>null,addEventListener(){}})
  const scale=2,cx=x-50,cy=y-20
  const yard={x:800-cx*scale,y:470-cy*scale,scale,cx,cy,angle:.38}
  const [a,b]=yardOrigin
  const hall={...yard,x:yard.x-a*scale,y:yard.y-b*scale,cx:cx+a,cy:cy+b}
  const room={frame:()=>({...yard,hall,yard}),point:(u,v)=>planLocal(yard,u,v)}
  const visit={focus:{view:'room'},orbiting:()=>false,showActions(){},overlay:{highlight(){}}}
  const life={work:{valid:()=>false},menu:{showing:()=>false,hiddenByWall:()=>false,close(){}},
    free:()=>true,stowCamera:()=>true,gardening:()=>false,farm:{point:()=>false,preview(){}}}
  const pointer=roomPointer(w,s,room,{visit,life,orbit:{},panels:{},props:{cancel(){},fixtures:[]},save(){}})
  const bubble=game.children.find(n=>n.id==='actionBubbles')
  const leaf=put('new')
  const aim=planPoint(yard,x,y,1)
  pointer.hover(...aim)
  assert.equal(bubble.children[0]?.dataset.action,'pickLeaf')
  pointer.point(...aim)
  tick()
  assert.equal(p.heldLeaf.id,leaf.id)
  pointer.hover(...planPoint(yard,p.x,p.y,p.height*.5))
  bubble.children.find(row=>row.dataset.action==='dropLeaf').onclick()
  tick()
  assert.ok(!p.heldLeaf)
  pointer.context(...aim)
  assert.equal(game.children.at(-1).children[0]?.dataset.intent,'pickLeaf')
  game.children.at(-1).children[0].onclick()
  tick()
  assert.equal(p.heldLeaf.id,leaf.id)
  pointer.context(...planPoint(yard,x+80,y+41))
  assert.equal(game.children.at(-1).children[0]?.dataset.intent,'dropLeaf')
})
