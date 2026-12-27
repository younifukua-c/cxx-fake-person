import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {registerHooks} from 'node:module'
import * as T from 'three'
import {grip} from '../src/render/actor-contacts.js'

const alias=registerHooks({resolve(id,ctx,next){
  if(id.startsWith('/studio/'))id=new URL('../portrait-studio/'+id.slice(8),import.meta.url).href
  if(id.startsWith('/src/'))id=new URL('..'+id,import.meta.url).href
  return next(id==='/three/three.module.js'?'three':id,ctx)
}})
const {actorRig}=await import('../src/render/actor-rig.js')
const {sleeves}=await import('../src/render/miniature-costume.js')
const {form}=await import('../src/render/sculpt.js')
const {gripTool}=await import('../src/render/arm-reach.js')
const {bindPlayerHands,playerHands}=await import('../src/render/plan-player-hands.js')
alias.deregister()

// A small contact patch for CI. WRIST_MESH runs the same checks on the
// complete scan without an image decoder, a GL context or a running game.
function patch(){
  const mesh={xyz:[],uv:[],weights:[],index:[]}
  for(const y of [-106,-74,-54,-32,0,13,24,36]){
    const i=mesh.xyz.length/3
    for(const z of [-7,7]){
      mesh.xyz.push(9,y,z)
      mesh.uv.push(0,0)
      mesh.weights.push(0,0,1,0,0)
    }
    if(i)mesh.index.push(i-2,i-1,i,i-1,i+1,i)
  }
  return mesh
}
const mesh=process.env.WRIST_MESH?JSON.parse(readFileSync(process.env.WRIST_MESH,'utf8')):patch()
const assets={mesh,map:new T.Texture(),normalMap:new T.Texture(),roughnessMap:new T.Texture()}

