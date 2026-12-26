import test from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import * as T from 'three'
import {uploadMaps} from '../src/render/estate-upload.js'
import {preloadLivestock,loadLivestock} from '../src/render/estate-stock.js'

registerHooks({resolve:(id,context,next)=>next(id==='/three/three.module.js'?'three':id,context)})
const {compileSilhouettes,shadowPrograms}=await import('../src/render/estate-programs.js')

test('预取与进场共用扫描图，不同重复比例保留独立 UV 和正确朝向',async t=>{
  const {surface,prepareScans}=await import('../src/render/estate-surfaces.js')
  const sources=new Map()
  const bitmap=globalThis.createImageBitmap
  globalThis.createImageBitmap=()=>{}
  t.after(()=>{
    if(bitmap)globalThis.createImageBitmap=bitmap
    else delete globalThis.createImageBitmap
  })
  t.mock.method(T.ImageBitmapLoader.prototype,'load',function(file,ready){
    assert.equal(this.options.imageOrientation,'flipY')
    assert.ok(!sources.has(file),file)
    sources.set(file,ready)
  })
  prepareScans()
  const count=sources.size
  assert.ok(sources.has('/art/estate/saddle-diff.webp'))
  prepareScans()
  const {leafSurface}=await import('../src/render/leaf-surface.js')
  for(const id of ['woodland','orchard']){
    const leaf=leafSurface({},id)
    const url='/art/estate/'+id+'-leaf-'
    assert.ok(sources.has(url+'diff.webp')&&sources.has(url+'nor_gl.webp'))
    assert.ok(!sources.has(url+'rough.webp'))
    assert.equal(leaf.map.wrapS,T.ClampToEdgeWrapping)
    assert.equal(leaf.map.colorSpace,T.SRGBColorSpace)
    assert.equal(leaf.normalMap.colorSpace,T.NoColorSpace)
    assert.ok(leaf.alphaTest>0)
    sources.get(url+'diff.webp')({width:4096,height:4096})
    assert.equal(leaf.map.image.width,4096)
  }
  const close=surface('saddle'),wide=surface('saddle',{repeat:3})
  assert.equal(sources.size,count)
  sources.get('/art/estate/saddle-diff.webp')({width:2048,height:2048})
  assert.equal(close.map.image.width,2048)
  assert.equal(wide.map.source,close.map.source)
  assert.ok(wide.map.version>0)
  assert.equal(close.map.repeat.x,1)
  assert.equal(wide.map.repeat.x,3)
  assert.equal(close.map.colorSpace,T.SRGBColorSpace)
  assert.equal(close.normalMap.colorSpace,T.NoColorSpace)
})

test('畜栏预取去重，解析并挂载后才结束载入，请求或解码失败走原加载器',async t=>{
  const responses=new Map()
  t.mock.method(globalThis,'fetch',url=>new Promise(resolve=>responses.set(url,resolve)))
  preloadLivestock()
  preloadLivestock()
  assert.equal(fetch.mock.callCount(),3)
  const attached=[],events=[],fallback=[]
  const manager=new T.LoadingManager(()=>events.push(attached.length))
  const loader={
    manager,
    async parseAsync(data){
      if(!data.byteLength)throw Error('incomplete')
      return {scene:'cow'}
    },
    load(url,attach){
      manager.itemStart(url)
      fallback.push(()=>{attach({scene:url});manager.itemEnd(url)})
    }
  }
  const attach=({scene})=>attached.push(scene)
  const at=id=>'/art/estate/'+id+'.glb'
  const cow=loadLivestock(loader,'dairy',attach)
  const hen=loadLivestock(loader,'farm-hen',attach)
  const duck=loadLivestock(loader,'mallard-duck',attach)
  responses.get(at('dairy'))(new Response('model'))
  responses.get(at('farm-hen'))(new Response(null,{status:503}))
  responses.get(at('mallard-duck'))(new Response(null))
  await Promise.all([cow,hen,duck])
  assert.deepEqual(attached,['cow'])
  assert.equal(fallback.length,2)
  assert.deepEqual(events,[])
  for(const retry of fallback)retry()
  assert.deepEqual(events,[3])
  loadLivestock(loader,'dairy',attach)
  fallback.at(-1)()
  assert.equal(attached.at(-1),at('dairy'))
  assert.deepEqual(events,[3,4])
})

