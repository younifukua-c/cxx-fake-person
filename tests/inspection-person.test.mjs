import {test} from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import * as T from 'three'

registerHooks({resolve:(id,ctx,next)=>next(id==='/three/three.module.js'?'three':id,ctx)})
const {portraitExpression,liveExpression,focusExpression}=await import('../src/render/inspection-person-expression.js')
const {dailyHair}=await import('../src/render/miniature-strands.js')
const {fitObservationScalp}=await import('../src/render/inspection-scalp.js')
const {inspectionComplexion}=await import('../src/render/inspection-complexion.js')
const {eyes}=await import('../src/render/inspection-mesh.js')
const {rainShell}=await import('../src/render/inspection-coat.js')
const {inspectionCloth}=await import('../src/render/inspection-cloth.js')
const {threadMap}=await import('../src/render/garment-surface.js')
const cast=['dad','mom','gu']

test('inspection follows the same actor clock, tired lids and gaze, with a separate near focus',()=>{
  assert.equal(liveExpression({},'gu'),null)
  for(const model of cast){
    const p={profile:{appearance:{model}},gait:{turn:-.51,style:{offset:.4}},walking:false,drowsiness:.64}
    let darkest=0
    for(let i=0;i<300;i++){
      p.elapsed=i/60
      p.walking=i>150
      const live=liveExpression(p,'gu')
      const daily=portraitExpression(p.elapsed+.4,p,model)
      assert.deepEqual(live,daily)
      assert.deepEqual(focusExpression(live,.12,0),{blink:daily.blink,down:daily.down,side:daily.side})
      assert.ok(live.blink>=.64*.17&&live.blink<=1)
      darkest=Math.max(darkest,live.blink)
      const phone=focusExpression(live,.67,-.33)
      assert.ok(Math.abs(phone.down-.67)<1e-6&&Math.abs(phone.side+.33)<1e-6)
      assert.ok(phone.blink<=1)
    }
    assert.ok(darkest>.98)
  }
})

test('inspection grows each clump from the actual daily ribbon and keeps contact callbacks',()=>{
  for(const id of cast){
    const daily=new T.Group(),head=new T.Group()
    dailyHair(daily,id)
    const strip=daily.children.find(node=>node.geometry.attributes.color).geometry
    const face=new T.Mesh(new T.SphereGeometry(100,24,16))
    const mat=new T.ShaderMaterial({uniforms:{curve:{value:new T.Vector4()}}})
    const hair=new T.LineSegments(new T.BufferGeometry(),mat)
    const drape=hair.onBeforeRender=()=>{}
    head.add(face,hair)
    const wet={value:0}
    fitObservationScalp(face,id,wet)
    const guide=hair.geometry
    assert.equal(hair.onBeforeRender,drape)
    assert.equal(mat.uniforms.hairWater,wet)
    assert.match(mat.vertexShader,/aroundEar\(garmentDrape/)
    assert.ok(guide.isInstancedBufferGeometry&&guide.instanceCount>1)
    const {position,lockPhase,hairTint}=guide.attributes
    const source=strip.attributes.position
    let j=0
    const offset=new T.Vector3(),centre=new T.Vector3(),color=new T.Vector3()
    for(let i=0;i<source.count;i+=2){
      centre.fromBufferAttribute(source,i).lerp(offset.fromBufferAttribute(source,i+1),.5)
      while(j<position.count&&centre.distanceToSquared(offset.fromBufferAttribute(position,j))>1.e-8)j++
      assert.ok(j<position.count)
      assert.ok(color.fromBufferAttribute(strip.attributes.color,i).distanceToSquared(offset.fromBufferAttribute(hairTint,j))<1.e-8)
      j++
    }
    assert.equal(j,position.count)
    for(let k=0;k<guide.index.count;k+=2){
      const a=guide.index.getX(k),b=guide.index.getX(k+1)
      assert.equal(b,a+1)
      assert.ok(lockPhase.getX(a)<lockPhase.getX(b))
    }
    fitObservationScalp(face,id,wet)
    assert.equal(hair.geometry,guide)
  }
})

test('a missing optional studio groom keeps the daily cut and the live ear and collar solver',()=>{
  const spine=new T.Group(),neck=new T.Group(),head=new T.Group()
  spine.add(neck)
  neck.add(head)
  neck.userData.poseTime=0
  const face=new T.Mesh(new T.SphereGeometry(100,36,24))
  face.name='resident'
  const hair=new T.LineSegments(new T.BufferGeometry(),new T.LineBasicMaterial())
  hair.geometry.setAttribute('color',new T.Float32BufferAttribute([1,1,1],3))
  head.add(face,hair)
  eyes(head,{eyes:[32,81,78,33,81,78,32,82,78],index:{eyes:[0,1,2]},centers:[[32,81]]},'dad')
  const update=inspectionComplexion({root:spine,neck,origin:face.name},'dad')
  const eye=head.children.find(node=>node.geometry.attributes.optical)
  assert.equal(eye.material.uniforms.iris.value.getHex(),0x493525)
  assert.ok(hair.geometry.isInstancedBufferGeometry)
  hair.onBeforeRender()
  assert.ok(hair.material.uniforms.earDepth.value.isDataTexture)
  assert.ok(hair.material.uniforms.strandToChest.value.isMatrix4)
  update(0,-1,{clothing:{surface:.71}})
  assert.equal(hair.material.uniforms.hairWater.value,.71)
  update(0,1)
  assert.equal(hair.material.uniforms.hairWater.value,0)
})

test('cloth grain stays on the cut during motion and shares the daily twill texture',async t=>{
  globalThis.Image=class{}
  let loads=0
  t.mock.method(T.TextureLoader.prototype,'loadAsync',async()=>{loads++;return new T.Texture()})
  const daily=await threadMap()
  for(const id of cast){
    const root=new T.Group(),geo=new T.BoxGeometry(20,30,20)
    const coat=new T.Mesh(geo,new T.MeshPhongMaterial())
    geo.setAttribute('tailoring',geo.attributes.position.clone())
    geo.setAttribute('patternPoint',geo.attributes.position.clone())
    root.add(coat)
    rainShell(root,coat,id==='gu')
    const wet=inspectionCloth({root,coat,study:id,limbs:[]},id)
    await threadMap()
    const resting=geo.attributes.weavePoint.getY(0)
    geo.attributes.position.setY(0,resting+67)
    assert.equal(geo.attributes.weavePoint.getY(0),resting)
    const shader={...T.ShaderLib.phong,uniforms:{}}
    coat.material.onBeforeCompile(shader)
    assert.equal(shader.uniforms.inspectionTwill.value,daily)
    assert.match(shader.fragmentShader,/texture2D\(inspectionTwill,clothCoords\)/)
    assert.match(shader.fragmentShader,/float fiber=mix\(\.5,fract/)
    assert.match(shader.vertexShader,/clothPanel=vec3\(weavePoint.xz/)
    if(id!=='gu')assert.ok(shader.uniforms.householdCloth)
    wet({id,clothing:{surface:.63,lining:.41}})
    assert.equal(shader.uniforms.rainCloth.value.x,.63)
  }
  assert.equal(loads,1)
})
