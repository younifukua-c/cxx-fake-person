import test from 'node:test'
import assert from 'node:assert/strict'
import {leafHistory} from '../src/render/leaf-fall.js'
import {canopyWeather} from '../src/core/canopy-weather.js'

const flow={x:.5,y:-.25}
const close=(a,b)=>assert.ok(Math.abs(a-b)<.0001,`${a} != ${b}`)

test('离枝时间和风向积分用统一的短历史，暂停帧不再滑动',()=>{
  const f=leafHistory(),data=f.uniforms.leafHistory.value
  for(let i=0;i<=50;i++)f.advance(i/10,{clock:i/10,loss:i/100},flow)
  const copy=data.slice()
  f.advance(5,{clock:5,loss:.5},flow)
  assert.deepEqual(copy,data)
  for(let i=0;i<data.length;i+=4){
    const [loss,age,x,z]=data.slice(i,i+4)
    if(i)assert.ok(loss>=data[i-4]&&age<=data[i-3])
    close(loss,.5-age/10)
    close(x,flow.x*age)
    close(z,flow.y*age)
  }
  assert.equal(data.at(-4),.5)
  assert.equal(data.at(-3),0)
})

test('读档、跳时、返青、换叶序后不重播历史大批落叶',()=>{
  const f=leafHistory(),history=f.uniforms.leafHistory.value
  f.advance(0,{clock:0,loss:.03},flow)
  f.advance(.1,{clock:1,loss:.07},flow)
  for(const [t,clock,loss,cycle] of [[.2,68,.7,0],[.3,69,.4,0],[.4,70,.6,.4],[2,71,.9,.4],[2.1,1,.98,.4]]){
    f.advance(t,{clock,loss,cycle},flow)
    assert.equal(f.uniforms.leafCycle.value,cycle)
    for(let i=0;i<history.length;i+=4){
      close(history[i],loss)
      assert.ok(!history[i+1]&&!history[i+2]&&!history[i+3])
    }
  }
})

test('同一次秋日阵雨在不同帧率下产生相同的留叶数量和黄化进度',()=>{
  function run(fps){
    const s={day:6,seed:0,life:{season:'autumn'},weather:{id:'flood'}}
    const f=leafHistory(),buffer=f.uniforms.leafHistory.value
    for(let i=0;i<=fps*12;i++){
      s.minute=762+i/fps*1.5
      const air=canopyWeather(s)
      f.advance(i/fps,air,{x:air.wind*air.dx,y:air.wind*air.dz})
    }
    assert.equal(f.uniforms.leafHistory.value,buffer)
    assert.ok(buffer.at(-4)>buffer[0])
    const {leafLoss,leafYellow,leafCycle}=f.uniforms
    return [leafLoss.value,leafYellow.value,leafCycle.value]
  }
  assert.deepEqual(run(12),run(90))
})
