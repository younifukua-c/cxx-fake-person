import {registerHooks} from 'node:module'
import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
registerHooks({resolve:(id,ctx,next)=>next(id==='/three/three.module.js'?'three':id,ctx)})
const {rainColumns,surface,drift}=await import('../src/render/rain-columns.js')
const {rainReceivers}=await import('../src/render/rain-receivers.js')
const {mobileRain,canopyHit}=await import('../src/render/rain-contact.js')

function field(){
  const scene=new T.Scene(),yard=new T.Group(),surfaces={}
  yard.position.set(1024,-21,915)
  scene.add(yard)
  let samples=0
  const columns=rainColumns(x=>{
    samples++
    return {path:1,pool:x>640?0:1,y:1}
  })
  const receivers=rainReceivers({surfaces,scene},yard)
  function update(life,x=0){
    columns.update(x,0,receivers.layers,receivers.refresh(life))
    return samples
  }
  return {scene,yard,surfaces,columns,update}
}

test('旋转斜屋檐和院外墙按三角面截雨，瓦下通道不穿透，横移一格时保留重合雨柱',()=>{
  const {scene,yard,columns,update}=field(),{rays,landings}=columns
  const porch=new T.Group()
  porch.name='Entry porch'
  porch.position.set(245,320,0)
  porch.rotation.y=.43
  yard.add(porch)
  const roof=new T.Mesh(new T.PlaneGeometry(312,268,4,2).rotateX(-Math.PI/2),new T.MeshStandardMaterial())
  roof.rotation.z=-.4
  porch.add(roof)
  const facade=new T.Group()
  facade.name='FarmhouseFront'
  facade.position.copy(yard.position).add(new T.Vector3(650,200,0))
  const wall=new T.Mesh(new T.PlaneGeometry(1030,350).rotateY(Math.PI/2),new T.MeshStandardMaterial())
  scene.add(facade)
  facade.add(wall)
  const first=update(),ver=landings.version
  assert.equal(update(),first)
  assert.equal(landings.version,ver)
  const covered=[]
  let hits=0,walls=0
  for(let i=0;i<rays.count;i++){
    if(landings.getY(i)!==surface.house)continue
    const h=landings.getX(i),x=rays.getX(i)-h*drift,z=rays.getY(i)
    if(x>500){
      assert.ok(Math.abs(x-650)<.001&&h>=25&&h<=375)
      walls++
    }else{
      const p=roof.worldToLocal(new T.Vector3(x,h,z).add(yard.position))
      assert.ok(Math.abs(p.y)<.001&&Math.abs(p.x)<=156&&Math.abs(p.z)<=134)
      hits++
    }
    covered.push([i,rays.getX(i),rays.getY(i),h])
  }
  assert.ok(hits>45&&walls>3)
  const added=update({},312)-first
  assert.ok(added>0&&added<first*.35)
  for(const [i,x,z,h] of covered)assert.deepEqual([rays.getX(i),rays.getY(i),landings.getX(i)],[x,z,h])
})

test('移动伞随轴倾斜，在人物头肩前截雨，离开后水洼与泥地正确分流',()=>{
  const {yard,columns,update}=field(),{rays,landings}=columns
  const drops=mobileRain(columns,yard.position)
  update()
  let k,m,under=0
  columns.near(250,0,60,i=>{k=i})
  columns.near(820,0,60,i=>{m=i})
  assert.equal(landings.getY(k),surface.pool)
  assert.equal(landings.getY(m),surface.mud)
  const x=rays.getX(k),z=rays.getY(k),height=224
  const actor=new T.Vector3(x-drift*(height*.91),0,z).add(yard.position)
  drops.person(actor,height)
  assert.equal(landings.getY(k),surface.coat)
  assert.ok(landings.getX(k)>height*.99)
  const tip=new T.Vector4(x-drift*300+yard.position.x,300+yard.position.y,z+yard.position.z,79)
  const axis=new T.Vector3(.19,1,.08).normalize()
  drops.umbrella(tip,axis)
  drops.person(actor,height)
  drops.finish()
  assert.equal(landings.getY(k),surface.umbrella)
  assert.ok(Math.abs(landings.getX(k)-300)<.001)
  columns.near(x,z,125,i=>{if(landings.getY(i)===surface.umbrella)under++})
  assert.ok(under>6)
  assert.ok(canopyHit(39,0,axis,79)<canopyHit(-39,0,axis,79))
  assert.equal(canopyHit(115,0,axis,79),-Infinity)
  drops.reset()
  drops.umbrella({...tip,w:0},axis)
  assert.equal(landings.getY(k),surface.pool)
  assert.equal(landings.getX(k),1)
})

test('树木离开实例池、菜畦收获后解除遮雨，静态地面不用重新采样',()=>{
  const {yard,surfaces,columns,update}=field(),{landings}=columns
  const foliage=new T.PlaneGeometry(320,320,35,35).rotateX(-Math.PI/2)
  const mat=new T.MeshStandardMaterial()
  mat.userData.windKind='outerFir'
  const trees=new T.InstancedMesh(foliage,mat,1)
  trees.setMatrixAt(0,new T.Matrix4().makeTranslation(270,560,0))
  const garden=new T.Group()
  garden.name='Kitchen garden'
  const leaf=new T.Mesh(foliage,surfaces.leaf=new T.MeshStandardMaterial())
  leaf.position.set(270,110,0)
  garden.add(leaf)
  yard.add(garden,trees)
  const life={garden:{beds:[{seed:'tomato',growth:100}]}}
  const first=update(life),occupied=height=>{
    let n=0
    columns.near(270,0,200,i=>{
      if(landings.getY(i)===surface.leaf&&landings.getX(i)===height)n++
    })
    return n
  }
  assert.ok(occupied(560)>20)
  const throughfall=occupied(110)
  assert.ok(throughfall>0)
  trees.count=0
  assert.equal(update(life),first)
  assert.equal(occupied(560),0)
  assert.ok(occupied(110)>throughfall+20)
  life.garden.beds[0].growth=0
  leaf.visible=false
  assert.equal(update(life),first)
  assert.equal(occupied(110),0)
})
