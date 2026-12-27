import assert from 'node:assert/strict'
import test from 'node:test'
import {registerHooks} from 'node:module'
import * as T from 'three'
import {centimeters} from '../src/core/home-scale.js'
import {mainPassage} from '../src/core/bedroom-passages.js'
import {walkY} from '../src/core/walk-plane.js'

const hook=registerHooks({resolve:(id,ctx,next)=>next(id==='/three/three.module.js'?'three':id,ctx)})
const {cameraLight}=await import('../src/render/camera-light.js')
const {bedroomDoors}=await import('../src/render/estate-bedroom-doors.js')
hook.deregister()

test('补光从实际眼位发出，转身俯视时跟随，数码变焦不收束，开关保留阴影槽',()=>{
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(65,16/9)
  const update=cameraLight(scene)
  const lamp=scene.getObjectByName('Camera fill'),shadow=lamp.shadow
  const count=scene.children.length
  assert.equal(lamp.intensity,0)
  assert.ok(lamp.castShadow&&lamp.visible&&shadow.needsUpdate&&!shadow.autoUpdate)
  const map=shadow.map={}
  const angle=lamp.angle
  for(const [height,pitch,yaw,zoom] of [[166,.3,.6,1],[112,-.96,-1.2,4],[82,-1.42,2.7,12]]){
    camera.position.set(65,centimeters(height),-330)
    camera.rotation.set(pitch,yaw,0,'YXZ')
    camera.zoom=zoom
    camera.updateProjectionMatrix()
    update(camera,true)
    assert.ok(lamp.position.equals(camera.position))
    const aim=lamp.target.position.clone().sub(lamp.position).normalize()
    assert.ok(aim.distanceTo(camera.getWorldDirection(new T.Vector3()))<1e-6)
    assert.equal(lamp.angle,angle)
    assert.ok(lamp.intensity>0&&lamp.distance>0&&shadow.needsUpdate)
    update(camera,false)
    assert.equal(lamp.intensity,0)
    assert.equal(shadow.needsUpdate,false)
    assert.ok(lamp.visible&&lamp.castShadow)
    assert.equal(shadow.map,map)
    assert.equal(scene.children.length,count)
  }
  update(new T.OrthographicCamera(),true)
  assert.equal(lamp.intensity,0)
})

test('第一人称补光深度视锥覆盖门墙，实际主卧移门让光线通过后能再次截断',()=>{
  const scene=new T.Scene(),camera=new T.PerspectiveCamera()
  const plaster=new T.MeshStandardMaterial(),wood=new T.MeshStandardMaterial()
  const shape=new T.BoxGeometry()
  const doors=bedroomDoors({scene,beam:(parent,kind,_color,x,y,z,w,h,d)=>{
    const panel=new T.Matrix4().makeScale(w,h,d).setPosition(x,y,z)
    const piece=new T.InstancedMesh(shape,kind==='plaster'?plaster:wood,1)
    piece.setMatrixAt(0,panel)
    piece.castShadow=piece.receiveShadow=true
    parent.add(piece)
    return panel
  }})
  const root=scene.getObjectByName(mainPassage.name)
  const update=cameraLight(scene,plaster),lamp=scene.getObjectByName('Camera fill')
  const probe=along=>{
    const world=z=>root.localToWorld(new T.Vector3(along,centimeters(164),z))
    camera.position.copy(world(-85))
    camera.lookAt(world(110))
    update(camera,true)
    scene.updateMatrixWorld()
    lamp.shadow.updateMatrices(lamp)
    const lens=lamp.shadow.camera
    const ray=new T.Raycaster(lens.position,lens.getWorldDirection(new T.Vector3()),lens.near,lens.far)
    const panels=ray.intersectObject(root).filter(hit=>hit.object.castShadow)
    assert.ok(world(110).project(lens).length()<1,'远侧接收面应落在补光深度范围内')
    return {blocked:panels.some(hit=>hit.distance<195),power:lamp.intensity}
  }
  doors(0)
  const closed=probe(14)
  assert.ok(closed.blocked&&closed.power>0)
  const [x,y]=mainPassage.point()
  doors(.1,[{zone:'hall',x,y:walkY(x,y)}])
  const open=probe(14)
  assert.ok(!open.blocked&&open.power>closed.power)
  assert.ok(probe(-75).blocked,'门旁实墙依然遮光')
  for(let i=2;i<=18;i++)doors(i/10)
  assert.deepEqual(probe(14),closed)
})
