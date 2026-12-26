import {registerHooks} from 'node:module'
import assert from 'node:assert/strict'
import {test} from 'node:test'
import * as T from 'three'
import {yardOrigin} from '../src/core/property-space.js'

registerHooks({resolve:(id,ctx,next)=>next(id==='/three/three.module.js'?'three':id,ctx)})
const {grove}=await import('../src/render/estate-grove.js')
const {depth,locate,estateCraft}=await import('../src/render/estate-craft.js')

function understory(t){
  const before=globalThis.document
  t.after(()=>{if(before)globalThis.document=before;else delete globalThis.document})
  const ctx={createRadialGradient:()=>({addColorStop(){}}),fillRect(){},beginPath(){},moveTo(){},
    lineTo(){},stroke(){},save(){},restore(){},translate(){},rect(){},clip(){}}
  globalThis.document={createElement:()=>({getContext:()=>ctx})}
  t.mock.method(T.TextureLoader.prototype,'load',()=>new T.Texture())
  const yard=locate(new T.Group(),...yardOrigin,-21)
  const a=estateCraft(yard)
  const crop=grove(a,yard)
  a.flush()
  yard.updateMatrixWorld()
  return {a,crop,meshes:yard.getObjectByName('Understory').children}
}

test('斜东墙内的次卧和卫生间不长草，墙外仍保留原株和石块',t=>{
  const {a,meshes}=understory(t)
  const roots=new Set(),point=new T.Vector3(),matrix=new T.Matrix4()
  let rocks=0
  for(const mesh of meshes){
    if(mesh.material===a.surfaces.oat)continue
    const pos=mesh.geometry.attributes.position
    for(let i=0;i<mesh.count;i++){
      mesh.getMatrixAt(i,matrix)
      matrix.premultiply(mesh.matrixWorld)
      point.setFromMatrixPosition(matrix)
      if(mesh.material===a.surfaces.stone)rocks++
      else roots.add([Math.round(point.x),Math.round(point.z*depth)].join())
      if(point.x<1200)continue
      for(let j=0;j<pos.count;j++){
        point.fromBufferAttribute(pos,j).applyMatrix4(matrix)
        const y=point.z*depth
        const edge=y<389?1380+(y-57)*184/332:1564-(y-389)*67/210
        assert.ok(point.x>edge,`${mesh.material.type} inside floor at ${point.x},${y}`)
      }
    }
  }
  assert.equal(roots.size,166)
  assert.equal(rocks,39)
  assert.ok(roots.has('1525,248')&&roots.has('1564,465'))
})

test('林下折叶的图集、中脉接雨点、入土叶柄与原菜畦分离，批次不增加',t=>{
  const {a,crop,meshes}=understory(t)
  const {underLeaf,leaf}=a.surfaces
  assert.notEqual(underLeaf,leaf)
  assert.ok(underLeaf.isMeshStandardMaterial&&underLeaf.normalMap&&underLeaf.alphaTest>0)
  assert.equal(underLeaf.userData.windKind,'leaf')
  const blades=meshes.filter(m=>m.material===underLeaf)
  const cells=new Set(),roots=new Map(),matrix=new T.Matrix4()
  for(const mesh of blades){
    const {position,uv,normal}=mesh.geometry.attributes
    const cell=Math.floor(uv.getX(0)*3)
    cells.add(cell)
    const site=new T.Vector3().fromBufferAttribute(mesh.geometry.userData.rainSites,0)
    assert.ok(site.distanceTo(new T.Vector3(0,.53,.58))<1e-6)
    let midrib=false,buried=false
    for(let k=0;k<position.count;k++){
      const v=new T.Vector3().fromBufferAttribute(position,k)
      assert.ok(Math.abs(uv.getX(k)*3-cell-.5)<.491)
      assert.ok(Math.abs(uv.getY(k)-.5)<.471)
      if(v.distanceTo(site)<1e-6)midrib=normal.getY(k)>.9
      if(v.length()<1e-6)buried=uv.getY(k)<.031
    }
    assert.ok(midrib&&buried)
    for(let k=0;k<mesh.count;k++){
      mesh.getMatrixAt(k,matrix)
      const {x,y,z}=new T.Vector3().setFromMatrixPosition(matrix)
      assert.ok(y<=-3)
      const key=[x,z].join()
      if(!roots.has(key))roots.set(key,{x,y,z,n:0})
      roots.get(key).n++
    }
  }
  assert.deepEqual(cells,new Set([0,1,2]))
  assert.deepEqual(new Set(Array.from(roots.values(),r=>r.n)),new Set([4,5,6,7]))
  // Reapply the original seven garden blades to the same roots, using the
  // current spatial batching algorithm for both measurements.
  const original=new T.Group()
  for(const {x,y,z} of roots.values()){
    for(let j=0;j<7;j++)a.piece(original,crop,'leaf',0xffffff,x,y,z,1,1,1)
  }
  a.flush()
  assert.ok(blades.length<=original.children.length)
})
