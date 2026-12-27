import {test} from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import * as T from 'three'
import {planBodyHit,publishPlanPick} from '../src/render/plan-body-hit.js'

const hook=registerHooks({resolve:(id,ctx,next)=>next(id==='/three/three.module.js'?'three':id,ctx)})
const {planFigures,registerDailyRig}=await import('../src/render/plan-figures.js')
hook.deregister()

test('日常第一帧、最大放大、复位、观察小窗、暗处轮廓和睡眠均用同一张脸',async t=>{
  const scene=new T.Scene(),node=new T.Group(),portrait=new T.Group()
  const camera=new T.OrthographicCamera(-80,80,200,0,1,1000)
  camera.position.z=400
  camera.updateMatrixWorld()
  const p={id:'dad',height:210,visibility:1,profile:{appearance:{model:'dad'}}}
  const rig={model:'dad'}
  registerDailyRig(node,rig,[])
  const calls=[]
  const figures=planFigures(scene,async(source,id)=>{
    calls.push(id)
    source.resident={
      hide(){portrait.visible=false},
      show(original,body,person){
        assert.equal(body,rig)
        assert.equal(person,p)
        original.visible=false
        portrait.visible=true
        return portrait
      }
    }
  })
  portrait.visible=false
  t.after(()=>publishPlanPick())
  await figures.prepare({},camera,[node],[p])
  assert.deepEqual(calls,['dad'])
  function frame(scale){
    node.visible=true
    const [display]=figures.pose({},camera,scale,[node],[p],1,{})
    assert.equal(display,portrait)
    figures.capture({},camera,scale)
    assert.equal(planBodyHit(12,12),undefined)
    assert.equal(node.visible,false)
    assert.ok(portrait.visible)
  }
  for(const scale of [1.56,16,3.1,1.56,0,16])frame(scale)
  p.visibility=.25
  frame(1)
  Object.assign(p,{private:true,bed:{}})
  frame(1.56)
  figures.pose({},camera,1.56,[],[],1,{})
  assert.equal(portrait.visible,false)
  assert.equal(calls.length,1)
})

test('同一张脸的两个角色使用不同关节，重复请求不增加装配或同时上传模型',async()=>{
  const nodes=[new T.Group(),new T.Group()]
  const people=nodes.map((node,i)=>({id:'p'+i,profile:{appearance:{model:'gu'}}}))
  const order=[]
  nodes.forEach((node,i)=>registerDailyRig(node,{i},[]))
  const figures=planFigures(new T.Scene(),async source=>{
    order.push('start'+source.rig.i)
    await new Promise(done=>setTimeout(done,2))
    source.pose=()=>{}
    order.push('done'+source.rig.i)
  })
  const start=()=>figures.prepare({},null,nodes,people)
  await Promise.all([start(),start(),start()])
  await start()
  assert.deepEqual(order,['start0','done0','start1','done1'])
})
