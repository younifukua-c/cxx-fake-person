import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import test from 'node:test'
import * as T from 'three'
import {newHousehold} from '../src/core/household.js'
import {estate,advance,decision} from '../src/core/estate.js'
import {initLife,newMorning,advanceLife} from '../src/core/daily-life.js'
import {syncPeople} from '../src/core/checkpoint.js'
import {feet} from '../src/core/walk-plane.js'
import {actorScale,depth} from '../src/core/gait.js'

registerHooks({resolve:(id,ctx,next)=>next(id==='/three/three.module.js'?'three':id,ctx)})
const {actorRig}=await import('../src/render/actor-rig.js')
const {sleeves}=await import('../src/render/miniature-costume.js')
const {kitchenTools}=await import('../src/render/miniature-kitchen.js')
const {kitchenAndBath}=await import('../src/render/estate-kitchen.js')
const {estateCraft}=await import('../src/render/estate-craft.js')
const {form}=await import('../src/render/sculpt.js')
const v=(...xyz)=>new T.Vector3(...xyz)

function kitchen(t){
  t.mock.method(T.TextureLoader.prototype,'load',()=>new T.Texture())
  const context={createRadialGradient:()=>({addColorStop(){}}),fillRect(){}}
  globalThis.document={createElement:()=>({getContext:()=>context})}
  t.after(()=>{delete globalThis.document})
  const scene=new T.Scene(),a=estateCraft(scene)
  kitchenAndBath(a)
  const board=scene.getObjectByName('Board knife').parent
  const range=scene.getObjectByName('Farmhouse kitchen')
  const pot=range.localToWorld(v(0,91,0))
  board.updateWorldMatrix(true,false)
  return {
    cut:new T.Matrix4().makeTranslation(0,-3,0).multiply(board.matrixWorld.clone().invert()),
    stir:new T.Matrix4().makeTranslation(-pot.x,-pot.y,-pot.z)
  }
}

function cook(p){
  const rig=actorRig(new T.Group(),p.profile.appearance.model)
  const material=new T.MeshStandardMaterial()
  material.userData.dailyTailoring=true
  const outfit={cut:(parent,key,rows,sign,fold)=>form(parent,material,rows,fold)}
  const hands=rig.limbs.map(limb=>{
    const parts=sleeves(limb,rig.model,outfit)
    limb.thumb=parts.thumb
    return parts
  })
  const tools=kitchenTools(rig,hands)
  return {rig,step(dt){
    tools.prepare()
    rig.update(p,dt)
    tools.fit()
    rig.root.updateWorldMatrix(true,true)
  }}
}

// Check the actual knife, skin and sleeve vertices, including the first
// frames in which the cook has arrived but is still turning to the board.
function boardClearance(rig,base){
  let edge=Infinity,skin=Infinity
  const point=v(),m=new T.Matrix4()
  for(const limb of rig.limbs){
    limb.elbow.traverseVisible(mesh=>{
      if(!mesh.isMesh)return
      const tool=mesh.parent===rig.knife
      const points=mesh.geometry.getAttribute('position')
      m.multiplyMatrices(base,mesh.matrixWorld)
      for(let i=0;i<points.count;i++){
        const {x,y,z}=point.fromBufferAttribute(points,i).applyMatrix4(m)
        if(Math.abs(x)>26||Math.abs(z)>15.5)continue
        if(tool)edge=Math.min(edge,y)
        else skin=Math.min(skin,y)
      }
    })
  }
  assert.ok(edge>=-1e-5&&skin>0,'刀刃或手碰穿案板 '+[edge,skin])
  return edge
}

function stirClearance(rig,base,scale){
  const m=new T.Matrix4().multiplyMatrices(base,rig.ladle.matrixWorld)
  const scoop=v(0,19,-144).applyMatrix4(m)
  const radius=23*scale
  if(scoop.y-radius<23.1){
    assert.ok(Math.hypot(scoop.x,scoop.z)+radius<16,'勺头碰锅壁')
    assert.ok(scoop.y-radius>3,'勺头穿过锅底')
  }
  // The tapered shaft has only two vertex rings. Sample its full length
  // to catch contact in the middle, where it crosses the pot's lip.
  for(let z=-144;z<=-44;z++){
    const tip=v(0,0,z).applyMatrix4(m)
    const r=scale*(4+(z+144)*.02)
    if(tip.y-r<=23.1)assert.ok(Math.hypot(tip.x,tip.z)+r<16,'勺柄碰锅沿 '+[tip.x,tip.y,tip.z])
  }
  return scoop
}

test('早餐日程的切菜与搅汤全程按靴底和实物校准，转身时越过锅沿',t=>{
  const plane=kitchen(t)
  const w=newHousehold(2),s=estate(w)
  initLife(s,w)
  decision(s,'admit')
  w.people.gu.person.memory.state.admitted=true
  s.day=2
  s.minute=325
  syncPeople(s,w)
  newMorning(s,w)
  const p=w.people.mom.person,{rig,step}=cook(p)
  const dt=1/60,scale=actorScale(p)
  const base=new T.Matrix4(),stance=new T.Matrix4().makeScale(scale,scale,scale)
  let cuts=0,raised=false,dipped=0
  const arc=new T.Box3()
  while(s.minute<540){
    advance(s,dt*1.5)
    advanceLife(s,w,dt)
    w.tick(dt)
    step(dt)
    if(!rig.knife.visible&&!rig.ladle.visible){
      if(dipped)break
      continue
    }
    stance.setPosition(p.x,0,feet(p)/depth)
    if(rig.knife.visible){
      const edge=boardClearance(rig,base.multiplyMatrices(plane.cut,stance))
      if(edge>7&&Number.isFinite(edge))raised=true
      if(edge<.05&&raised){cuts++;raised=false}
    }else{
      const scoop=stirClearance(rig,base.multiplyMatrices(plane.stir,stance),scale)
      if(scoop.y<19.4){dipped++;arc.expandByPoint(scoop)}
    }
  }
  assert.ok(cuts>=3,'需要连续抬刀和落刀')
  assert.ok(dipped>=120&&arc.max.x-arc.min.x>6&&arc.max.z-arc.min.z>4,'勺头应在汤里绕圈')
})
