import {test} from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import * as T from 'three'

registerHooks({resolve(id,ctx,next){
  if(id==='/src/render/sculpt.js')return next(new URL('..'+id,import.meta.url).href,ctx)
  return next(id==='/three/three.module.js'?'three':id,ctx)
}})
const {shirtCollar}=await import('../portrait-studio/shirt-collar.js')
const {faceHorizons,faceLight,templeSurface}=await import('../src/render/face-light.js')
const {fitObservationScalp}=await import('../src/render/inspection-scalp.js')
const {inspectionCloth}=await import('../src/render/inspection-cloth.js')
const {form}=await import('../src/render/sculpt.js')
const {shirtRows}=await import('../src/render/inspection-shirt.js')
const {actorRig}=await import('../src/render/actor-rig.js')
const {wardrobe}=await import('../src/render/miniature-fabric.js')
const {dress,miniatureLeg,sleeves}=await import('../src/render/miniature-costume.js')
const {wearRain}=await import('../src/render/wet-clothing.js')
const {miniatureGrip}=await import('../src/render/miniature-grip.js')
const {huntingProp}=await import('../src/render/hunting-prop.js')

test('a fitted ridge shields opposite cheeks from opposite keys, without moving the face',()=>{
  const mesh=new T.PlaneGeometry(80,100,32,40).translate(0,56,75)
  const p=mesh.attributes.position
  for(let i=0;i<p.count;i++)p.setZ(i,75+21*Math.exp(-(p.getX(i)**2)/36))
  const before=p.array.slice()
  faceHorizons(mesh)
  const axes=mesh.attributes.cardinalSlope
  const left=20*33+12,right=left+8
  assert.ok(axes.normalized&&axes.array instanceof Uint8Array)
  assert.ok(axes.getX(left)>.6&&axes.getZ(left)===0)
  assert.ok(axes.getZ(right)>.6&&axes.getX(right)===0)
  faceHorizons(mesh)
  assert.equal(mesh.attributes.cardinalSlope,axes)
  assert.deepEqual(p.array,before)
  const shader={...T.ShaderLib.standard}
  faceLight(shader)
  assert.match(shader.vertexShader,/faceAxes=cardinalSlope/)
  assert.match(shader.fragmentShader,/directLight.color\*wrapped\*visibility/)
  assert.match(shader.fragmentShader,/indirectDiffuse\*=mix/)
})

test('the overhang actually present above the neck blocks skylight, a straight throat does not',()=>{
  const neck=new T.PlaneGeometry(60,140,12,28).translate(0,-25,32)
  const jaw=neck.clone(),p=jaw.attributes.position
  for(let i=0;i<p.count;i++)if(p.getY(i)>-32)p.setZ(i,80)
  for(const mesh of [neck,jaw])faceHorizons(mesh)
  const k=23*13+6
  assert.equal(neck.attributes.cardinalSlope.getY(k),0)
  assert.ok(jaw.attributes.cardinalSlope.getY(k)>.16)
})

test('a side sweep samples the fitted temple on its own side, including between grid cells',()=>{
  const head=new T.BoxGeometry(150,130,150).translate(6,136,-12)
  const surface=templeSurface(head)
  assert.equal(surface(64,142.8,-36.35),81)
  assert.equal(surface(-64,142.8,-36.35),69)
  assert.equal(surface(-64,231.7,-36.35),0)
})

test('close hair fits the temples independently while keeping the original part and guide centres',()=>{
  const scalp=new T.BoxGeometry(166,130,150).translate(6,136,-12)
  function fittedHair(geometry){
    const face=new T.Mesh(geometry)
    const hair=new T.LineSegments(new T.BufferGeometry(),new T.ShaderMaterial({uniforms:{curve:{value:new T.Vector4()}}}))
    new T.Group().add(face,hair)
    fitObservationScalp(face,'mom',{value:0})
    return hair.geometry.attributes
  }
  const {position,templeX}=fittedHair(scalp)
  const unfitted=fittedHair(scalp.toNonIndexed())
  assert.deepEqual(position.array,unfitted.position.array)
  const sides=new Set()
  for(let i=0;i<position.count;i++){
    const x=position.getX(i),dx=templeX.getX(i)-x
    assert.equal(unfitted.templeX.getX(i),x)
    assert.ok(Number.isFinite(dx)&&dx*x>=0)
    if(Math.abs(x)<38)assert.equal(dx,0)
    if(Math.abs(dx)>1)sides.add(Math.sign(x))
  }
  assert.deepEqual(sides,new Set([-1,1]))
})

function fitted(t,study){
  t.mock.method(T.TextureLoader.prototype,'load',()=>new T.Texture())
  const root=new T.Group()
  function part(rows,parent=root){
    const garment=form(parent,new T.MeshPhongMaterial(),rows,.01,32)
    const geo=garment.geometry,p=geo.attributes.position
    geo.setAttribute('uv',new T.BufferAttribute(new Float32Array(2*p.count),2))
    for(const name of ['tailoring','patternPoint'])geo.setAttribute(name,p.clone())
    return garment
  }
  const hanger=new T.Group()
  root.add(hanger)
  const coat=part(shirtRows,hanger)
  shirtCollar(root)(study==='dad'?'hearth':'plum')
  const limbs=[-1,1].map(sign=>{
    const thigh=new T.Group()
    root.add(thigh)
    part([[-207,44],[27,47]],thigh)
    const top=part([[-212,39],[18,50]]),lower=part([[-181,31],[-140,34],[0,43]])
    return {sign,thigh,sleeve:{top,lower}}
  })
  const damp=inspectionCloth({study,root,limbs,coat},study)
  return {root,limbs,coat,damp}
}