test('先上传现有贴图，异步模型抵达后只补齐缺少的图层',async()=>{
  const scene=new T.Scene(),albedo=new T.Texture({width:128}),normal=new T.Texture()
  const coat=new T.MeshStandardMaterial({map:albedo,normalMap:normal})
  scene.add(new T.Mesh(undefined,[coat,coat]),new T.Mesh(undefined,coat.clone()))
  const uploaded=new Set(),calls=[]
  const renderer={initTexture:map=>calls.push(map)}
  await uploadMaps(renderer,[scene],uploaded)
  assert.deepEqual(calls,[albedo])
  normal.image={width:512}
  const wool=new T.Texture({width:1024})
  const late=new T.Mesh(undefined,new T.MeshPhongMaterial({map:wool}))
  await uploadMaps(renderer,[scene,late],uploaded)
  assert.deepEqual(calls,[albedo,normal,wool])
})

test('阴影批量预编译保留树木自定义着色、角色蒙皮，重复材质只准备一次',async()=>{
  const scene=new T.Scene(),eye=new T.OrthographicCamera(),saved={}
  scene.fog=new T.Fog(0x8b9398,300,380)
  const mat=new T.MeshStandardMaterial({map:new T.Texture(),alphaTest:.3})
  const mesh=new T.Mesh(undefined,mat),tree=new T.InstancedMesh(mesh.geometry,mat,2)
  const wind=new T.MeshDepthMaterial()
  wind.customProgramCacheKey=()=>'forest-wind'
  wind.onBeforeCompile=()=>{}
  tree.customDepthMaterial=wind
  mesh.castShadow=tree.castShadow=true
  scene.add(mesh,mesh.clone(),tree)
  const held=[],freed=[]
  let target=saved
  const renderer={
    getRenderTarget:()=>target,setRenderTarget:t=>{target=t},
    compileAsync:async(group,camera,lights)=>{
      assert.notEqual(target,saved)
      assert.equal(camera,eye)
      assert.equal(lights.fog,null)
      for(const item of group.children){
        held.push(item)
        item.material.addEventListener('dispose',()=>freed.push(item))
      }
    }
  }
  const warm=shadowPrograms(renderer,scene,eye)
  const linking=warm.compile([scene])
  assert.equal(target,saved)
  await linking
  assert.equal(held.length,2)
  assert.equal(held[0].material.map,mat.map)
  assert.equal(held[0].material.side,T.BackSide)
  assert.equal(held[1].material.customProgramCacheKey(),'forest-wind')
  assert.equal(held[1].material.onBeforeCompile,wind.onBeforeCompile)
  const actor=new T.SkinnedMesh(mesh.geometry,mat)
  actor.castShadow=true
  actor.add(new T.Mesh(undefined,new T.MeshBasicMaterial({transparent:true})))
  await warm.compile([scene,actor])
  assert.equal(held.length,3)
  assert.ok(held[2].isSkinnedMesh)
  const mask=new T.MeshLambertMaterial()
  await compileSilhouettes({compileAsync:async(group,camera,world)=>{
    assert.equal(world,scene)
    assert.equal(group.children.length,1)
    assert.equal(group.children[0].material,mask)
    assert.equal(group.children[0].geometry,actor.geometry)
  }},[actor],eye,scene,mask)
  warm.dispose()
  assert.equal(freed.length,3)
  assert.equal(mesh.parent,scene)
  assert.equal(tree.customDepthMaterial,wind)
  assert.equal(actor.material,mat)
  assert.ok(scene.fog)
})

test('深度编译被打断也立即交还原渲染目标',()=>{
  const scene=new T.Scene(),mesh=new T.Mesh()
  mesh.castShadow=true
  scene.add(mesh)
  let target=null
  const warm=shadowPrograms({
    getRenderTarget:()=>target,setRenderTarget:value=>{target=value},
    compileAsync(){throw Error('interrupted')}
  },scene,new T.Camera())
  assert.throws(()=>warm.compile([scene]),/interrupted/)
  assert.equal(target,null)
  warm.dispose()
})
