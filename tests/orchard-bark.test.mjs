import test from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import * as T from 'three'
import {fruitTrees} from '../src/core/orchard.js'

registerHooks({resolve:(id,context,next)=>next(id==='/three/three.module.js'?'three':id,context)})
const {limbs,orchardBark}=await import('../src/render/orchard-bark.js')
const vector=xyz=>new T.Vector3(...xyz)

test('果园接缝共享法线，贴图米制比例随树干半径和扫描覆盖变化',()=>{
  for(const [tree,period] of [['apple',125],['cherry',200]]){
    const bark=limbs(tree)
    bark.grow([[0,-10,0],[0,24,0],[0,96,0]].map(vector),[24,18,11],12)
    const {position,normal,uv}=bark.mesh().attributes
    const stride=33
    assert.equal(position.count%stride,0)
    assert.ok(position.count>3*stride)
    for(let i=0;i<position.count;i+=stride){
      for(const attr of [position,normal]){
        assert.deepEqual(new T.Vector3().fromBufferAttribute(attr,i),
          new T.Vector3().fromBufferAttribute(attr,i+stride-1))
      }
      assert.ok(Math.abs(uv.getY(i)-uv.getY(0)-(position.getY(i)+10)/period)<1e-5)
    }
    assert.ok(Math.abs(uv.getX(stride-1)-uv.getX(0)-Math.PI*48/period)<1e-5)
    assert.ok(Math.abs(uv.getX(position.count-1)-uv.getX(position.count-stride)-Math.PI*22/period)<1e-5)
  }
})

test('实际六株的弯枝、落脚杈和果梗均保留有效截面及原坐标',async t=>{
  t.mock.method(T.TextureLoader.prototype,'load',src=>Object.assign(new T.Texture(),{name:src}))
  const {orchardCrown}=await import('../src/render/orchard-wood.js')
  const original=structuredClone(fruitTrees)
  const surfaces={bark:new T.MeshStandardMaterial()},wood=new Map()
  function piece(group,geo,kind){
    if(surfaces[kind]?.userData.windKind==='orchard')wood.set(group.name,geo)
  }
  orchardCrown({surfaces,piece,shade(){}},new T.Group(),new T.SphereGeometry(1),0)({},1)
  assert.deepEqual(fruitTrees,original)
  assert.equal(wood.size,fruitTrees.length*2)
  for(const tree of fruitTrees)for(const name of [tree.label,tree.label+' stump']){
    const geo=wood.get(name)
    assert.ok(geo,name)
    const support=geo.attributes.fruitWood
    assert.equal(support.count,geo.attributes.position.count)
    assert.equal(support.array.includes(1),name===tree.label)
    for(const attr of Object.values(geo.attributes))assert.ok(attr.array.every(Number.isFinite))
    const normal=geo.attributes.normal
    for(let i=0;i<normal.count;i++){
      const n=new T.Vector3().fromBufferAttribute(normal,i)
      assert.ok(Math.abs(n.length()-1)<1e-5,tree.id+' normal '+i)
    }
    assert.ok(geo.index.count/3<40000)
  }
})

test('同种苹果的木纹有别，伐后根部保留原木纹，树桩切面封口',()=>{
  const make=(id,cut)=>{
    const wood=limbs('apple',id)
    const points=[[0,-10,0],[0,12,0],[1,32,2]]
    if(!cut)points.push([6,76,2])
    wood.grow(points.map(vector),cut?[24,17,15]:[24,17,15,8],12)
    return wood.mesh().attributes
  }
  const whole=make('fuji',false),cut=make('fuji',true),other=make('golden',true)
  assert.notEqual(other.uv.getX(0),cut.uv.getX(0))
  for(let i=0;i<33;i++){
    assert.equal(whole.uv.getX(i),cut.uv.getX(i))
    assert.equal(whole.uv.getY(i),cut.uv.getY(i))
    const k=cut.position.count-i-1
    assert.equal(cut.position.getY(k),32)
    assert.ok(Math.abs(Math.hypot(cut.position.getX(k)-1,cut.position.getZ(k)-2)-15)<1e-5)
  }
})

test('同类树皮共享贴图，风动投影跟随主干',t=>{
  t.mock.method(T.TextureLoader.prototype,'load',src=>Object.assign(new T.Texture(),{name:src}))
  const apple=orchardBark('apple'),pear=orchardBark('pear'),cherry=orchardBark('cherry')
  assert.notEqual(apple,pear)
  assert.equal(apple.map,pear.map)
  for(const key of ['map','normalMap','roughnessMap']){
    assert.notEqual(apple[key],cherry[key])
    for(const kind of ['peach','plum'])assert.equal(orchardBark(kind)[key],cherry[key])
  }
  for(const mat of [apple,pear,cherry]){
    assert.equal(mat.userData.windKind,'orchard')
    assert.equal(mat.map.colorSpace,T.SRGBColorSpace)
    assert.equal(mat.normalMap.colorSpace,T.NoColorSpace)
    assert.equal(mat.roughnessMap.colorSpace,T.NoColorSpace)
    assert.equal(mat.metalness,0)
    assert.equal(mat.map.wrapS,T.RepeatWrapping)
  }
})