for(const [id,garment,detail] of [['dad','cardigan','shirt-front'],['mom','apron','apron-seam']]){
  test(id+' wears the same dye, checks and wet finish across the collar and placket',async t=>{
    const {root,coat,limbs,damp}=fitted(t,id)
    const leaf=coat.getObjectByName(garment+(id==='dad'?'-shirt-front':'-placket'))
    const collar=root.getObjectByName('shirt-collar')
    assert.ok(collar.visible&&collar.children.length===4)
    damp({clothing:{surface:.63,lining:.15}})
    for(const piece of collar.children){
      assert.equal(piece.material,leaf.material)
      const {position,uv,color}=piece.geometry.attributes
      assert.equal(uv.count,position.count)
      assert.equal(color.count,position.count)
      for(const a of uv.array)assert.ok(Number.isFinite(a))
      for(let i=1;i<uv.count;i++)assert.ok(Math.abs(uv.getX(i)-uv.getX(i-1))<.08)
    }
    t.mock.method(T.TextureLoader.prototype,'loadAsync',async()=>new T.Texture())
    const daily=(await wardrobe([id],true,true))[id]
    const body=daily.cut(new T.Group(),'body',shirtRows)
    assert.ok(body.material.color.equals(coat.material.color))
    assert.ok(body.getObjectByName(leaf.name).material.color.equals(leaf.material.color))
    for(const {sleeve} of limbs)assert.ok(sleeve.lower.material.color.equals(body.material.color))
  })
  test(id+' has sewn layers that follow the moving panel, sleeves, rain and split front',t=>{
    const {root,coat,limbs,damp}=fitted(t,id)
    assert.equal(coat.material.name,garment)
    assert.ok(root.getObjectByName(garment+'-'+detail))
    assert.ok(limbs.every(l=>l.sleeve.lower.getObjectByName('wrist-cuff')))
    const horn=root.getObjectByName(garment+'-horn')
    const {position,frontSide}=horn.geometry.attributes
    assert.ok(frontSide.array.every(x=>x===1))
    const z=position.getZ(0)
    coat.geometry.translate(0,0,8)
    coat.userData.fitTrim()
    assert.ok(Math.abs(position.getZ(0)-z-8)<.001)
    damp({clothing:{surface:.7,lining:.19}})
    for(const mat of coat.userData.panels){
      const shader={...T.ShaderLib.standard,uniforms:{}}
      mat.onBeforeCompile(shader)
      assert.equal(shader.uniforms.rainCloth.value.x,.7)
      assert.ok(mat.normalMap&&mat.roughnessMap)
    }
    root.traverse(o=>{
      if(o.geometry)assert.ok(o.geometry.attributes.position.array.every(Number.isFinite))
    })
  })
}

test('the contact rigs keep the same sewn clothes on a bent lap, damp sleeves and gripping hands',async t=>{
  t.mock.method(T.TextureLoader.prototype,'load',()=>new T.Texture())
  t.mock.method(T.TextureLoader.prototype,'loadAsync',async()=>new T.Texture())
  const styles={dad:'cardigan',mom:'apron',gu:'shell'}
  const costumes=await wardrobe(Object.keys(styles),true,true)
  for(const [id,style] of Object.entries(styles)){
    const rig=actorRig(new T.Group(),id)
    const {root,spine,pelvis,limbs}=rig
    const drape=dress(spine,pelvis,id,costumes[id])
    const hands=limbs.map(limb=>{
      miniatureLeg(limb,costumes[id])
      const parts=sleeves(limb,id,costumes[id])
      assert.equal(parts.palm.material.side,T.DoubleSide)
      assert.ok(parts.palm.geometry.attributes.color)
      assert.equal(parts.digits[0].plate.geometry.hasAttribute('color'),false)
      return parts
    })
    wearRain(root,{id,clothing:{surface:.64,lining:.1}})
    const body=spine.getObjectByName('body')
    assert.equal(body.material.name,style)
    const trim=body.getObjectByName(style+(id==='gu'?'-brass':id==='dad'?'-cuff':'-apron-seam'))
    for(const limb of limbs)limb.thigh.rotation.x=0
    drape(limbs,0)
    const p=trim.geometry.attributes.position,before=p.array.slice()
    for(const limb of limbs)limb.thigh.rotation.x=-1.37
    drape(limbs,.19)
    assert.ok(p.array.some((v,i)=>Math.abs(v-before[i])>1),id)
    root.traverse(o=>{
      if(o.geometry)assert.ok(o.geometry.attributes.position.array.every(Number.isFinite))
    })
    for(const limb of limbs)limb.thigh.rotation.x=0
    drape(limbs,0)
    assert.ok(p.array.every((v,i)=>Math.abs(v-before[i])<.001),id)
    if(id==='dad'){
      huntingProp(rig.rifle)
      const fit=miniatureGrip(rig,hands)
      const cuff=hands[1].lower.getObjectByName('wrist-cuff').geometry.attributes.position
      const relaxed=cuff.array.slice()
      rig.rifle.visible=true
      root.updateMatrixWorld(true)
      fit()
      assert.ok(cuff.array.some((v,i)=>v!==relaxed[i]))
      rig.rifle.visible=false
      fit()
      assert.deepEqual(cuff.array,relaxed)
    }
  }
})
