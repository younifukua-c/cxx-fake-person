import {test} from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import * as T from 'three'

registerHooks({resolve(id,ctx,next){
  if(id==='/src/render/sculpt.js')return next(new URL('..'+id,import.meta.url).href,ctx)
  return next(id==='/three/three.module.js'?'three':id,ctx)
}})
const {form}=await import('../src/render/sculpt.js')
const {garmentFlex}=await import('../src/render/garment-flex.js')
const {elbowJoin,tailorSleeve,tailorShell}=await import('../portrait-studio/coat-cut.js')
const {shirtCollar}=await import('../portrait-studio/shirt-collar.js')
const {dress}=await import('../src/render/miniature-costume.js')
const {householdTailoring}=await import('../src/render/inspection-household.js')
const {apronShoulders}=await import('../src/render/apron-shoulders.js')
const {lapCloth}=await import('../src/render/inspection-motion-cloth.js')

function outfit(){
  const pelvis=new T.Group(),spine=new T.Group()
  pelvis.add(spine)
  const panel=(parent,levels,w)=>form(parent,new T.MeshStandardMaterial(),levels.map(y=>[y,w,w]),0,32)
  const coat=panel(spine,[-84,0,50,94,125,165,190,223,261,310,340,370],114)
  const limbs=[-1,1].map(sign=>{
    const arm=new T.Group(),elbow=new T.Group(),thigh=new T.Group()
    spine.add(arm)
    arm.add(elbow)
    elbow.position.set(sign*20,-184,0)
    pelvis.add(thigh)
    const top=panel(arm,[-184,-174,-164,-154,-145,-132,-117,-76,-45,-20,2,16,25,29],39)
    const lower=panel(elbow,[-180,-166,-146,-111,-54,-43,-32,-22,-11,0],38)
    return {arm,elbow,thigh,sign,sleeve:{top,lower}}
  })
  return {coat,rig:{pelvis,spine,limbs}}
}

const positions=mesh=>mesh.geometry.attributes.position.array.slice()
test('the folded facing stays over the fitted outdoor block at both sides of the neck',t=>{
  t.mock.method(T.TextureLoader.prototype,'load',()=>new T.Texture())
  for(const [study,style] of [['dad','hearth'],['mom','plum']]){
    const {rig:{spine:root,pelvis,limbs}}=outfit()
    const cut=(parent,key,rows)=>form(parent,new T.MeshStandardMaterial(),rows,0,32)
    dress(root,pelvis,study,{cut})
    const coat=root.getObjectByName('body'),g=coat.geometry
    coat.parent.scale.x=1.06
    g.setAttribute('patternPoint',g.attributes.position.clone())
    tailorShell(g)
    shirtCollar(root)(style)
    assert.ok(householdTailoring({root,limbs,coat,study}))
    root.updateMatrixWorld(true)
    const collar=root.getObjectByName('shirt-collar')
    for(const side of [-1,1])for(const angle of [1.32,1.7,1.98,2.21]){
      for(const r of [35,38,41,44]){
        const sample=new T.Vector3(side*r*Math.sin(angle),420,10+r*Math.cos(angle))
        const ray=new T.Raycaster(sample,new T.Vector3(0,-1,0))
        const [facing]=ray.intersectObject(collar,true),[knit]=ray.intersectObject(coat,true)
        assert.ok(facing&&knit&&facing.distance<knit.distance,style+' '+side+' '+angle+' '+r)
      }
    }
  }
})

test('apron ribbon and thread clear the moving sleeve on either shoulder and settle when lowered',()=>{
  const {coat,rig:{limbs,pelvis}}=outfit()
  pelvis.rotation.y=.8
  pelvis.scale.setScalar(.18)
  const fabrics={binding:{},floss:{}}
  const contact=apronShoulders(coat,limbs,fabrics)
  // Probe inside the triangle fan, away from every vertex.
  const points=()=>new T.Float32BufferAttribute([-85,323,11,85,323,11,85,140,11],3)
  for(const {arm,sign} of limbs)arm.position.set(sign*85,275,0)
  for(const {arm,sign} of limbs){
    arm.position.y=303
    contact.sample()
    const ribbon=points(),thread=points(),other=points()
    contact.fit(fabrics.binding,ribbon)
    contact.fit(fabrics.floss,thread)
    contact.fit({},other)
    const i=sign<0?0:1
    assert.ok(ribbon.getY(i)>332)
    assert.ok(thread.getY(i)>ribbon.getY(i))
    assert.equal(ribbon.getY(1-i),323)
    assert.equal(ribbon.getY(2),140)
    assert.deepEqual(other.array,points().array)
    arm.position.y=275
    contact.sample()
    const rest=points()
    contact.fit(fabrics.binding,rest)
    assert.deepEqual(rest.array,points().array)
  }
})

