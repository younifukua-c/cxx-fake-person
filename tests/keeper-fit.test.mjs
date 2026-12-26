import {test} from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {readFileSync} from 'node:fs'
import * as T from 'three'

registerHooks({resolve:(id,ctx,next)=>next(id==='/three/three.module.js'?'three':id,ctx)})
const {dailyPortraits}=await import('../src/render/miniature-portrait.js')
const {fittedHead,fitHood}=await import('../src/render/keeper-fit.js')
const {actorRig}=await import('../src/render/actor-rig.js')
const {dress,miniatureLeg,sleeves}=await import('../src/render/miniature-costume.js')
const {form}=await import('../src/render/sculpt.js')

test('全员按同一尺度从鞋底量到发顶，头宽含鬓角，肩宽包含袖山',async t=>{
  t.mock.method(globalThis,'fetch',async path=>({
    ok:true,json:async()=>JSON.parse(readFileSync('public'+path))
  }))
  t.mock.method(T.TextureLoader.prototype,'loadAsync',async()=>new T.Texture())
  const makeHead=await dailyPortraits()
  for(const id of ['zhou','dad','mom','gu'])measure(id,makeHead,t)
})

function measure(id,makeHead,t){
  const {root,head,spine,pelvis,limbs}=actorRig(new T.Group(),id)
  const fabric=new T.MeshStandardMaterial()
  fabric.userData.dailyTailoring=true
  const outfit={cut:(parent,key,rings,sign,fold)=>form(parent,fabric,rings,fold)}
  dress(spine,pelvis,id,outfit)
  const collar=spine.getObjectByName('keeper-collar')
  if(id==='zhou'){
    assert.equal(collar.material,fabric)
    assert.ok(collar.geometry.attributes.woven.array.every(v=>v===1))
  }
  for(const limb of limbs){
    miniatureLeg(limb,outfit)
    sleeves(limb,id,outfit)
  }
  const sheet=new Uint8Array()
  makeHead(head,id,{0:sheet,1:sheet,dad:sheet,mom:sheet})(.4,{gait:{turn:0}})
  const layer=head.children[0]
  const face=layer.getObjectByName('daily-face-'+id)
  assert.ok(face.receiveShadow&&face.material.isMeshStandardMaterial)
  assert.ok(face.parent.children.some(o=>o.geometry?.attributes.optical))
  assert.ok(face.parent.children.some(o=>o.geometry?.attributes.color&&o.receiveShadow))
  root.updateMatrixWorld()
  const full=new T.Box3().setFromObject(root,true).getSize(new T.Vector3())
  const skull=new T.Box3().setFromObject(layer,true).getSize(new T.Vector3())
  const heads=full.y/skull.y,width=skull.x/full.y
  const shoulders=new T.Box3(),pt=new T.Vector3()
  for(const limb of limbs)limb.arm.traverse(o=>{
    const a=o.geometry?.attributes.position
    if(!a)return
    for(let i=0;i<a.count;i++){
      pt.fromBufferAttribute(a,i).applyMatrix4(o.matrixWorld)
      if(pt.y>930)shoulders.expandByPoint(pt)
    }
  })
  const frame=shoulders.getSize(pt).x/skull.x
  t.diagnostic(JSON.stringify({id,heads,frame,width}))
  assert.ok(heads>6.65&&heads<7.15)
  assert.ok(width>.102&&width<.121)
  assert.ok(frame>2.16&&frame<2.61)
}

for(const id of ['zhou','dad','mom','gu'])test(id+' 转头时杯沿目标和头模口点重合，脱下雨帽恢复原尺寸',()=>{
  const neck=new T.Group(),hood=new T.Group()
  const layer=fittedHead(neck,id),mouth=new T.Vector3(0,15,88)
  for(const turn of [-.7,0,.7]){
    neck.rotation.set(.23,turn,-.12)
    const target=neck.localToWorld(mouth.clone()),lip=layer.localToWorld(mouth.clone())
    assert.ok(target.distanceTo(lip)<1e-5)
    hood.position.copy(neck.position)
    fitHood(hood,neck,1)
    assert.ok(hood.scale.y<1&&hood.position.z>0)
    fitHood(hood,null,0)
    assert.deepEqual(hood.scale.toArray(),[1,1,1])
  }
})
