import {test} from 'node:test'
import assert from 'node:assert/strict'
import {presentPortrait,releasePortrait} from '../src/render/inspection-surface.js'
import {cameraFinder} from '../src/render/camera-finder.js'
import {W,H} from '../src/render/lens.js'

function setup(){
  const log=[],nodes=[]
  function make(name){
    const c={getContextAttributes:()=>({alpha:true}),
      setTransform(...m){assert.deepEqual(m,[7680/W,0,0,4320/H,0,0])},
      clearRect(){log.push('clear')},createRadialGradient(){return {addColorStop(){}}},
      fillRect(){log.push('edge')},drawImage(img){log.push(img.id)}}
    c.canvas={width:7680,height:4320,getContext:()=>c,id:name,isConnected:true,dataset:{},
      setAttribute(){},classList:{add(){}},before(...elements){nodes.push(...elements)},
      remove(){nodes.splice(nodes.indexOf(this),1)},ownerDocument:{createElement:()=>make('floor')}}
    return c.canvas
  }
  const stage=make('stage'),portrait=make('actor'),ctx=stage.getContext()
  stage.dataset.sculpt='dad'
  const paint=shared=>presentPortrait(ctx,portrait,shared,c=>log.push('shadow on '+c.canvas.id))
  return {stage,paint,nodes,log}
}

test('观察直接显示原尺寸人物，持续画接触影，暗角只在进入时画一次，退出释放',()=>{
  const {paint,nodes,log,stage}=setup()
  paint()
  const [base,actor]=nodes
  assert.deepEqual(nodes.map(n=>[n.id,n.width,n.height]),[['floor',7680,4320],['actor',7680,4320]])
  paint()
  assert.deepEqual(log,['clear','edge','shadow on floor','shadow on floor'])
  assert.equal(nodes.length,2)
  releasePortrait(stage)
  releasePortrait(stage)
  assert.equal(nodes.length,0)
  assert.equal(base.width,1)
  assert.equal(actor.width,7680)
})

test('相机、全局录像、导出和物证共用画布时合回完整的背景、人物与暗角',()=>{
  const {paint,nodes,log,stage}=setup()
  const camera=cameraFinder(stage,class{})
  paint()
  for(const [open,recording] of [[true,false],[true,true],[false,true]]){
    camera.sync(open,recording)
    paint()
    assert.equal(nodes.length,0)
    assert.deepEqual(log.slice(-3),['shadow on stage','actor','edge'])
  }
  camera.sync(false,false)
  paint()
  assert.equal(nodes.length,2)
  paint(true)
  assert.equal(nodes.length,0)
  assert.deepEqual(log.slice(-3),['shadow on stage','actor','edge'])
  stage.dataset.capture='export'
  paint()
  assert.equal(nodes.length,0)
})
