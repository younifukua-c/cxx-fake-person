import {test} from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import * as T from 'three'

registerHooks({resolve:(id,ctx,next)=>next(id==='/three/three.module.js'?'three':id,ctx)})
const {form,joint}=await import('../src/render/sculpt.js')
const {actorRig}=await import('../src/render/actor-rig.js')
const {shirtRows}=await import('../src/render/inspection-shirt.js')
const {rainShell,hipPocket}=await import('../src/render/inspection-coat.js')
const {inspectionCloth}=await import('../src/render/inspection-cloth.js')
const {dressingMotion}=await import('../src/render/inspection-dressing.js')
const {lapCloth}=await import('../src/render/inspection-motion-cloth.js')
const {detailCache}=await import('../src/render/estate-detail.js')

function outfit(t){
  t.mock.method(T.TextureLoader.prototype,'load',()=>new T.Texture())
  const root=new T.Group(),rig=actorRig(root,'gu')
  const {spine,limbs}=rig,outer=joint(spine),cuffs=[]
  const original=new T.MeshPhongMaterial({map:new T.Texture()})
  function cut(parent,rows){
    const piece=form(parent,original,rows,.02,32)
    const pos=piece.geometry.attributes.position
    piece.geometry.setAttribute('tailoring',pos.clone())
    piece.geometry.setAttribute('uv',new T.BufferAttribute(new Float32Array(pos.count*2),2))
    return piece
  }
  const coat=cut(outer,[[-58,135,106],[-42,135,102],[42,129,99],[79,126,98],[166,122,95],[300,140,86],[370,68,57]])
  for(const arm of limbs){
    const upper=joint(arm.arm),lower=joint(arm.elbow)
    cuffs.push(upper,lower)
    arm.sleeve={top:cut(upper,[[-182,44],[20,48]]),lower:cut(lower,[[-179,36],[-151,38],[10,42]])}
    cut(arm.thigh,[[-317,49],[-184,56],[-67,66],[-21,67],[39,58],[61,42]])
    cut(arm.shin,[[-219,43],[24,42]])
  }
  rainShell(root,coat,true)
  const shirt=form(spine,new T.MeshStandardMaterial({map:new T.Texture()}),shirtRows,0,64)
  shirt.userData.part='shirt'
  const person={root,coat,shirt,rig,limbs}
  const wet=inspectionCloth(person,'gu')
  const wear=dressingMotion(spine,outer,coat,[shirt],null,cuffs,limbs,{})
  return {...person,wear,outer,wet,original}
}

test('close shell keeps its scans, lighting and rain separate from the daily outfit',t=>{
  const {coat,shirt,wet,original}=outfit(t)
  wet({clothing:{surface:.7,lining:.25},rainExposure:.8})
  const fabrics=coat.userData.panels
  assert.ok(fabrics.includes(coat.material))
  assert.ok(fabrics.some(m=>m.name==='sleeves'))
  assert.ok(fabrics.some(m=>m.name==='trousers'))
  assert.notEqual(coat.material.map,original.map)
  assert.ok(!fabrics.includes(shirt.material))
  for(const mat of fabrics){
    assert.match(mat.map.name,/flax-diff\.webp$/)
    assert.match(mat.normalMap.name,/flax-nor_gl\.webp$/)
    assert.match(mat.roughnessMap.name,/flax-rough\.webp$/)
    const shader={...T.ShaderLib.standard,uniforms:{}}
    mat.onBeforeCompile(shader)
    assert.match(shader.fragmentShader,/textureSize\(map,0\)/)
    assert.match(shader.fragmentShader,/sewnNormal/)
    assert.match(shader.vertexShader,/360\.\*uv/)
    assert.equal(shader.uniforms.rainCloth.value.x,.7)
  }
})

test('a pocket lifts only its own snaps and follows a bent lap without drift',t=>{
  const person=outfit(t)
  const {coat,shirt,limbs}=person
  const pos=coat.getObjectByName('shell-snaps').geometry.attributes.position
  const resting=pos.array.slice()
  for(const sign of [-1,1]){
    const flap=hipPocket(coat,sign)
    flap(1)
    let moved=0
    for(let i=0;i<pos.count;i++){
      const dz=pos.getZ(i)-resting[i*3+2]
      if(dz===0)continue
      assert.ok(sign*pos.getX(i)>0&&dz>5)
      moved++
    }
    assert.ok(moved>100)
    flap(0)
    assert.deepEqual(pos.array,resting)
  }
  const lap=lapCloth(person)
  for(const limb of limbs)limb.thigh.rotation.x=-1.35
  const buckle=shirt.getObjectByName('waist-brass').geometry.attributes.position
  const original=buckle.array.slice()
  lap.update(false)
  coat.userData.fitTrim()
  shirt.userData.fitTrim()
  assert.notDeepEqual(pos.array,resting)
  assert.notDeepEqual(buckle.array,original)
  lap.reset()
  coat.userData.fitTrim()
  shirt.userData.fitTrim()
  assert.deepEqual(pos.array,resting)
  assert.deepEqual(buckle.array,original)
})

