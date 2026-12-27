import test from 'node:test'
import assert from 'node:assert/strict'
import {presentEstate,presentSight,clearSight,releaseEstate} from '../src/render/estate-present.js'

function surfaces(){
  const layers=[]
  function layer(){
    return {classList:new Set(),style:{},setAttribute(){},remove(){
      const i=layers.indexOf(this)
      if(i!==-1)layers.splice(i,1)
    }}
  }
  const stage={id:'stage',width:7680,height:4320,dataset:{},isConnected:true,
    before:b=>layers.unshift(b),after:b=>layers.push(b)}
  layers.push(stage)
  const scene={...layer(),width:7680,height:4320},veil={...layer(),width:190,height:108}
  const events=[]
  const ctx={canvas:stage,save(){},restore(){},resetTransform(){},
    getContextAttributes:()=>({alpha:true}),
    getTransform:()=>({a:4,d:3,e:-768,f:-216}),
    clearRect(...args){events.push(['clear',...args])},
    drawImage(source,...args){events.push(['copy',source,...args])}}
  return {scene,stage,ctx,veil,events,layers}
}

test('native presentation keeps the scene, pointer surface and sight field aligned across redraws',()=>{
  const {scene,stage,ctx,veil,events,layers}=surfaces()
  for(let i=0;i<3;i++){
    presentEstate(ctx,scene,true)
    assert.ok(presentSight(ctx,veil,2304,1728))
  }
  assert.deepEqual(layers,[scene,stage,veil])
  assert.deepEqual(veil.style,{left:'-10%',top:'-5%',width:'120%',height:'120%'})
  assert.deepEqual(events,Array(3).fill(['clear',0,0,7680,4320]))
  assert.deepEqual([scene.width,scene.height,stage.width,stage.height],[7680,4320,7680,4320])
  clearSight(stage)
  assert.deepEqual(layers,[scene,stage])
  presentSight(ctx,veil,2304,1728)
  releaseEstate(stage)
  assert.deepEqual(layers,[stage])
})

test('camera, recording, explicit export, survey and resize compose on the requested canvas only',()=>{
  const {scene,stage,ctx,veil,events,layers}=surfaces()
  for(const reason of ['camera','export','survey','resize','opaque']){
    presentEstate(ctx,scene,true)
    assert.ok(presentSight(ctx,veil,2304,1728))
    const inset=surfaces()
    presentEstate(inset.ctx,scene,false)
    assert.deepEqual(layers,[scene,stage,veil])
    if(reason==='camera'||reason==='export')stage.dataset.capture=reason
    if(reason==='resize')stage.width=3840
    ctx.getContextAttributes=()=>({alpha:reason!=='opaque'})
    presentEstate(ctx,scene,true,reason==='survey')
    assert.deepEqual(events.at(-1),['copy',scene,0,0])
    assert.equal(presentSight(ctx,veil,2304,1728),false)
    assert.deepEqual(layers,[stage])
    delete stage.dataset.capture
    stage.width=7680
  }
})