test('one raised arm changes its own shoulder and sleeve without pulling the neck, cuff or other arm',()=>{
  const {coat,rig:{spine,limbs}}=outfit()
  const {arm,elbow,sleeve:{lower}}=limbs[0]
  const cloth=garmentFlex(coat,spine)
  cloth.fit(limbs,0)
  const idle=positions(coat),sleeve=positions(lower),other=positions(limbs[1].sleeve.lower)
  cloth.restore()
  arm.rotation.x=-1.07
  elbow.rotation.x=-1.38
  cloth.fit(limbs,0)
  const lifted=positions(coat),bent=positions(lower)
  assert.ok(lifted.some((v,i)=>Math.abs(v-idle[i])>2))
  assert.ok(bent.some((v,i)=>Math.abs(v-sleeve[i])>1))
  assert.deepEqual(lifted.slice(-192),idle.slice(-192))
  assert.deepEqual(bent.slice(0,192),sleeve.slice(0,192))
  assert.deepEqual(positions(limbs[1].sleeve.lower),other)
  for(let i=0;i<80;i++){
    cloth.restore()
    cloth.fit(limbs,0)
  }
  assert.deepEqual(positions(coat),lifted)
  assert.deepEqual(positions(lower),bent)
  assert.ok(coat.geometry.attributes.normal.array.every(Number.isFinite))
})

test('the hem lifts on the advancing side without hiking the whole coat',()=>{
  const {coat,rig:{spine,limbs}}=outfit()
  const cloth=garmentFlex(coat,spine)
  cloth.fit(limbs,0)
  const idle=positions(coat)
  for(const {sign,thigh} of limbs){
    thigh.rotation.x=-.71
    cloth.restore(true)
    cloth.fit(limbs,0)
    const step=positions(coat)
    let raised=0
    for(let i=0;i<idle.length;i+=3){
      if(idle[i]*sign<=0||idle[i+1]>160)assert.equal(step[i+1],idle[i+1])
      else raised=Math.max(raised,step[i+1]-idle[i+1])
    }
    assert.ok(raised>1)
    thigh.rotation.x=0
  }
})

test('a seated coat updates its surface once after the knee and waist have both moved',t=>{
  const person=outfit(),{coat,rig}=person
  const lap=lapCloth(person)
  const normal=t.mock.method(coat.geometry,'computeVertexNormals')
  for(const [i,bend] of [1.2,1.44,.56,0].entries()){
    lap.reset(true)
    rig.limbs[0].thigh.rotation.x=-bend
    lap.update(false)
    assert.equal(normal.mock.callCount(),i+1)
    const final=coat.geometry.clone()
    final.computeVertexNormals()
    assert.deepEqual(coat.geometry.attributes.normal.array,final.attributes.normal.array)
  }
})

test('bending, sitting and then taking off a jacket restore the exact uncompressed fabric',()=>{
  const person=outfit(),{coat,rig}=person
  const lap=lapCloth(person)
  const initial=positions(coat)
  rig.spine.rotation.set(.29,-.21,0)
  rig.limbs[0].thigh.rotation.x=-1.33
  lap.update(false)
  assert.notDeepEqual(positions(coat),initial)
  lap.reset()
  lap.update(true)
  assert.deepEqual(positions(coat),initial)
})

test('fitted sleeves share their bent ring and normal in both bone frames throughout a reach',()=>{
  const person=outfit(),{rig}=person
  const lap=lapCloth(person)
  const joint=rig.limbs.map(({elbow,sign,sleeve:{top,lower}})=>{
    for(const mesh of [top,lower]){
      const g=mesh.geometry
      g.setAttribute('patternPoint',g.attributes.position.clone())
      tailorSleeve(mesh,sign,mesh===lower)
    }
    return elbowJoin(top,lower,elbow,.05)
  })
  const world=(mesh,key,i)=>{
    const v=new T.Vector3().fromBufferAttribute(mesh.geometry.attributes[key],i)
    return key==='position'?v.applyMatrix4(mesh.matrixWorld):v.transformDirection(mesh.matrixWorld)
  }
  for(const angle of [0,.36,.89,1.37,1.92,2.21,.75,0]){
    lap.reset()
    for(const [i,limb] of rig.limbs.entries()){
      limb.elbow.rotation.set(-angle,.28*limb.sign,0)
      joint[i]()
    }
    lap.update(false)
    rig.pelvis.updateMatrixWorld(true)
    for(const {sleeve:{top,lower}} of rig.limbs){
      for(const key of ['position','normal']){
        const end=lower.geometry.attributes[key].count-32
        for(let i=0;i<32;i++){
          const gap=world(top,key,i).distanceTo(world(lower,key,end+i))
          assert.ok(gap<.00003,key+' '+gap+' at '+angle)
        }
      }
    }
  }
})
