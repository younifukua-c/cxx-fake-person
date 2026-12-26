import {registerHooks} from 'node:module'
import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'

registerHooks({resolve:(id,ctx,next)=>next(id==='/three/three.module.js'?'three':id,ctx)})
const {bladeContacts}=await import('../src/render/leaf-contact.js')

test('树枝不截走叶片的雨，整片叶和雨线共用同一叶脉落点',()=>{
  const g=new T.BufferGeometry()
  const points=[0,0,0, 0,1,0, 1,1,0, 1,3,0, 1,5,0, 2,4,0, 2,6,0, 2,8,0]
  g.setAttribute('position',new T.Float32BufferAttribute(points,3))
  const bases=new T.BufferAttribute(new Float32Array(8*4),4)
  for(let i=2;i<8;i++)bases.setXYZW(i,1,1,0,4)
  g.setAttribute('leafBase',bases)
  bladeContacts(g,3,0,2)
  const {rainSites}=g.userData
  assert.equal(rainSites.count,2)
  assert.ok(Math.abs(rainSites.getY(0)-3.32)<.001)
  assert.ok(Math.abs(rainSites.getY(1)-6.32)<.001)
  for(let i=2;i<8;i++){
    const site=new T.Vector3().fromBufferAttribute(rainSites,i<5?0:1)
    assert.deepEqual(new T.Vector3().fromBufferAttribute(g.attributes.leafCenter,i),site)
  }
})
const {rainfall,rainResponse}=await import('../src/render/estate-rain.js')
const {surface,rainGrid}=await import('../src/render/rain-columns.js')
const {rainHeight}=await import('../src/render/rain-strikes.js')

function field(){
  const yard=new T.Group(),scene=new T.Scene()
  scene.add(yard)
  const uniforms={windTime:{value:0},wet:{value:1},leafLoss:{value:0}}
  const rain=rainfall(yard,uniforms,()=>({path:0}),{scene,surfaces:{}})
  const stream=yard.getObjectByName('Slanting rain')
  const {rainSeed:rays,targetHit:hits}=stream.geometry.attributes
  const texture=uniforms.recentRain.value
  function strike(i){
    const {cell,cols,rows}=rainGrid
    const mod=(u,n)=>(Math.floor(u/cell)%n+n)%n
    const k=4*(mod(rays.getX(i),cols)+cols*mod(rays.getY(i),rows))
    return texture.image.data.subarray(k,k+4)
  }
  return {rain,stream,uniforms,yard,hits,rays,texture,strike}
}

test('雨线共用实际风向，静风落点与伞尖垂直对齐，遮雨后不会对草地施力',()=>{
  const {rain,stream,uniforms,yard,hits,rays,strike}=field()
  const {windVector}=uniforms
  assert.equal(windVector.value.length(),0)
  assert.equal(stream.material.uniforms.windVector,windVector)
  for(const p of yard.children)assert.equal(p.material.uniforms.windVector,windVector)
  const source=stream.material.vertexShader
  assert.match(source,/if\(force<\.0001\)return 0\.;/)
  assert.match(source,/land=anchor-rainHeading\(\)\*\(sweep\*\.17\*gust\)/)
  assert.match(rainResponse,/rainKick\(vec3 site\)/)
  rain(0,0,false)
  const x=rays.getX(0),z=rays.getY(0)
  const tip=new T.Vector4(x,281,z,79),axis=new T.Vector3(0,1,0)
  for(const [dx,dz] of [[0,0],[.71,.31],[-.34,-.8]]){
    windVector.value.set(dx,dz)
    rain(0,0,false)
    rain.umbrella(tip,axis)
    assert.equal(hits.getX(0),281)
    assert.equal(hits.getY(0),surface.umbrella)
    uniforms.windTime.value+=1/rays.getW(0)
    rain.finish()
    assert.equal(strike(0)[3],-1)
  }
})

test('普通雨只记录实际显示的雨滴，冲击时刻、落点和遮挡与雨柱同相',()=>{
  const {rain,stream,uniforms,hits,rays,texture,strike}=field()
  uniforms.wet.value=.32
  rain(0,0,false)
  rain.finish()
  const n=stream.geometry.instanceCount
  assert.ok(n>0&&n<rays.count)
  const t=uniforms.windTime.value=.12
  rain(0,0,false)
  rain.finish()
  let recorded=0
  for(let i=0;i<rays.count;i++){
    const [x,y,z,at]=strike(i)
    if(at<0)continue
    assert.ok(i<n)
    assert.equal(rays.getX(i),x)
    assert.equal(rays.getY(i),z)
    assert.equal(hits.getX(i),y)
    const phase=rays.getW(i)*at+rays.getZ(i)+y/rainHeight
    assert.ok(Math.abs(phase-Math.round(phase))<1e-6)
    assert.ok(t>=at)
    recorded++
  }
  assert.ok(recorded>100)
  const revision=texture.version
  rain.finish()
  assert.equal(texture.version,revision)
  for(const amount of [.009,0]){
    uniforms.wet.value=amount
    uniforms.windTime.value+=.1
    rain(0,0,false)
    rain.finish()
    assert.equal(stream.geometry.instanceCount,0)
    assert.equal(texture.version,revision)
  }
})

test('阔叶树冠渐疏只释放原有雨柱，落尽后下层常绿针叶和裸土重新受雨',()=>{
  const {yard,rain,uniforms,hits}=field()
  const geometry=new T.PlaneGeometry(640,640,60,60).rotateX(-Math.PI/2)
  function crown(y,kind){
    const material=new T.MeshStandardMaterial()
    material.userData.windKind='outerFir'
    material.userData.deciduous=kind
    const tree=new T.InstancedMesh(geometry,material,1)
    tree.setMatrixAt(0,new T.Matrix4().makeTranslation(180,y,0))
    yard.add(tree)
    return tree
  }
  const top=crown(460,'crown'),pine=crown(160)
  const count=height=>{
    let n=0
    for(let i=0;i<hits.count;i++)if(hits.getX(i)===height&&hits.getY(i)===surface.leaf)n++
    return n
  }
  rain(0,0,false)
  const full=count(460)
  assert.ok(full>80)
  assert.equal(count(160),0)
  const reads=hits.version
  uniforms.leafLoss.value=.001
  rain(0,0,false)
  assert.equal(hits.version,reads)
  uniforms.leafLoss.value=.47
  rain(0,0,false)
  const remaining=count(460)
  assert.ok(remaining>0&&remaining<full)
  assert.equal(count(160)+remaining,full)
  uniforms.leafLoss.value=1
  rain(0,0,false)
  assert.equal(count(460),0)
  assert.equal(count(160),full)
  pine.count=0
  rain(0,0,false)
  assert.equal(count(460)+count(160),0)
  assert.equal(top.count,1)
  uniforms.leafLoss.value=0
  rain(0,0,false)
  assert.equal(count(460),full)
})
