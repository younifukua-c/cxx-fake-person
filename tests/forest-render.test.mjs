import assert from 'node:assert/strict'
import test from 'node:test'
import {registerHooks} from 'node:module'
import {readFileSync} from 'node:fs'
import * as T from 'three'
import {countryHeight,depth,forestTrees,survey} from '../src/core/country-space.js'
import {fellTree,woodType} from '../src/core/timber.js'
import {minEstateScale} from '../src/render/manor-camera.js'
import {vertical} from '../src/render/actor-contacts.js'
import {groundDepth} from '../src/core/terrain.js'
import {estateTrees} from '../src/core/woodland.js'
import {treeApproach} from '../src/core/tree-work.js'
import {yard as grounds} from '../src/core/grounds.js'

registerHooks({resolve:(id,ctx,next)=>next(id==='/three/three.module.js'?'three':id,ctx)})
const {countryView}=await import('../src/render/estate-country.js')
const {forestSpecimens}=await import('../src/render/forest-specimens.js')
const {pineMaterial,shareNeedleChannels}=await import('../src/render/pine-sprays.js')
const {splitPose,handleLength,axeEdge}=await import('../src/render/woodlot-motion.js')

test('三次挥斧均到达北坡细松树干，计入脚底与树根的高度差',()=>{
  const tree=estateTrees.find(t=>t.kind==='pine'&&t.altitude>200&&t.radius<12&&!t.stump)
  assert.ok(tree)
  const p={zone:'yard',x:12200,y:680,height:225,active:{tree}}
  ;[p.x,p.y]=treeApproach(p,{tree},grounds)
  for(let i=0;i<3;i++){
    const {right,angle,yaw}=splitPose(p,(i+.73)/3)
    const reach=handleLength*Math.cos(angle)+axeEdge*Math.sin(angle)
    const x=p.x+right[0]+reach*Math.cos(yaw)
    const z=groundDepth(p)+right[2]+reach*Math.sin(yaw)
    assert.ok(Math.abs(Math.hypot(x-tree.x,z-groundDepth(tree))-tree.radius)<.001)
  }
})

function forest(t){
  t.mock.method(T.FileLoader.prototype,'load',(path,load)=>load(JSON.parse(readFileSync('public'+path))))
  t.mock.method(T.TextureLoader.prototype,'load',()=>new T.Texture())
  const keys=['shrub','fir','bark','wood','grass','rocks']
  const a={surfaces:Object.fromEntries(keys.map(key=>[key,new T.MeshStandardMaterial()]))}
  a.surfaces.fir=pineMaterial()
  const yard=new T.Group(),step=countryView(a,yard)
  return {a,yard,step}
}

function find(yard,kind,at){
  const mesh=yard.getObjectByName('Woodland '+kind),m=new T.Matrix4()
  for(let i=0;i<mesh.count;i++){
    mesh.getMatrixAt(i,m)
    const p=new T.Vector3().setFromMatrixPosition(m).add(mesh.parent.position)
    if(Math.abs(p.x-at.x)<.001&&Math.abs(p.z*depth-p.y*vertical-at.y)<.001){
      assert.ok(Math.abs(p.y-countryHeight(at.x,at.y/depth))<.001)
      return new T.Vector3().setFromMatrixScale(m).y
    }
  }
}

