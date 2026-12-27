import test from 'node:test'
import {registerHooks} from 'node:module'
import assert from 'node:assert/strict'
import {setTimeout as wait} from 'node:timers/promises'
import * as T from 'three'
import {readFileSync} from 'node:fs'
import {sizeOf,pairMasters,imageBindings,inventory} from '../tools/estate-quality.mjs'

test('核查内嵌贴图时按实际引用定位，合并图和备用格式保留各自用途',()=>{
  const gltf={images:[{},{},{}],textures:[{source:2,extensions:{EXT_texture_webp:{source:0}}},{source:1}],
    materials:[{normalTexture:{index:0,texCoord:1},pbrMetallicRoughness:{metallicRoughnessTexture:{index:1}}},
      {occlusionTexture:{index:1,extensions:{KHR_texture_transform:{texCoord:2}}}}]}
  const uses=imageBindings(gltf)
  assert.deepEqual(uses[0],[{material:0,slot:'normalTexture',uv:1}])
  assert.deepEqual(uses[0],uses[2])
  assert.deepEqual(uses[1],[{material:0,slot:'metallicRoughnessTexture',uv:0},{material:1,slot:'occlusionTexture',uv:2}])
  gltf.textures[0].source=9
  assert.throws(()=>imageBindings(gltf),/Missing image 9/)
})

test('造型卡片和牧群模型的真实材质分列',()=>{
  const rows=inventory()
  assert.equal(rows.find(r=>r.file==='portrait-studio/wear/beardanchor.webp')?.category,'studio-preview')
  for(const id of ['dairy','farm-hen','mallard-duck']){
    const maps=rows.filter(r=>r.category==='model-image'&&r.file.startsWith('public/art/estate/'+id+'.glb#'))
    for(const slot of ['baseColorTexture','normalTexture','metallicRoughnessTexture']){
      assert.ok(maps.some(r=>r.bindings.some(use=>use.slot===slot)),id+' '+slot)
    }
  }
})

test('only an exact channel with a square master covers an estate preview',()=>{
  const base='public/art/estate/',detail=base+'detail/'
  const rows=pairMasters([
    {file:base+'bark-diff.webp',tier:'below'},{file:base+'bark-rough.webp',tier:'below'},
    {file:detail+'bark-diff.webp',tier:'8K-square'},{file:detail+'bark-rough.webp',tier:'8K-frame'},
    {file:'public/art/other/bark-diff.webp',tier:'below'}
  ])
  assert.deepEqual(rows.filter(r=>r.master),[{file:base+'bark-diff.webp',tier:'below',master:detail+'bark-diff.webp'}])
})

registerHooks({resolve:(id,context,next)=>next(id==='/three/three.module.js'?'three':id,context)})
const {detailCache}=await import('../src/render/estate-detail.js')
const channels=['diff','nor_gl','rough']
function material(id){
  const maps=channels.map(channel=>{
    const t=new T.Texture()
    t.name='/art/estate/'+id+'-'+channel+'.webp'
    t.wrapS=t.wrapT=T.RepeatWrapping
    t.repeat.set(3,4)
    return t
  })
  maps[0].colorSpace=T.SRGBColorSpace
  return new T.MeshStandardMaterial({map:maps[0],normalMap:maps[1],roughnessMap:maps[2]})
}
test('正篇近景扫描逐张检查 8192 方图，木桶维持 ARM 三通道',()=>{
  const models=['cask','rocks','grass','bark','thatch','lime','soil','forged','flax','pome-apple','pome-pear',
    'white-pine','pine-sprig','oak-bark','meadow','pebbles','scree','hearthrock','saddle','veneer','limewash','oldbrick']
  for(const id of ['oak','tile','road','duff','hide','siding','masonry','broadleaf','orchard-bark-brown','orchard-bark-sakura',...models]){
    const maps=id==='oldbrick'?['diff','nor_gl','arm','disp']:
      ['cask','rocks','grass','pine-sprig'].includes(id)?['diff','nor_gl','arm']:id==='broadleaf'?['diff','nor_gl']:channels
    for(const ch of id==='pome-pear'?['diff']:maps){
      const file='public/art/estate/detail/'+id+'-'+ch+'.webp'
      assert.deepEqual(sizeOf(readFileSync(file)),[8192,8192],file)
    }
  }
})

