import {test} from 'node:test'
import {registerHooks} from 'node:module'
import {readFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {feedSpots,feedAt,takeFeed,placeFeed,returnFeed,advanceFeed,feedStatus,
  feedLimit,kernels,flock,hayPortions,cattlePose} from '../src/core/livestock.js'
import {yard,sites} from '../src/core/grounds.js'
import {atPen} from '../src/core/estate-layout.js'
import {waterPose,channel,firstSip} from '../src/core/pen-sips.js'

registerHooks({resolve:(id,ctx,next)=>next(id==='/three/three.module.js'?'three':id,ctx)})
const {poultryGeometry,poultry}=await import('../src/render/poultry.js')
const {feedingPlaces,heldFeed}=await import('../src/render/feed-portions.js')

test('牛槽、散谷地和鸡窝分别可点，站位可从谷仓走到',()=>{
  for(const [kind,{at,iconAt}] of Object.entries(feedSpots)){
    assert.equal(feedAt(...iconAt),kind)
    const path=yard.route(sites.barn.at,at)
    assert.deepEqual(path.at(-1),at)
  }
  for(const {x,z} of kernels){
    const [u,v]=atPen(x,z)
    assert.equal(feedAt(u,v-4),'grain')
  }
  assert.equal(feedAt(...sites.barn.at),null)
})

test('抱取、归还和投喂互斥，剩余草料和手里的食物分别续接',()=>{
  const life={}
  assert.equal(feedStatus(life,1).held,null)
  assert.deepEqual(life,{})
  assert.equal(takeFeed(life,1,'eggs'),false)
  assert.equal(placeFeed(life,1,'grain'),false)
  assert.ok(takeFeed(life,1,'hay'))
  assert.equal(takeFeed(life,1,'grain'),false)
  assert.equal(placeFeed(life,1,'grain'),false)
  assert.ok(placeFeed(life,1,'hay'))
  assert.equal(placeFeed(life,1,'hay'),false)
  assert.ok(takeFeed(life,1,'hay'))
  assert.equal(placeFeed(life,1,'hay'),false)
  assert.ok(returnFeed(life,1))
  assert.equal(returnFeed(life,1),false)
  assert.ok(takeFeed(life,1,'grain'))
  advanceFeed(life,4)
  const restored=JSON.parse(JSON.stringify(life))
  assert.deepEqual(feedStatus(life,1),feedStatus(restored,1))
  assert.equal(feedStatus(restored,2).stock.grain,feedLimit-1)
  assert.ok(returnFeed(restored,2))
  assert.equal(feedStatus(restored,2).stock.grain,feedLimit)
  assert.equal(feedStatus(restored,2).hay,feedStatus(life,1).hay)
  for(let i=0;i<feedLimit;i++){
    assert.ok(takeFeed(restored,2,'grain'))
    assert.ok(placeFeed(restored,2,'grain'))
    advanceFeed(restored,60)
  }
  assert.equal(takeFeed(restored,2,'grain'),false)
  assert.deepEqual(feedStatus(restored,2).stock,{grain:0,hay:feedLimit})
})

test('牛每低头吃一撮，谷粒各在啄到时移除，读档后保持同一进度',()=>{
  const life={}
  for(const kind of ['hay','grain']){
    takeFeed(life,2,kind)
    placeFeed(life,2,kind)
  }
  let last=hayPortions
  for(let i=0;i<1600;i++){
    advanceFeed(life,.01)
    const {hay,hayTime}=feedStatus(life,2)
    if(hay!==last){
      assert.equal(hay,last-1)
      assert.ok(cattlePose(hayTime)>.999)
      last=hay
    }
  }
  assert.equal(last,0)
  assert.equal(cattlePose(feedStatus(life,2).hayTime),0)
  takeFeed(life,2,'grain')
  placeFeed(life,2,'grain')
  for(const [i,k] of kernels.entries()){
    life.livestock.grainTime=k.time-.00001
    assert.equal(feedStatus(life,2).grain,i+1)
    const restored=JSON.parse(JSON.stringify(life))
    advanceFeed(restored,.00002)
    assert.equal(feedStatus(restored,2).grain,i)
  }
})

test('使用实机鸡鸭网格计算所有啄食帧的喙尖坐标，足底留在地面',async t=>{
  const loader=new GLTFLoader()
  loader.register(()=>({name:'geometry-only',loadMaterial:()=>Promise.resolve(new T.MeshStandardMaterial())}))
  for(const duck of [false,true]){
    const file=duck?'mallard-duck':'farm-hen'
    const src=await readFile(new URL('../public/art/estate/'+file+'.glb',import.meta.url))
    const data=src.buffer.slice(src.byteOffset,src.byteOffset+src.byteLength)
    const {scene}=await loader.parseAsync(data,'')
    scene.updateMatrixWorld(true)
    const mesh=scene.getObjectByProperty('isMesh',true),g=poultryGeometry(mesh)
    const p=g.attributes.position,vertex=new T.Vector3()
    let bill=0,foot=0,error=0,peak=0
    for(let i=0;i<p.count;i++){
      if(p.getZ(i)>p.getZ(bill))bill=i
      if(p.getY(i)<p.getY(foot))foot=i
    }
    for(const [i,b] of flock.entries()){
      if(!!b.duck!==duck)continue
      const root=new T.Group(),pose=poultry(root,b,g,mesh.material)
      const bird=root.children[0]
      const life={penSips:{time:firstSip(b.id),shares:{[b.id]:1}}}
      pose(1,null,waterPose(life,b))
      root.updateMatrixWorld(true)
      bird.getVertexPosition(bill,vertex).applyMatrix4(bird.matrixWorld)
      assert.ok(vertex.y<=channel.level&&channel.level-vertex.y<1.8,b.id+' bill '+vertex.y)
      assert.ok(Math.abs(vertex.z-channel.z)<2&&Math.abs(vertex.x-channel.x)<channel.width/2-3)
      for(const k of kernels.filter(q=>q.bird===i)){
        pose(1,k.time)
        root.updateMatrixWorld(true)
        bird.getVertexPosition(bill,vertex).applyMatrix4(bird.matrixWorld)
        error=Math.max(error,Math.hypot(vertex.x-k.x,vertex.z-k.z))
        peak=Math.max(peak,Math.abs(vertex.y-3.78))
        bird.getVertexPosition(foot,vertex).applyMatrix4(bird.matrixWorld)
        assert.ok(Math.abs(vertex.y-3)<.01)
      }
    }
    t.diagnostic(JSON.stringify({file,error,peak}))
    assert.ok(error<.4&&peak<.3)
  }
})

test('槽内实例和谷粒随进食减少，捡蛋后鸡窝仍在，抱持原点与宽度适配双手',t=>{
  t.mock.method(T.TextureLoader.prototype,'load',()=>new T.Texture())
  const pen=new T.Group(),life={plan:{day:2,chores:{}}}
  const empty=()=>{}
  const meal=feedingPlaces({beam:empty,rod:empty,piece:empty,shade:empty},pen)
  const hay=pen.getObjectByName('Manger hay'),grain=pen.getObjectByName('Scattered kernels')
  meal(life)
  assert.equal(hay.count+grain.count,0)
  for(const kind of ['hay','grain']){
    const held=heldFeed(new T.Group(),kind)
    const size=new T.Box3().setFromObject(held,true).getSize(new T.Vector3())
    assert.ok(Math.abs(size.x-(kind==='hay'?170:85))<18)
    takeFeed(life,2,kind)
    placeFeed(life,2,kind)
  }
  meal(life)
  const full=hay.count
  assert.ok(full>hayPortions&&grain.count===kernels.length)
  const m=new T.Matrix4()
  grain.getMatrixAt(0,m)
  assert.ok(m.elements[13]>100&&hay.position.y>100)
  advanceFeed(life,.84)
  meal(life)
  assert.equal(hay.position.y,0)
  for(const [i,k] of kernels.entries()){
    grain.getMatrixAt(i,m)
    assert.ok(Math.hypot(m.elements[12]-k.x,m.elements[13]-3.78,m.elements[14]-k.z)<.0001)
  }
  advanceFeed(life,4.16)
  meal(life)
  assert.ok(hay.count>0&&hay.count<full&&grain.count>0&&grain.count<kernels.length)
  life.plan.chores.eggs={by:'player'}
  advanceFeed(life,20)
  meal(life)
  assert.equal(hay.count+grain.count,0)
  assert.equal(pen.getObjectByName('Nest eggs').visible,false)
})