test('conifer sprays share cutout PBR textures and keep UVs off the solid pine cones',t=>{
  const {a}=forest(t)
  const models=forestSpecimens(a)
  for(const kind of ['pine','cedar']){
    const [g,m]=models[kind].parts[1]
    assert.ok(m.isMeshStandardMaterial&&m.alphaTest>0&&!m.map.isCanvasTexture)
    assert.equal(m.map,a.surfaces.fir.map)
    assert.equal(m.normalMap,a.surfaces.fir.normalMap)
    assert.equal(m.roughnessMap,m.aoMap)
    assert.equal(m.metalnessMap,null)
    const shader={fragmentShader:T.ShaderLib.standard.fragmentShader}
    shareNeedleChannels(m,shader)
    assert.match(shader.fragmentShader,/texelRoughness\.r/)
    assert.doesNotMatch(shader.fragmentShader,/texture2D\( aoMap,/)
    const {uv}=g.attributes
    assert.equal(uv.count%9,0)
    for(let i=0;i<uv.count;i++){
      const u=uv.getX(i),v=uv.getY(i)
      assert.ok((u<.23&&v>.55)||(u>.64&&v>.48&&v<.67))
    }
    assert.ok(g.index.count/3<9500)
  }
})

test('one merged stem and foliage batch per species, cut wood stays still',t=>{
  const {a}=forest(t),models=forestSpecimens(a)
  assert.equal(forestSpecimens(a),models)
  const oak=models.oak.parts[0][1]
  assert.notEqual(oak.map,models.maple.parts[0][1].map)
  // The bark wraps at the UV seam. Both sides must catch the same light.
  const {position,normal,uv}=models.oak.parts[0][0].attributes
  const point=(attr,i)=>new T.Vector3().fromBufferAttribute(attr,i)
  let seams=0
  for(let i=1,start=0;i<uv.count;i++){
    if(uv.getX(i)!==0)continue
    assert.ok(point(position,start).distanceTo(point(position,i-1))<.001)
    assert.ok(point(normal,start).distanceTo(point(normal,i-1))<.001)
    start=i
    seams++
  }
  assert.ok(seams>0)
  for(const map of [oak.map,oak.normalMap,oak.roughnessMap]){
    assert.match(map.name,/oak-bark-/)
    assert.deepEqual(map.repeat.toArray(),[1,.5])
  }
  for(const [kind,{parts,height}] of Object.entries(models)){
    assert.equal(parts.length,2)
    let top=0
    for(const [geo,mat] of parts){
      geo.computeBoundingBox()
      top=Math.max(top,geo.boundingBox.max.y)
      assert.equal(geo.attributes.color.count,geo.attributes.position.count)
      assert.ok(geo.attributes.normal.array.every(Number.isFinite))
      assert.ok(mat.vertexColors)
      if(kind==='stump')assert.equal(mat.userData.windKind,undefined)
      else assert.ok(mat.userData.windKind.startsWith('outer'))
    }
    if(kind!=='stump')assert.ok(Math.abs(top-height)<.01)
  }
})

test('woodland leaves share real cutouts, each with a curved midrib and a single storm pivot',t=>{
  const {a}=forest(t),models=forestSpecimens(a)
  for(const [kind,arms] of [['oak',13],['birch',10],['maple',13]]){
    const [g,m]=models[kind].parts[1]
    const count=arms*5*14
    assert.equal(g.index.count/3,count*8)
    assert.equal(m.side,T.DoubleSide)
    assert.ok(m.alphaTest>.16&&m.alphaTest<1)
    assert.equal(m.map.colorSpace,T.SRGBColorSpace)
    assert.notEqual(m.map,a.surfaces.shrub.map)
    assert.ok(m.normalMap&&m.isMeshStandardMaterial)
    assert.equal(m.normalMap,models.oak.parts[1][1].normalMap)
    const {uv,position,leafBase,leafCenter}=g.attributes
    const cells=new Set(),read=(a,i)=>new T.Vector3().fromBufferAttribute(a,i)
    assert.equal(g.userData.rainSites.count,count)
    for(let k=0;k<uv.count;k+=9){
      const cell=Math.floor(uv.getX(k)*3)
      cells.add(cell)
      const base=read(position,k+1),tip=read(position,k+7)
      const spine=read(position,k+4)
      assert.ok(spine.distanceTo(base.clone().lerp(tip,.5))>1)
      for(let i=k;i<k+9;i++){
        assert.equal(Math.floor(uv.getX(i)*3),cell)
        assert.ok(uv.getY(i)>0&&uv.getY(i)<1)
        assert.ok(read(leafBase,i).equals(base))
        assert.ok(read(leafCenter,i).equals(read(g.userData.rainSites,k/9)))
        assert.ok(Math.abs(leafBase.getW(i)-base.distanceTo(tip))<.001)
      }
    }
    assert.deepEqual([...cells].sort(),[0,1,2])
  }
})

test('a cut, a reload, regrowth and travel re-use the visible forest and terrain pool',t=>{
  const {a,yard,step}=forest(t)
  const trees=forestTrees(900,survey.south,2600,survey.south+590)
  const tree=trees.find(o=>!o.stump),stump=trees.find(o=>o.stump)
  const state={life:{timber:{axe:true,cuts:{}}},day:1,stock:{wood:0},people:{zhou:{energy:100}}}
  const render=()=>step(tree.x,tree.y,minEstateScale,state.life,state.day)
  render()
  assert.ok(find(yard,'stump',stump)>0)
  const mature=find(yard,tree.kind,tree)
  assert.ok(Math.abs(mature*forestSpecimens(a)[tree.kind].height-tree.height)<.01)
  const base=yard.getObjectByName('Wild ground').geometry.attributes.position
  const version=base.version
  const trunk=yard.getObjectByName('Woodland '+tree.kind).instanceMatrix
  const ready=trunk.version
  render()
  assert.equal(trunk.version,ready)
  const original=structuredClone(state.life)
  assert.ok(fellTree(state,{zone:'yard',id:'zhou',x:tree.x+tree.radius+45,y:tree.y},tree))
  render()
  assert.equal(find(yard,tree.kind,tree),undefined)
  assert.ok(find(yard,'stump',tree)>0)
  const cycle=woodType(tree)[1]
  state.day+=Math.floor(cycle/2)
  render()
  const young=find(yard,tree.kind,tree)
  assert.ok(young>0&&young<mature)
  state.day=cycle+1
  render()
  assert.equal(find(yard,tree.kind,tree),mature)
  assert.equal(base.version,version)
  const positions=[-280000,-9500,36000,166000,290000]
  for(const x of positions){
    step(x,tree.y,minEstateScale,state.life,state.day)
    yard.traverseVisible(mesh=>{
      if(mesh.isInstancedMesh)assert.ok(mesh.count<=mesh.instanceMatrix.count)
    })
  }
  const active=yard.getObjectByName('Outer woods').children.length
  for(const x of positions)step(x,tree.y,minEstateScale,state.life,state.day)
  assert.equal(yard.getObjectByName('Outer woods').children.length,active)
  state.day=1
  render()
  assert.ok(find(yard,'stump',tree)>0)
  step(tree.x,tree.y,minEstateScale,original,1)
  assert.equal(find(yard,tree.kind,tree),mature)
})

test('远行后折返再走同段路，地块和实例缓冲不再增长',t=>{
  const {yard,step}=forest(t)
  const root=yard.getObjectByName('Outer woods')
  const snapshot=()=>{
    const buffers=new Set()
    let bytes=0,tiles=0
    function measure(attr){
      if(!attr||buffers.has(attr.array.buffer))return
      buffers.add(attr.array.buffer)
      bytes+=attr.array.buffer.byteLength
    }
    root.traverse(o=>{
      if(!o.isMesh)return
      if(o.name==='Wild ground')tiles++
      for(const attr of Object.values(o.geometry.attributes))measure(attr)
      measure(o.geometry.index)
      measure(o.instanceMatrix)
      measure(o.instanceColor)
    })
    return {tiles,bytes,buffers:buffers.size}
  }
  const trip=()=>{
    for(let i=0;i<=240;i++){
      const j=Math.min(i,240-i)
      step(32000+2050*j,9000+11000*Math.sin(j*.08),j%9===0?minEstateScale:2.15,{},1)
    }
    return snapshot()
  }
  const first=trip()
  assert.ok(first.tiles>0&&first.tiles<100)
  assert.deepEqual(trip(),first)
  t.diagnostic(JSON.stringify(first))
})