test('第一人称连续转头不重复扫描，视线停稳后仍挑选原生近景材质',()=>{
  const camera=new T.PerspectiveCamera(),cache=detailCache()
  let scans=0
  const renderer={domElement:{width:7680},capabilities:{maxTextureSize:8192},
    renderLists:{get(){scans++;return {opaque:[]}}}}
  cache.draw(renderer,{},camera,2,0)
  for(let frame=1;frame<=90;frame++){
    camera.rotation.y+=.023
    cache.draw(renderer,{},camera,2,frame*20)
  }
  assert.equal(scans,1)
  cache.draw(renderer,{},camera,2,1950)
  assert.equal(scans,2)
  cache.release()
})

test('大面积地表按真实平面命中，前景实物优先，移出边界不选地表',async t=>{
  const camera=new T.OrthographicCamera(-5,5,5,-5,.1,100)
  camera.position.z=10
  camera.updateMatrixWorld()
  const base=new T.Mesh(new T.PlaneGeometry(12,12,194,228),material('duff'))
  base.userData.flatSoil=true
  base.raycast=()=>assert.fail('flat soil should not scan triangles')
  const trunk=new T.Mesh(new T.CylinderGeometry(.35,.43,6,18),material('white-pine'))
  const list=[base,trunk].map(object=>({object,material:object.material}))
  const renderer={renderLists:{get:()=>({opaque:list})},domElement:{width:7680},capabilities:{maxTextureSize:8192}}
  const seen=[]
  for(const [x,z] of [[0,-1],[0,1],[10,-1]]){
    base.position.x=x
    base.updateMatrixWorld()
    trunk.position.z=z
    trunk.updateMatrixWorld()
    const cache=detailCache(async file=>{seen.push(file);return {close(){}}})
    for(const now of [0,400])cache.draw(renderer,{},camera,3,now)
    await wait(0)
    cache.release()
  }
  assert.deepEqual(seen,['duff','white-pine','white-pine'].map(k=>'/art/estate/detail/'+k+'-diff.webp'))
})

test('林间槽位复用后用当前树干命中，替换原先可见的墙面',async t=>{
  const camera=new T.OrthographicCamera(-5,5,5,-5,.1,100)
  camera.position.z=10
  camera.updateMatrixWorld()
  const wall=new T.Mesh(new T.PlaneGeometry(12,12),material('siding'))
  const trunks=new T.InstancedMesh(new T.CylinderGeometry(.4,.5,6,14),material('white-pine'),1)
  const opaque=[wall,trunks].map(object=>({object,material:object.material}))
  const renderer={renderLists:{get:()=>({opaque})},domElement:{width:7680},capabilities:{maxTextureSize:8192}}
  const seen=[]
  const cache=detailCache(async file=>{seen.push(file);return {close(){}}})
  t.after(()=>cache.release())
  for(const [x,time] of [[90,0],[0,900]]){
    trunks.setMatrixAt(0,new T.Matrix4().makeTranslation(x,0,2))
    trunks.instanceMatrix.needsUpdate=true
    for(const now of [time,time+400])cache.draw(renderer,{},camera,4,now)
    await wait(0)
  }
  // The next batch queues behind the prior channel's 100 ms upload interval.
  await wait(120)
  assert.deepEqual(seen.filter(f=>f.endsWith('-diff.webp')),['siding','white-pine'].map(k=>'/art/estate/detail/'+k+'-diff.webp'))
})

