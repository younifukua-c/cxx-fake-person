import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'
import {registerHooks} from 'node:module'
import * as T from 'three'
import {modelIds,skeleton} from '../src/core/actor-spec.js'
import {makeGait,advanceGait,actorScale,depth,stageHeight} from '../src/core/gait.js'
import {newHousehold} from '../src/core/household.js'
import {fruitAccess,fruitTrees,treeStand} from '../src/core/orchard.js'

registerHooks({resolve:(id,ctx,next)=>next(id==='/three/three.module.js'?'three':id,ctx)})
const {dailyPortraits}=await import('../src/render/miniature-portrait.js')
const {actorRig}=await import('../src/render/actor-rig.js')
const {harvestLift}=await import('../src/render/harvest-motion.js')
const {dress,miniatureLeg,sleeves}=await import('../src/render/miniature-costume.js')
const {form}=await import('../src/render/sculpt.js')

function standing(p){
  Object.assign(p,{x:800,y:600,zone:'hall',heading:0,target:0,task:'idle',gesture:null,
    seat:null,seatContact:null,active:null,walking:false,holding:null,transfer:null,speed:0})
  p.gait=makeGait(p,p.y)
}

// Use the production boot, fitted face, hair and tailoring geometry. Skip
// texture decoding and the renderer, neither of which change the vertices.
function assemble(id,makeHead){
  const node=new T.Group(),rig=actorRig(node,id)
  const fabric=new T.MeshStandardMaterial()
  fabric.userData.dailyTailoring=true
  const outfit={cut:(parent,key,rows,sign,fold)=>form(parent,fabric,rows,fold)}
  const sheet=new Uint8Array()
  rig.expression=makeHead(rig.head,id,{0:sheet,1:sheet,dad:sheet,mom:sheet})
  rig.drape=dress(rig.spine,rig.pelvis,id,outfit)
  const shoes=rig.limbs.map(limb=>miniatureLeg(limb,outfit))
  for(const limb of rig.limbs)limb.thumb=sleeves(limb,id,outfit).thumb
  return (p,dt,measure)=>{
    advanceGait(p,p.y,dt,0)
    rig.update(p,dt)
    rig.pelvis.updateMatrix()
    shoes.forEach((plant,i)=>plant(p.gait.legs[i].lift))
    if(!measure)return
    node.scale.setScalar(actorScale(p))
    node.updateMatrixWorld(true)
    return new T.Box3().setFromObject(node,true)
  }
}

test('四个正篇模型在呼吸周期内靴底落地，头顶与标称身高一致，调宽不调高',async t=>{
  t.mock.method(globalThis,'fetch',async path=>({ok:true,json:async()=>JSON.parse(readFileSync('public'+path))}))
  t.mock.method(T.TextureLoader.prototype,'loadAsync',async()=>new T.Texture())
  const makeHead=await dailyPortraits()
  const people=newHousehold(0,true).all
  for(const id of modelIds){
    const p=people.find(q=>q.profile.appearance.model===id)
    const update=assemble(id,makeHead)
    const base=p.height
    for(const [height,width] of [[1,1],[.92,1.09],[1.08,.91]]){
      p.height=base*height
      p.frameWidth=width
      standing(p)
      let total=0,count=0
      for(let i=0;i<300;i++){
        p.elapsed=i/30
        const bounds=update(p,1/30,i%20===0)
        if(!bounds)continue
        assert.ok(Math.abs(bounds.min.y)<.05,id+' 靴底离地 '+bounds.min.y)
        assert.ok(Math.abs(bounds.max.y-p.height)<1,id+' 发顶 '+bounds.max.y)
        total+=bounds.max.y-bounds.min.y
        count++
      }
      assert.ok(Math.abs(total/count-p.height)<.25,id+' 身高偏移 '+(total/count-p.height))
    }
  }
})

test('主屋、院内与门外沿用同一模型比例，无模型与旧舞台使用原骨架尺寸',()=>{
  const p=newHousehold(0,true).player.person
  standing(p)
  const scale=actorScale(p)
  for(const zone of ['yard','outside','hall']){
    assert.equal(actorScale({...p,zone,y:40}),scale)
    assert.equal(actorScale({...p,zone,y:1825}),scale)
  }
  assert.equal(actorScale({...p,profile:null}),p.height/skeleton.units)
  assert.equal(actorScale({...p,zone:undefined}),stageHeight(p)/skeleton.units)
})

test('换算身高后四人步行与慢跑支撑脚在相邻帧保持原地',()=>{
  for(const p of newHousehold(0,true).all){
    for(const speed of [143,313]){
      standing(p)
      Object.assign(p,{walking:true,running:speed>200,speed})
      const contacts=new Set()
      for(let frame=0;frame<240;frame++){
        const before=p.gait.legs.map(leg=>leg.lift===0?[leg.x,leg.y]:null)
        p.x+=speed/90
        advanceGait(p,p.y,1/90,5000)
        if(frame<90)continue
        for(const [i,leg] of p.gait.legs.entries()){
          if(leg.lift||!before[i])continue
          assert.deepEqual([leg.x,leg.y],before[i])
          contacts.add(i)
        }
      }
      assert.equal(contacts.size,2,p.id+' 双脚均需承重')
    }
  }
})

test('不同身高、肩宽和呼吸相位下，获准采摘的果子在脱离果柄时接触手掌',t=>{
  t.mock.method(T.TextureLoader.prototype,'load',()=>new T.Texture())
  const p=newHousehold(0,true).player.person
  const rig=actorRig(new T.Group(),p.profile.appearance.model)
  const height=p.height
  for(const [ratio,width] of [[1,1],[.92,1.09],[1.08,.91]]){
    Object.assign(p,{height:height*ratio,frameWidth:width})
    standing(p)
    p.zone='yard'
    let grips=0
    for(const tree of fruitTrees){
      for(const f of tree.fruit){
        const [x,y]=treeStand(tree,f)
        Object.assign(p,{x,y})
        const {reach,lift}=fruitAccess(p,f)
        if(reach==='unreachable'){
          assert.equal(lift,0)
          continue
        }
        const dx=tree.x+f.dx-x,dz=(tree.y-y)/depth+f.dz
        const heading=Math.atan2(dz,dx)
        Object.assign(p,{heading,target:heading})
        for(const elapsed of [0,2.5,5,7.5]){
          const treePick={treeId:tree.id,fruitId:f.id,height:f.height,dx,dz,lift}
          p.active={treePick,started:true,duration:1}
          p.elapsed=elapsed
          for(const phase of [.45,.6,.64]){
            p.phase=phase
            rig.update(p,1/60)
          }
          assert.equal(rig.root.scale.x,width)
          assert.ok(rig.harvest,f.id+' · '+[p.height,width,elapsed,reach])
          const held=rig.harvest.mesh.getWorldPosition(new T.Vector3()).multiplyScalar(actorScale(p))
          held.y+=harvestLift(p)
          assert.ok(held.distanceTo(new T.Vector3(dx,f.height,dz))<1e-6,f.id+' · '+p.height)
          grips++
        }
        p.active=null
        rig.update(p,1/60)
      }
    }
    assert.ok(grips>0)
  }
})
