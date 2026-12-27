import test from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import * as T from 'three'
import {depth} from '../src/core/country-space.js'
import {feet} from '../src/core/walk-plane.js'

const aliases={'/three/three.module.js':'three','/three/utils/BufferGeometryUtils.js':'three/addons/utils/BufferGeometryUtils.js'}
const hook=registerHooks({resolve:(id,ctx,next)=>next(aliases[id]??id,ctx)})
const {planCutaway}=await import('../src/render/plan-cutaway.js')
const {estateCraft}=await import('../src/render/estate-craft.js')
const {house}=await import('../src/render/estate-house.js')
const {roomSections}=await import('../src/render/estate-section.js')
const {batchFittings}=await import('../src/render/estate-batches.js')
hook.deregister()

const quarter=Math.PI/2
function panel(scene,name,x,y,yaw=0){
  const root=new T.Group()
  root.name=name
  root.position.set(x,0,y/depth)
  root.rotation.y=yaw
  const mesh=new T.Mesh(new T.BoxGeometry(200,300,16))
  mesh.position.y=150
  root.add(mesh)
  scene.add(root)
  return mesh
}

test('斜俯视转向只切前景，侧后方、远墙、默认镜头和院外均保留',()=>{
  const scene=new T.Scene(),hero={x:800,y:600,zone:'hall'}
  const east=panel(scene,'East wall',1050,600,quarter)
  const west=panel(scene,'Parlour west',560,600,-quarter)
  const north=panel(scene,'Main bedroom',800,460)
  const distant=panel(scene,'North kitchen',800,245)
  const doors=panel(scene,'En suite door',1100,730,quarter)
  const cut=planCutaway(scene)
  const angle=(a,who=hero)=>cut(a,who)
  for(const [a,who,expected] of [
    [0,hero,null],[quarter,{...hero,zone:'yard'},null],[quarter,hero,east],
    [-quarter,hero,west],[Math.PI,hero,north],[-Math.PI,hero,north]
  ]){
    const restore=angle(a,who)
    for(const node of [east,west,north,distant,doors])assert.equal(node.visible,node!==expected,node.parent.name)
    restore()
    for(const node of [east,west,north,distant,doors])assert.equal(node.visible,true)
  }
})

test('转向保留既有剖切和私密人物，临时墙脚与挂件在本次绘制结束时恢复',()=>{
  const scene=new T.Scene(),hero={zone:'hall',x:800,y:807}
  const bystander={zone:'hall',x:800,y:550,visibility:1}
  const stairs=panel(scene,'Wall by the stairs',1000,550,quarter)
  const radio=panel(scene,'ReceptionRadio',1000,550,quarter)
  const low=panel(scene,'Wall by the stairs sill',1000,550,quarter)
  low.parent.visible=false
  const office=panel(scene,'Office',1000,807,quarter)
  office.parent.visible=false
  const cut=planCutaway(scene)
  for(const state of [{absent:true},{private:true},{visibility:.3},{zone:'yard'},{}]){
    const visible=Object.keys(state).length===0
    const restore=cut(quarter,hero,[hero,{...bystander,...state}])
    assert.equal(stairs.visible,!visible)
    assert.equal(radio.parent.visible,!visible)
    assert.equal(low.parent.visible,visible)
    assert.equal(office.parent.visible,false)
    restore()
    assert.ok(stairs.visible&&radio.parent.visible&&!low.parent.visible&&!office.parent.visible)
  }
})

test('按角色脚下坐标穿过真实户型，旋转到卧室后墙、厅侧和厨房时墙让开，床和地板不变',t=>{
  t.mock.method(T.TextureLoader.prototype,'load',()=>new T.Texture())
  const data=(w,h)=>({data:new Uint8Array(w*h*4)})
  const ctx=new Proxy({createImageData:data,getImageData:(x,y,w,h)=>data(w,h)},{get:(o,k)=>k in o?o[k]:()=>ctx})
  const previous=globalThis.document
  globalThis.document={createElement:()=>({getContext:()=>ctx})}
  t.after(()=>{if(previous)globalThis.document=previous;else delete globalThis.document})
  const scene=new T.Scene(),a=estateCraft(scene)
  house(a)
  a.flush()
  const sections=roomSections(a),cut=planCutaway(scene)
  batchFittings(scene)
  scene.updateMatrixWorld(true)
  const direction=new T.Vector3(),rise=Math.sqrt(1-depth*depth)
  for(const [x,y,angle,name] of [
    [230,412,Math.PI,'Main bedroom'],[800,340,Math.PI,'North kitchen'],
    [127,743,-quarter,'Parlour west'],[230,412,quarter,'Pantry wall']
  ]){
    const hero={zone:'hall',x,y}
    sections(hero,[hero])
    const wall=scene.getObjectByName(name),before=new Map()
    scene.traverse(o=>before.set(o,o.visible))
    const cast=new T.Raycaster(new T.Vector3(x,28,feet(hero)/depth),
      direction.set(Math.sin(angle)*rise,depth,Math.cos(angle)*rise))
    function covered(){
      const meshes=[]
      wall.traverseVisible(o=>{if(o.isMesh)meshes.push(o)})
      return cast.intersectObjects(meshes,false).length>0
    }
    assert.ok(covered(),'原墙面遮挡 '+name)
    const restore=cut(angle,hero)
    assert.ok(!covered(),'旋转剖切 '+name)
    assert.ok(scene.getObjectByName('Bed').visible&&scene.getObjectByName('Oak floor').visible)
    restore()
    scene.traverse(o=>assert.equal(o.visible,before.get(o),o.name))
  }
})