test('either hand carries only the split outer shell and restores the same fasteners',t=>{
  const {root,coat,shirt,outer,wear}=outfit(t)
  const buckle=shirt.getObjectByName('waist-brass')
  const hardware=coat.getObjectByName('shell-snaps')
  const rings=coat.geometry.attributes.position.count/32
  assert.equal(coat.geometry.index.count,(rings-1)*28*6)
  for(const sign of [-1,1])for(const u of [0,.05,.32,.78,1,.63,.12,0]){
    wear(u,sign,false)
    assert.equal(outer.visible,!u)
    assert.equal(shirt.visible,true)
    assert.equal(buckle.parent,shirt)
    const seen=[]
    root.traverseVisible(o=>{
      if(!o.isMesh)return
      seen.push(o)
      assert.ok(o.geometry.attributes.position.array.every(Number.isFinite))
    })
    assert.equal(seen.filter(o=>o.material===buckle.material).length,1)
    assert.equal(seen.filter(o=>o.material===hardware.material).length,3)
    const layer=seen.find(o=>o.material===coat.material)
    assert.equal(layer.geometry.index.count,coat.geometry.index.count)
    assert.equal(layer===coat,!u)
  }
})

test('trousers share a waist seam through a stride, a seated bend and a change of layer',t=>{
  const {root,rig,limbs,shirt,wear}=outfit(t)
  const legs=limbs.map(({thigh})=>thigh.children.find(o=>o.geometry?.attributes.tailoring))
  const rest=legs.map(leg=>leg.geometry.attributes.position.array.slice(0,96))
  function seam(i,side){
    const leg=legs[i],pos=leg.geometry.attributes.position
    const index=pos.count-64+(32+(side<0?-4:12)*limbs[i].sign)%32
    return leg.localToWorld(new T.Vector3().fromBufferAttribute(pos,index))
  }
  for(const u of [0,.21,.47,1,0]){
    wear(u,1,false)
    for(const angle of [0,.58,1.45,0]){
      limbs[0].thigh.rotation.x=-angle
      limbs[1].thigh.rotation.x=angle>1?-angle:angle
      rig.spine.rotation.y=.17*angle
      root.updateMatrixWorld(true)
      shirt.userData.fitTrim()
      for(const s of [-1,1])assert.ok(seam(0,s).distanceTo(seam(1,s))<.001)
      for(const [i,leg] of legs.entries()){
        assert.deepEqual(leg.geometry.attributes.position.array.slice(0,96),rest[i])
        assert.ok(leg.geometry.attributes.normal.array.every(Number.isFinite))
      }
    }
  }
})

test('close inspection selects one scan at the centre of the lens and releases it on exit',async t=>{
  const {root,coat,shirt,wear}=outfit(t)
  wear(0,1,false)
  shirt.userData.fitTrim()
  root.updateMatrixWorld(true)
  const leather=shirt.getObjectByName('waist-hide').material,pouch=coat.getObjectByName('shell-pouch').material
  const original=[leather.map,pouch.map]
  const opaque=[]
  root.traverseVisible(object=>{
    if(object.isMesh)opaque.push({object,material:object.material})
  })
  // Exercise the real raycast and sampler replacement without allocating
  // large bitmaps or creating a graphics context on the test runner.
  const renderer={domElement:{width:7680},capabilities:{maxTextureSize:8192},renderLists:{get:()=>({opaque})}}
  const camera=new T.PerspectiveCamera(28,16/9,2,2000)
  const opened=[],closed=[]
  const cache=detailCache(async(url,size)=>{
    opened.push([url,size])
    return {close:()=>closed.push(url)}
  })
  t.after(()=>cache.release())
  let time=0
  async function focus(x,mat,name){
    const target=shirt.parent.localToWorld(new T.Vector3(x,32,0))
    camera.position.copy(target)
    camera.position.z+=440
    camera.updateMatrixWorld()
    const draw=()=>cache.draw(renderer,root,camera,3,time+=400)
    draw();draw()
    for(let tries=0;tries<30&&!mat.roughnessMap.name.includes('/detail/');tries++){
      await new Promise(resolve=>setTimeout(resolve,25))
      draw()
    }
    assert.deepEqual(opened.splice(0),['diff','nor_gl','rough'].map(id=>['/art/estate/detail/'+name+'-'+id+'.webp',8192]))
    assert.ok(mat.roughnessMap.name.includes('/detail/'))
  }
  await focus(2,leather,'saddle')
  await focus(78,pouch,'flax')
  assert.equal(leather.map,original[0])
  assert.equal(closed.length,3)
  cache.release()
  assert.equal(pouch.map,original[1])
  assert.equal(closed.length,6)
})
