import test from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import * as T from 'three'

const aliases={
  '/three/three.module.js':'three',
  '/three/utils/BufferGeometryUtils.js':'three/addons/utils/BufferGeometryUtils.js'
}
registerHooks({resolve:(key,ctx,next)=>next(aliases[key]??key,ctx)})
const {batchFurniture,batchFittings}=await import('../src/render/estate-batches.js')

function bounds(item){
  item.updateWorldMatrix(true,true)
  const box=new T.Box3().setFromObject(item,true)
  return [...box.min.toArray(),...box.max.toArray()].map(n=>n.toFixed(4))
}

test('同件家具的固定零件合批，盖子能独立转动，收起餐具不藏桌面',()=>{
  const root=new T.Group(),base=new T.Group(),meal=new T.Group(),hinge=new T.Group()
  root.add(base)
  root.position.set(820,12,80)
  base.position.y=20
  base.rotation.y=.45
  base.add(hinge,meal)
  const wood=new T.MeshStandardMaterial()
  for(const part of [base,hinge,meal]){
    for(const dx of [-2,2]){
      const item=new T.Mesh(new T.BoxGeometry(2,3,4),wood)
      item.position.x=dx
      item.castShadow=true
      part.add(item)
    }
  }
  meal.position.y=8
  hinge.position.z=4
  const expected=[bounds(root),bounds(hinge),bounds(meal)]
  batchFurniture([{root,hinge,meal}])
  assert.deepEqual([bounds(root),bounds(hinge),bounds(meal)],expected)
  assert.equal(hinge.children.length,1)
  assert.ok(hinge.children[0].castShadow)
  hinge.rotation.x=-1.85
  assert.notDeepEqual(bounds(hinge),expected[1])
  meal.visible=false
  let visible=0
  root.traverseVisible(o=>{if(o.isMesh)visible++})
  assert.equal(visible,2)
})

test('同组木板保留颜色和纹理坐标，独立门扇保持独立，扫描植被仍分区',()=>{
  const root=new T.Group(),gate=new T.Group(),mat=new T.MeshStandardMaterial()
  root.add(gate)
  gate.rotation.y=.4
  for(const parent of [root,gate])for(const x of [1,2]){
    const geo=new T.BoxGeometry()
    geo.attributes.uv.setX(0,x*.25)
    const board=new T.InstancedMesh(geo,mat,1)
    board.setMatrixAt(0,new T.Matrix4().makeTranslation(x,0,3))
    board.setColorAt(0,new T.Color(x*.25,.5,1))
    parent.add(board)
  }
  const leaves=new T.InstancedMesh(new T.BoxGeometry(),mat,180)
  leaves.setColorAt(0,new T.Color())
  root.add(leaves)
  batchFittings(root)
  assert.equal(leaves.parent,root)
  assert.equal(gate.children.length,1)
  assert.equal(gate.children[0].material.vertexColors,true)
  assert.equal(mat.vertexColors,false)
  const {position,color,uv}=gate.children[0].geometry.attributes
  for(const i of [0,24]){
    assert.equal(uv.getX(i),i===0?.25:.5)
    assert.equal(color.getX(i),uv.getX(i))
    assert.equal(position.getX(i),i===0?1.5:2.5)
  }
})