test('镜头对准果实时，附近叶片不替换中央果皮',async()=>{
  const camera=new T.OrthographicCamera(-5,5,5,-5,.1,100)
  camera.position.z=10
  camera.updateMatrixWorld()
  const fruit=new T.Mesh(new T.SphereGeometry(.28),material('pome-pear'))
  const leaves=new T.InstancedMesh(new T.PlaneGeometry(.1,.15),material('orchard-leaf'),48)
  for(let i=0;i<48;i++)leaves.setMatrixAt(i,new T.Matrix4().makeTranslation(.7+i%6*.15,i%8*.25-1,2))
  const opaque=[fruit,leaves].map(object=>({object,material:object.material}))
  const renderer={renderLists:{get:()=>({opaque})},domElement:{width:7680},capabilities:{maxTextureSize:8192}}
  const seen=[]
  const cache=detailCache(async file=>{seen.push(file);return {close(){}}})
  for(const now of [0,400])cache.draw(renderer,{},camera,4,now)
  await wait(0)
  cache.release()
  assert.deepEqual(seen,['/art/estate/detail/pome-pear-diff.webp'])
})

test('地毯原图与亚麻微表面各自保留 UV，退回预览时释放全部近景资源',async t=>{
  const name='/art/estate/detail/rug-diff.webp'
  assert.deepEqual(sizeOf(readFileSync('public'+name)),[8192,8192])
  const rug=material('flax')
  rug.map.name=name
  rug.map.repeat.set(1,1)
  rug.normalMap.repeat.set(5,5)
  const base=rug.map,reads=[],closed=[],done=Promise.withResolvers()
  const cache=detailCache(async path=>{
    reads.push(path)
    if(reads.length===3)done.resolve()
    return {width:8192,height:8192,close(){closed.push(path)}}
  })
  t.after(()=>cache.release())
  for(const now of [0,400])cache.update('rug',8192,[rug],now)
  await done.promise
  await wait(0)
  cache.update('rug',8192,[rug],1000)
  assert.deepEqual(reads,[name,'/art/estate/detail/flax-nor_gl.webp','/art/estate/detail/flax-rough.webp'])
  assert.equal(rug.map.name,name)
  assert.notEqual(rug.map,base)
  assert.deepEqual(rug.map.repeat.toArray(),[1,1])
  assert.deepEqual(rug.normalMap.repeat.toArray(),[5,5])
  cache.release()
  assert.equal(rug.map,base)
  assert.equal(closed.length,3)
})

