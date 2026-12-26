import test from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import * as T from 'three'
import {climate} from '../src/core/temperature.js'
import {fillSight,estateSight,lightLevel} from '../src/render/sight.js'

registerHooks({resolve:(id,context,next)=>next(id==='/three/three.module.js'?'three':id,context)})
const {solePressure,trackSampler,growVerge}=await import('../src/render/estate-tread.js')
const {rainfall}=await import('../src/render/estate-rain.js')
const {intersectsView,roomSections}=await import('../src/render/estate-section.js')
const {ground}=await import('../src/render/estate-craft.js')

test('门前草地分区共享原有叶片和受风材质，顶点在本区范围内，空地不预留实例',()=>{
  const yard=new T.Group()
  const material=growVerge(yard,()=>({path:0,y:2}))
  assert.ok(yard.children.length>1)
  const unique=new Set()
  const origin=new T.Vector3(),matrix=new T.Matrix4()
  for(const grass of yard.children){
    assert.equal(grass.material,material)
    assert.equal(grass.geometry,yard.children[0].geometry)
    assert.equal(grass.instanceMatrix.count,grass.count)
    assert.equal(grass.instanceColor.count,grass.count)
    assert.ok(grass.receiveShadow&&grass.frustumCulled)
    assert.ok(grass.boundingSphere.radius<500)
    for(let i=0;i<grass.count;i++){
      grass.getMatrixAt(i,matrix)
      origin.setFromMatrixPosition(matrix)
      assert.ok(grass.boundingSphere.containsPoint(origin))
      unique.add(origin.x+','+origin.z)
    }
  }
  assert.equal(unique.size,yard.children.reduce((n,m)=>n+m.count,0))
  assert.ok(unique.size>6000)
  const track=new T.Group()
  growVerge(track,()=>({path:1,y:2}))
  assert.equal(track.children.length,0)
})

test('脚跟和前掌同次着地只溅水一次，双脚各自回弹，停着不重复触发',()=>{
  const left={},right={}
  const {press,tick,slots,tracks}=solePressure(()=>({path:1,pool:.8,y:-.3}))
  function step(boot,x,h,rain=true){press(boot,x,45,h,0,14,32,rain)}
  tick(0)
  step(left,13,0)
  step(right,36,19)
  assert.equal(slots[0].spray,0)
  tick(.06)
  step(left,13,0)
  step(right,36,1)
  assert.equal(slots.filter(s=>s.spray>0).length,1)
  for(let i=2;i<=11;i++){
    tick(.06*i)
    step(left,13,11)
    step(right,36,0)
  }
  assert.ok(tracks[0].z>0&&tracks[0].z<.75)
  assert.equal(tracks[1].z,1)
  assert.equal(slots[1].land,.06)
  tick(.71)
  step(left,8,1,false)
  assert.equal(slots[2].spray,0)
  tick(2.1)
  assert.ok(tracks.every(o=>o.z===0))
})

test('天气只读温度模拟已有的降水条件，停雨同时关闭线和水圈，水圈与雨滴同相',()=>{
  const yard=new T.Group(),wet={value:1}
  const update=rainfall(yard,{wet,windTime:{value:0}},()=>({path:1,pool:1}))
  const rays=yard.getObjectByName('Slanting rain'),pools=yard.getObjectByName('Rain impacts')
  const array=mesh=>mesh.geometry.attributes.rainSeed.array
  const seeds=new Set()
  for(let i=0;i<array(rays).length;i+=4)seeds.add(array(rays).slice(i,i+4).join())
  assert.ok(pools.geometry.instanceCount>0)
  for(let i=0;i<array(pools).length;i+=4)assert.ok(seeds.has(array(pools).slice(i,i+4).join()))
  for(const [day,id,minute,expected] of [[1,null,780,false],[1,null,1247,true],[1,null,1300,false],
      [2,'frost',780,false],[3,'leak',780,true],[4,'flood',780,true]]){
    wet.value=climate({day,minute,weather:{id}}).intensity
    update(1400,701,true)
    assert.equal(rays.visible,expected)
    assert.equal(pools.visible,expected)
    assert.equal(rays.material.uniforms.cutaway.value,1)
  }
})

test('草地与泥路从同一网格采样，边界外不虚构水洼',()=>{
  const geo=new T.PlaneGeometry(33,30,3,2).rotateX(-Math.PI/2)
  const wear=new T.Float32BufferAttribute(new Float32Array(24),2)
  geo.setAttribute('wear',wear)
  wear.setXY(6,1,.9)
  const sample=trackSampler(geo)
  assert.equal(sample(5.5,0).pool,1)
  assert.equal(sample(-5.5,0).path,0)
  assert.equal(sample(5.5,-100).y,-3)
})

test('正篇日间转向前后交换明暗，脚边和视野中心不压暗',()=>{
  const alpha=(gaze,x,minute)=>{
    const data=new Uint8ClampedArray(200*100*4)
    fillSight(data,200,100,{x:1000,y:584,gaze},estateSight(lightLevel({minute})),2000,1000)
    return data[(50*200+x)*4+3]
  }
  assert.equal(estateSight(0),0)
  assert.equal(alpha(0,100,860),0)
  assert.equal(alpha(0,150,860),0)
  assert.equal(alpha(Math.PI,50,860),0)
  assert.ok(alpha(0,50,860)>105)
  assert.ok(alpha(Math.PI,150,1390)>alpha(Math.PI,150,860))
})

test('隔墙只在镜头和室内角色之间且遮挡视线时剖开，前台家具与脚点不动',()=>{
  const scene=new T.Scene()
  const office=ground(scene,852,544)
  office.name='Office'
  const wall=new T.Mesh(new T.BoxGeometry(320,195,20))
  wall.position.set(160,97.5,0)
  office.add(wall)
  const chair=ground(scene,970,606)
  const before=chair.position.clone()
  const clip=roomSections({scene,beam(){},flush(){}})
  const observer={zone:'hall',x:976,y:402,gaze:0}
  assert.equal(clip(observer),true)
  assert.equal(office.visible,false)
  assert.equal(scene.getObjectByName('Office sill').visible,true)
  assert.equal(clip(observer),false)
  assert.equal(clip({...observer,zone:'yard'}),true)
  assert.equal(office.visible,true)
  assert.equal(clip({...observer,y:567}),false)
  assert.equal(clip({...observer,y:221}),false)
  assert.equal(chair.visible,true)
  assert.ok(before.equals(chair.position))
  const diagonal={x:815,y:557,width:356,dy:-58,top:216}
  assert.equal(intersectsView({...observer,x:1032,y:431},diagonal),true)
  assert.equal(intersectsView({...observer,x:1032,y:528},diagonal),false)
})
