import {registerHooks} from 'node:module'
import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'

registerHooks({resolve:(id,ctx,next)=>next(id==='/three/three.module.js'?'three':id,ctx)})
const {orchardFoliage}=await import('../src/render/orchard-leaves.js')
const {forestSpecimens}=await import('../src/render/forest-specimens.js')
const {farmElms}=await import('../src/render/estate-farm-elms.js')
const read=(attr,k)=>new T.Vector3().fromBufferAttribute(attr,k)

function scene(t){
  t.mock.method(T.TextureLoader.prototype,'load',()=>new T.Texture())
  const surfaces=Object.fromEntries(['fir','bark','wood'].map(k=>[k,new T.MeshStandardMaterial()]))
  const samples=new Map()
  function piece(root,g,key,tint,x,y,z,w,h,l){
    samples.set(g,{key,w,l})
    return new T.Matrix4().makeTranslation(x,y,z)
  }
  return {surfaces,piece,samples}
}

test('果叶轮廓各异，三个扫描槽和雨点固定，重复的苹果树共用网格',t=>{
  const a=scene(t),make=orchardFoliage(a)
  function sample(species){
    const def={species,height:450,fruit:[]},o=new T.Vector3()
    a.samples.clear()
    const {shoot,litter}=make(null,def,()=>0)
    shoot(o,o,o,0,1)
    litter(null,o,1)
    make(null,def,()=>.88).litter(null,o,1)
    assert.equal(a.samples.size,3)
    for(const [slot,g] of [...a.samples.keys()].entries()){
      const {position,uv,normal}=g.attributes
      assert.equal(position.count,30)
      assert.equal(g.index.count,40*3)
      assert.ok(normal.array.every(Number.isFinite))
      assert.ok(read(position,2).length()<1e-6)
      assert.ok(read(position,17).equals(read(g.userData.rainSites,0)))
      assert.equal(position.getZ(27),1)
      for(let i=0;i<uv.count;i++)assert.equal(Math.floor(3*uv.getX(i)),slot)
    }
    const [g,{w,l}]=a.samples.entries().next().value
    const p=g.attributes.position
    const width=row=>(p.getX(row*5+4)-p.getX(row*5))*w/l
    return {g,lower:width(2),upper:width(3),tip:width(4)}
  }
  const apple=sample('apple'),pear=sample('pear'),plum=sample('plum')
  const cherry=sample('cherry'),peach=sample('peach')
  assert.equal(sample('apple').g,apple.g)
  assert.ok(apple.lower>pear.lower&&pear.lower>cherry.lower&&cherry.lower>peach.lower*1.8)
  assert.ok(pear.tip<pear.lower*.7)
  assert.ok(plum.upper>plum.lower*1.2)
  assert.ok(Math.abs(cherry.upper-cherry.lower)<.02)
})

function silhouette(mat,slot){
  const {data,width,height}=mat.alphaMap.image
  const span=width/3
  return t=>{
    const y=Math.floor((.042+.94*t)*height)
    const start=(y*width+span*slot)*2
    let count=0
    for(let i=start+1;i<start+span*2;i+=2)count+=data[i]/255
    return count/span
  }
}

test('红橡与糖枫分裂深度、桦榆双锯齿和榆叶歪基保留在原有风雨网格',t=>{
  const a=scene(t),forest=forestSpecimens(a)
  farmElms(a,new T.Group(),[{x:0,y:0}])
  const oak=forest.oak.parts[1][1],maple=forest.maple.parts[1][1]
  const elm=a.surfaces.elmLeaf,birch=forest.birch.parts[1][1]
  for(const m of [oak,maple,birch,elm]){
    assert.equal(m.map,oak.map)
    assert.equal(m.normalMap,oak.normalMap)
    assert.equal(m.alphaMap.format,T.RGFormat)
    assert.ok(m.alphaMap.generateMipmaps)
  }
  for(let slot=0;slot<3;slot++){
    const red=silhouette(oak,slot),sugar=silhouette(maple,slot)
    assert.ok(red(.62)>red(.53)+.22&&red(.625)>red(.743)+.22)
    assert.ok(sugar(.52)>sugar(.65)+.33&&sugar(.27)>sugar(.345)+.09)
    for(const tree of [elm,birch]){
      const row=silhouette(tree,slot)
      const widths=Array.from({length:141},(_,i)=>row(.3+i/360))
      assert.ok(widths.filter((w,i)=>w>widths[i-1]&&w>=widths[i+1]).length>=7)
    }
  }
  const sprays=[...a.samples.keys()].filter(g=>g.hasAttribute('leafBase'))
  assert.equal(sprays.length,2)
  for(const g of sprays){
    const {position:p,leafBase}=g.attributes
    assert.equal(g.userData.rainSites.count,24)
    for(let k=0;k<p.count;k+=9){
      const root=read(p,k+1),tip=read(p,k+7),axis=tip.clone().sub(root)
      assert.ok(root.equals(read(leafBase,k)))
      assert.ok(Math.abs(axis.length()-leafBase.getW(k))<1e-6)
      const skew=read(p,k+2).sub(read(p,k)).dot(axis)/axis.lengthSq()
      assert.ok(Math.abs(skew)>.17)
    }
  }
})