test('mixed forest detail follows the larger visible crown regardless of batch order',async()=>{
  const camera=new T.OrthographicCamera(-5,5,5,-5,.1,100)
  camera.position.z=10
  camera.updateMatrixWorld()
  const crown=(kind,count)=>{
    const object=new T.InstancedMesh(new T.PlaneGeometry(.08,.08),material(kind),count)
    for(let i=0;i<count;i++)object.setMatrixAt(i,new T.Matrix4().makeTranslation(1,.1*(i%10),0))
    return {object,material:object.material}
  }
  const needles=crown('pine-sprig',68),leaves=crown('woodland-leaf',45)
  for(const list of [[leaves,needles],[needles,leaves],[leaves,crown('pine-sprig',23)]]){
    const renderer={renderLists:{get:()=>({opaque:list})},domElement:{width:7680},capabilities:{maxTextureSize:8192}}
    const reads=[]
    const cache=detailCache(async file=>{reads.push(file);return {close(){}}})
    try{
      for(const now of [0,400])cache.draw(renderer,{},camera,5,now)
      await wait(0)
      const name=list.includes(needles)?'pine-sprig':'broadleaf'
      assert.deepEqual(reads,['/art/estate/detail/'+name+'-diff.webp'])
    }finally{cache.release()}
  }
})
test('穿过叶缝的中心射线不抢整片树冠的细节，遮在石墙后的叶片不参与',async t=>{
  const camera=new T.OrthographicCamera(-5,5,5,-5,.1,100)
  camera.position.z=10
  camera.updateMatrixWorld()
  const wall=new T.Mesh(new T.BoxGeometry(4,4,1),material('masonry'))
  const branches=new T.InstancedMesh(new T.PlaneGeometry(.15,.15),material('orchard-leaf'),48)
  for(let i=0;i<48;i++)branches.setMatrixAt(i,new T.Matrix4().makeTranslation((i%8-3.5)*.4,(i%6-2.5)*.4,0))
  const opaque=[wall,branches].map(object=>({object,material:object.material}))
  const renderer={renderLists:{get:()=>({opaque})},domElement:{width:7680},capabilities:{maxTextureSize:8192}}
  const reads=[]
  for(const z of [2,-2]){
    branches.position.z=z
    branches.updateMatrixWorld()
    const cache=detailCache(async url=>{reads.push(url);return {close(){}}})
    t.after(()=>cache.release())
    for(const now of [0,400])cache.draw(renderer,{},camera,2,now)
    await wait(0)
    cache.release()
  }
  assert.deepEqual(reads,['/art/estate/detail/broadleaf-diff.webp','/art/estate/detail/masonry-diff.webp'])
})
test('梨皮只读一张母版并复用同一块 UV，离开后恢复原始凹凸贴图',async t=>{
  const reads=[]
  const cache=detailCache(async url=>{reads.push(url);return {close(){}}})
  t.after(()=>cache.release())
  const m=material('pome-pear'),base=m.map
  m.bumpMap=base
  m.roughnessMap=m.normalMap=null
  for(const time of [0,400])cache.update('pome-pear',8192,[m],time)
  await wait(0)
  cache.update('pome-pear',8192,[m],780)
  assert.deepEqual(reads,['/art/estate/detail/pome-pear-diff.webp'])
  assert.equal(m.bumpMap,m.map)
  assert.deepEqual(m.map.repeat.toArray(),[1792/8192,1792/8192])
  assert.deepEqual(m.map.offset.toArray(),[5760/8192,2816/8192])
  cache.release()
  assert.equal(m.bumpMap,base)
  assert.equal(m.map,base)
})
test('短暂划过不解码，焦点共享纹理，换景释放位图和 GPU 资源，复原 UV 与色彩',async t=>{
  const a=material('oak'),b=a.clone(),base=a.map
  const reads=[],closed=[]
  const cache=detailCache(async(name,width)=>{
    reads.push([name,width])
    return {width,height:width,close:()=>closed.push(name)}
  })
  t.after(()=>cache.release())
  cache.update('tile',8192,[],0)
  cache.update('oak',8192,[a,b],150)
  cache.update('oak',8192,[a,b],310)
  assert.equal(reads.length,0)
  cache.update('oak',8192,[a,b],510)
  await wait(380)
  cache.update('oak',8192,[a,b],920)
  assert.equal(reads.length,3)
  assert.equal(a.map.image.width,8192)
  assert.equal(a.map,b.map)
  assert.deepEqual(a.map.repeat.toArray(),[3,4])
  assert.equal(a.map.colorSpace,T.SRGBColorSpace)
  assert.equal(a.normalMap.colorSpace,T.NoColorSpace)
  let disposed=0
  a.map.addEventListener('dispose',()=>disposed++)
  cache.update('tile',8192,[],940)
  cache.update('tile',8192,[],1390)
  assert.equal(a.map,base)
  assert.equal(closed.length,3)
  assert.equal(disposed,1)
})
test('砖墙粗糙度、金属和环境遮蔽共享 ARM，位移只作用于原有墙面',async t=>{
  const m=material('oldbrick'),arm=m.roughnessMap,relief=new T.Texture()
  arm.name='/art/estate/oldbrick-arm.webp'
  m.aoMap=m.metalnessMap=arm
  relief.name='/art/estate/oldbrick-disp.webp'
  const chimney=m.clone()
  m.displacementMap=relief
  const done=Promise.withResolvers()
  const cache=detailCache(async name=>{
    if(name.endsWith('-disp.webp'))done.resolve()
    return {close(){}}
  })
  t.after(()=>cache.release())
  const focus=time=>cache.update('oldbrick',8192,[m,chimney],time)
  focus(0)
  focus(400)
  await done.promise
  await wait(0)
  focus(900)
  assert.notEqual(m.roughnessMap,arm)
  assert.equal(m.roughnessMap,m.aoMap)
  assert.equal(chimney.metalnessMap,m.aoMap)
  assert.equal(chimney.displacementMap,null)
  assert.equal(m.displacementMap.name,'/art/estate/detail/oldbrick-disp.webp')
  cache.release()
  assert.equal(m.displacementMap,relief)
  assert.equal(m.roughnessMap,arm)
})
test('草木图正反面使用纸张颜色、法线和粗糙度原图',()=>{
  for(const id of channels){
    const file='paper-'+id+'.webp'
    assert.deepEqual(sizeOf(readFileSync('public/art/estate/detail/'+file)),[8192,8192])
    assert.deepEqual(sizeOf(readFileSync('public/art/estate/'+file)),[2048,2048])
  }
})
test('观察内衫保留原始长宽和衣片纹理坐标，转向手中钥匙时释放三张原图',async t=>{
  const plaid=material('plaid'),base=plaid.map
  const loaded=[],closed=[],complete=Promise.withResolvers()
  for(const id of channels){
    const file='plaid-'+id+'.webp'
    assert.deepEqual(sizeOf(readFileSync('public/art/estate/detail/'+file)),[8192,4096])
    assert.deepEqual(sizeOf(readFileSync('public/art/estate/'+file)),[2048,1024])
  }
  const cache=detailCache(async(path,width,signal,height)=>{
    loaded.push([path,width,height])
    if(loaded.length===3)complete.resolve()
    return {close:()=>closed.push(path)}
  })
  t.after(()=>cache.release())
  const shirt=now=>cache.update('plaid',8192,[plaid],now)
  shirt(0)
  shirt(400)
  await complete.promise
  await wait(0)
  shirt(800)
  assert.deepEqual(loaded,channels.map(id=>['/art/estate/detail/plaid-'+id+'.webp',8192,4096]))
  assert.notEqual(plaid.map,base)
  assert.deepEqual(plaid.map.repeat,base.repeat)
  for(const now of [810,1250])cache.update('forged',8192,[material('forged')],now)
  assert.equal(plaid.map,base)
  assert.deepEqual(closed,loaded.map(r=>r[0]))
})
test('树冠短暂空隙保留原图，退回远景即使没有新焦点也释放原图',async t=>{
  const oak=material('oak-bark'),base=oak.map
  let closed=0
  const cache=detailCache(async()=>({close:()=>closed++}))
  t.after(()=>cache.release())
  cache.update('oak-bark',8192,[oak],0)
  cache.update('oak-bark',8192,[oak],400)
  await wait(360)
  cache.update('oak-bark',8192,[oak],800)
  assert.notEqual(oak.map,base)
  cache.update(null,0,[],850)
  cache.update(null,0,[],1180)
  assert.equal(closed,0)
  cache.update(null,0,[],2100)
  assert.equal(oak.map,base)
  assert.equal(closed,3)
})
test('镜头离开后异步返回的图不得写回旧材质',async()=>{
  let finish,closed=false
  const cache=detailCache(()=>new Promise(resolve=>{finish=resolve}))
  const a=material('oak'),base=a.map
  cache.update('oak',8192,[a],0)
  cache.update('oak',8192,[a],400)
  await wait(0)
  cache.release()
  finish({close(){closed=true}})
  await wait(0)
  assert.equal(closed,true)
  assert.equal(a.map,base)
})