function wearer(){
  const rig=actorRig(new T.Group(),'zhou')
  const hands=rig.limbs.map(limb=>{
    const pieces=sleeves(limb,'zhou',{cut:(node,key,rows)=>form(node,0x884433,rows)})
    limb.thumb=pieces.thumb
    limb.fingers[4].visible=false
    return pieces
  })
  for(const prop of [rig.rifle,rig.bowl,rig.ladle,rig.knife,rig.handset])prop.visible=false
  const calls=[]
  const [right,left]=rig.limbs
  left.hand.userData.holdPhone=(...args)=>calls.push(args)
  const update=bindPlayerHands(rig,hands,assets)
  const p={profile:{identity:{name:'周野',age:29}},effect:{}}
  return {rig,right,left,hands,calls,p,draw:()=>update(p)}
}
function scan(limb){
  const visible=[]
  limb.hand.traverseVisible(m=>{if(m.geometry?.attributes.padRest)visible.push(m)})
  assert.ok(visible.length<=1)
  return visible[0]
}
test('扫描资源不可用时保留完整日常手、挂点和握机控制',async t=>{
  const {rig,left,hands}=wearer()
  const previous=left.hand.userData.holdPhone
  const before=left.hand.children.slice()
  t.mock.method(globalThis,'fetch',async()=>({ok:false}))
  t.mock.method(T.TextureLoader.prototype,'loadAsync',async()=>new T.Texture())
  await assert.rejects(playerHands(rig,hands),/未加载高清手模/)
  assert.equal(left.hand.userData.holdPhone,previous)
  assert.deepEqual(left.hand.children,before)
  for(const part of hands)assert.ok(part.palm.visible&&part.thumb.visible)
})
test('主角使用本人的骨架与双手扫描，工具不移位，戴手套后不露指甲',()=>{
  const {rig,right,left,hands,p,draw}=wearer()
  const grip=right.hand.position.clone()
  rig.knife.visible=true
  draw()
  assert.equal(rig.knife.parent,right.hand)
  assert.ok(rig.knife.visible&&right.hand.position.equals(grip))
  const l=scan(left),r=scan(right)
  assert.notEqual(l.geometry,r.geometry)
  assert.equal(l.material.map,assets.map)
  for(const part of hands)assert.ok(!part.palm.visible&&!part.thumb.visible)
  const closed=r.geometry.attributes.position.array.slice()
  rig.knife.visible=false
  draw()
  assert.notDeepEqual(r.geometry.attributes.position.array,closed)
  assert.ok(r.geometry.attributes.position.array.every(Number.isFinite))
  p.heatGear='amber'
  draw()
  assert.ok(!scan(left)&&!scan(right))
  p.heatGear=null
  draw()
  assert.equal(scan(right),r)
  assert.equal(scan(left),l)
})
test('从普通提柄切到细茎握姿时，拇指指蹼给草茎留出贯通的空间，松开后还原',()=>{
  const {right,p,draw}=wearer()
  draw()
  const mesh=scan(right),{index,attributes:{position}}=mesh.geometry
  const open=position.array.slice()
  for(const finger of right.fingers)finger.rotation.z=1.2
  draw()
  const handle=position.array.slice()
  p.heldPlant={kind:'grass'}
  draw()
  assert.notDeepEqual(position.array,handle)
  if(process.env.WRIST_MESH){
    mesh.updateWorldMatrix(true,false)
    const local=right.hand.matrixWorld.clone().invert().multiply(mesh.matrixWorld)
    const axis=new T.Vector3(...grip)
    const points=Array.from({length:position.count},(_,i)=>{
      const point=new T.Vector3().fromBufferAttribute(position,i).applyMatrix4(local)
      return point.setZ(axis.z)
    })
    // Check the triangles too. A web spanning both sides of the axis
    // can seal the grip even when no single vertex is near the stem.
    const tri=new T.Triangle(),closest=new T.Vector3()
    for(let i=0;i<index.count;i+=3){
      tri.setFromPointsAndIndices(points,index.getX(i),index.getX(i+1),index.getX(i+2))
      tri.closestPointToPoint(axis,closest)
      assert.ok(closest.distanceTo(axis)>5.8,'blocked at triangle '+i/3)
    }
  }
  delete p.heldPlant
  draw()
  assert.deepEqual(position.array,handle)
  for(const finger of right.fingers)finger.rotation.z=0
  draw()
  assert.deepEqual(position.array,open)
})
test('手心翻转后扫描断面始终在卷袖前臂内，指尖与手腕同步',()=>{
  const {right,draw}=wearer()
  for(const sign of [1,-1])for(const pitch of [-1.25,0,.9,1.48]){
    right.hand.rotation.set(pitch,.4,-.33)
    right.hand.scale.z=sign
    draw()
    right.hand.updateMatrix()
    const {position,palmRest}=scan(right).geometry.attributes
    let edge=0
    for(let i=0;i<position.count;i++){
      if(palmRest.getY(i)>-35)continue
      const point=new T.Vector3().fromBufferAttribute(position,i).applyMatrix4(right.hand.matrix)
      assert.ok(((point.x+6)/19)**2+((point.z-7)/24)**2<1,'wrist boundary outside the arm')
      assert.ok(point.y>-152&&point.y<-145)
      edge++
    }
    assert.ok(edge>0)
  }
})
test('卷袖到手腕共用同一张身体图集，断面法线连续，袖口不改色',()=>{
  const {rig,hands,draw}=wearer()
  const cloth=hands.map(({top})=>top.material)
  draw()
  for(const [i,limb] of rig.limbs.entries()){
    const mesh=scan(limb)
    const {lower,top}=hands[i]
    assert.equal(top.material,cloth[i])
    assert.equal(lower.material,mesh.material)
    const sleeve=lower.geometry.attributes,wrist=mesh.geometry.attributes
    assert.ok(sleeve.uv.array.every(x=>x>0&&x<1))
    assert.ok(sleeve.tendon.array.every(x=>!x))
    assert.ok(sleeve.palmRest.array.every(x=>!x))
    const n=new T.Vector3(),q=n.clone()
    for(let j=0;j<wrist.position.count;j++){
      if(wrist.palmRest.getY(j)>-35)continue
      n.fromBufferAttribute(wrist.normal,j)
      let match=-Infinity
      for(let k=0;k<sleeve.position.count;k++){
        if(Math.abs(sleeve.position.getY(k)+150)>.5)continue
        q.fromBufferAttribute(sleeve.normal,k)
        match=Math.max(match,n.dot(q))
      }
      assert.ok(match>.99,'visible break in wrist normals')
    }
  }
})
test('握机沿用同一部手机、触碰输入及原手腕朝向，放下后复原',()=>{
  const {rig,left,calls,draw}=wearer()
  draw()
  const held=scan(left),rest=held.geometry.attributes.position.array.slice()
  rig.handset.visible=true
  const touch={reach:0}
  left.hand.rotation.set(.3,.2,.45)
  const q=left.hand.quaternion.clone()
  left.hand.userData.holdPhone(rig.handset,1,touch)
  draw()
  assert.equal(calls[0][2],touch)
  assert.equal(rig.handset.parent,left.hand)
  assert.ok(held.userData.gripping&&rig.handset.visible)
  assert.ok(left.hand.quaternion.equals(q))
  assert.ok(held.geometry.attributes.position.array.every(Number.isFinite))
  rig.handset.visible=false
  left.hand.userData.holdPhone(rig.handset,0)
  left.hand.rotation.set(0,0,0)
  draw()
  assert.equal(held.userData.gripping,false)
  assert.deepEqual(held.geometry.attributes.position.array,rest)
})
test('双手扣住同一工具柄后反复挥动没有累计变形，放下时手指释放',()=>{
  const {rig,right,left,draw}=wearer()
  draw()
  const read=limb=>{
    const {position,palmRest}=scan(limb).geometry.attributes
    const fingers=[]
    for(let i=0;i<position.count;i++)if(palmRest.getY(i)>65)fingers.push(position.getX(i))
    return fingers
  }
  const rest=read(right)
  const tool={right:[-45,757,213],left:[34,886,187],axis:[0,1,0],scale:1}
  gripTool(rig,tool)
  draw()
  const closed=read(right)
  assert.notDeepEqual(closed,rest)
  assert.ok(read(left).every(Number.isFinite))
  gripTool(rig,{...tool,right:[-41,771,207]})
  draw()
  assert.deepEqual(read(right),closed)
  for(const limb of rig.limbs)for(const finger of limb.fingers)finger.rotation.z=0
  draw()
  assert.deepEqual(read(right),rest)
})
