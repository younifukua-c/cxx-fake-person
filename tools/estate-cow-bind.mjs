// Restore the cow's rest frame before UE builds its skeleton from inverse binds.
import {readFile, writeFile} from 'node:fs/promises'
import {join} from 'node:path'
import assert from 'node:assert/strict'
import {Matrix4, Quaternion, Vector3, Box3} from 'three'

const root=process.argv[2] || 'E:/temp/Pineveil/ManorLight/Sources'
const data=await readFile(join(root,'dairy-unpacked.glb'))
assert.equal(data.length, data.readUInt32LE(8))
const end=20+data.readUInt32LE(12)
const doc=JSON.parse(data.subarray(20,end))
const body=data.subarray(end+8)
function floats(id){
  const a=doc.accessors[id], v=doc.bufferViews[a.bufferView]
  assert.equal(a.componentType,5126)
  assert(!a.byteOffset && !v.byteStride)
  return new Float32Array(body.buffer,body.byteOffset+v.byteOffset,v.byteLength/4)
}
const world=[]
function visit(i, parent){
  const node=doc.nodes[i]
  const transform=new Matrix4().compose(new Vector3(...(node.translation||[])),
    new Quaternion(...(node.rotation||[])),new Vector3(...(node.scale||[1,1,1])))
  world[i]=transform.premultiply(parent)
  for(const j of node.children||[])visit(j,world[i])
}
for(const rootId of doc.scenes[doc.scene||0].nodes)visit(rootId,new Matrix4())
const skin=doc.skins[0], inverse=floats(skin.inverseBindMatrices)
const first=new Matrix4().fromArray(inverse).premultiply(world[skin.joints[0]])
// The original meshopt packing folds one positive, uniform scale and offset
// into every joint. Rebase the vertices by B and the inverse binds by B^-1.
const unpack=new Matrix4().makeScale(first.elements[0],first.elements[0],first.elements[0]).copyPosition(first)
assert(unpack.elements[0]>0)
const pack=unpack.clone().invert()
skin.joints.forEach((j,i)=>{
  const bind=new Matrix4().fromArray(inverse,i*16).multiply(pack)
  const test=bind.clone().premultiply(world[j]).elements
  assert(test.every((n,k)=>Math.abs(n-(k%5===0?1:0))<1e-5),'Nonuniform rest transform')
  bind.toArray(inverse,i*16)
})
const position=doc.meshes[0].primitives[0].attributes.POSITION
const p=floats(position),v=new Vector3(),bounds=new Box3()
for(let i=0;i<p.length;i+=3){
  v.fromArray(p,i).applyMatrix4(unpack).toArray(p,i)
  bounds.expandByPoint(v.fromArray(p,i))
}
assert(Math.abs(bounds.min.y)<.001)
doc.accessors[position].min=bounds.min.toArray()
doc.accessors[position].max=bounds.max.toArray()
const raw=Buffer.from(JSON.stringify(doc)),json=Buffer.alloc((raw.length+3)&~3,32)
raw.copy(json)
data.writeUInt32LE(28+json.length+body.length,8)
data.writeUInt32LE(json.length,12)
await writeFile(join(root,'DairyCow.glb'),Buffer.concat([data.subarray(0,20),json,data.subarray(end)]))
console.log('DairyCow',skin.joints.length,bounds)
