import {test} from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import * as T from 'three'
import {greyFraction} from '../src/core/aging.js'

registerHooks({resolve:(id,ctx,next)=>next(id==='/three/three.module.js'?'three':id,ctx)})
const {setHairYears,hairAgeShader}=await import('../src/render/hair-age.js')
const {dailyHair}=await import('../src/render/miniature-strands.js')
const {fitObservationScalp}=await import('../src/render/inspection-scalp.js')
const {hairSculpt}=await import('../src/render/miniature-hair.js')

function compile(mat,lib){
  const shader={uniforms:{},vertexShader:T.ShaderLib[lib].vertexShader}
  mat.onBeforeCompile(shader)
  assert.ok(shader.vertexShader.includes(hairAgeShader))
  assert.match(shader.vertexShader,/vColor.rgb=hairColour\(vColor.rgb,hairPhase\(hairRank\)\)/)
  return shader
}

function progress(ranks,grey){
  let sum=0
  const fade=t=>T.MathUtils.smoothstep(t,-.04,.04)
  for(const rank of ranks)sum+=fade(grey-rank)-fade(-grey-rank)+fade(grey-2+rank)
  return sum/ranks.length
}

test('the age uniform follows continuous years on identical daily and fitted locks',()=>{
  for(const id of ['dad','mom','zhou','gu']){
    const daily=new T.Group()
    dailyHair(daily,id)
    setHairYears(daily,45)
    const ribbon=daily.children.find(n=>n.geometry.userData.hairStride==='ribbons')
    const shader=compile(ribbon.material,'phong')
    const rank=ribbon.geometry.attributes.hairRank
    const roots=[...new Set(rank.array)]
    assert.ok(roots.length>500)
    const head=new T.Group(),face=new T.Mesh(new T.SphereGeometry(100,18,12))
    const mat=new T.ShaderMaterial({uniforms:{curve:{value:new T.Vector4()}}})
    const hair=new T.LineSegments(new T.BufferGeometry(),mat)
    head.add(face,hair)
    const wet={value:.6}
    fitObservationScalp(face,id,wet)
    assert.ok(mat.vertexShader.includes(hairAgeShader))
    const phase=hair.geometry.attributes.lockPhase
    let i=0
    for(let j=0;j<phase.count;j++)if(phase.getX(j)===0)assert.equal(phase.getY(j),roots[i++])
    assert.equal(i,roots.length)
    // Do not bleach a whole guide at once. In the portrait each guide
    // fans out into multiple fine hairs with their own stable transition.
    assert.ok(mat.vertexShader.includes('hairPhase(fract(seed+fibre*.618034))'))
    const offsets=hair.geometry.attributes.fibre.array
    const spread=roots.flatMap(seed=>{
      const group=Array.from(offsets,x=>(seed+x*.618034+1)%1)
      assert.ok(group.filter(rank=>rank<greyFraction(45)).length<=2)
      return group
    })
    for(const age of [20,45,60,65]){
      const grey=greyFraction(age)
      assert.ok(Math.abs(progress(spread,grey)-grey)<.006)
    }
    let last=0
    const revision=ribbon.material.version
    for(let age=20;age<=95;age++){
      setHairYears(daily,age)
      setHairYears(head,age)
      const u=shader.uniforms.hairGrey
      assert.equal(u.value,greyFraction(age))
      assert.equal(mat.uniforms.hairGrey.value,u.value)
      assert.equal(mat.uniforms.hairWater.value,.6)
      const portion=progress(roots,u.value)
      assert.ok(portion>=last)
      assert.ok(Math.abs(portion-u.value)<.006,id+' '+age+' '+portion)
      if(age===20)assert.equal(portion,0)
      if(age===45)assert.ok(portion>.04&&portion<.08)
      if(age===60)assert.ok(Math.abs(portion-.5)<.005)
      if(age>=65)assert.equal(portion,1)
      last=portion
      setHairYears(daily,age+1/365)
      assert.ok(Math.abs(progress(roots,u.value)-last)<.001)
      assert.equal(mat.uniforms.hairGrey.value,greyFraction(age))
    }
    assert.equal(ribbon.material.version,revision)
    assert.equal(ribbon.geometry.attributes.hairRank,rank)
  }
})

test('old white brows and beard are recoloured at the root without replacing the jaw, taper or face',()=>{
  const head=new T.Group(),face=new T.Mesh()
  const base=new T.Color(0xffffff)
  face.material.userData.hairBase={value:base}
  head.add(face)
  for(const [name,width] of [['studio-brows',5],['studio-beard',6]]){
    const g=new T.BufferGeometry(),mat=new T.MeshLambertMaterial({vertexColors:true})
    g.setAttribute('color',new T.BufferAttribute(new Float32Array(4*width*16).fill(.89),4))
    mat.onBeforeCompile=s=>{s.uniforms.jawShift={value:.72}}
    const line=new T.LineSegments(g,mat)
    line.name=name
    head.add(line)
  }
  setHairYears(head,45)
  assert.ok(base.r<.03)
  for(const line of head.children.slice(1)){
    const {hairRank:rank,color}=line.geometry.attributes
    const width=rank.count/16
    for(let i=0;i<rank.count;i++)assert.equal(rank.getX(i),rank.getX(i-i%width))
    assert.equal(new Set(rank.array).size,16)
    const s=compile(line.material,'lambert')
    assert.equal(s.uniforms.jawShift.value,.72)
    assert.equal(s.uniforms.hairGrey.value,greyFraction(45))
    setHairYears(head,65)
    assert.equal(s.uniforms.hairGrey.value,1)
    assert.ok(Math.abs(base.r-.21)<1e-9)
    setHairYears(head,45)
    assert.ok(color.array.every(v=>v===Math.fround(.89)))
  }
})

test('fallback bun follows its wearer without bleaching the ribbon or shared paint',()=>{
  const a=new T.Group(),b=new T.Group()
  for(const head of [a,b])hairSculpt(head,'mom',0x382823)
  setHairYears(a,65)
  setHairYears(b,20)
  const bun=h=>h.children.find(n=>n.material.userData.hairBase)
  assert.ok(bun(a).material.color.r>bun(b).material.color.r)
  assert.notEqual(bun(a).material,bun(b).material)
  for(const node of a.children.filter(n=>n.geometry.attributes.color)){
    const {hairRank:r,color}=node.geometry.attributes
    assert.equal(r.count,color.count)
    assert.ok(r.array.includes(-1))
    assert.equal(compile(node.material,node.isLineSegments?'basic':'phong').uniforms.hairGrey.value,1)
  }
})
