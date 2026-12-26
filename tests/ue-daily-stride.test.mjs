import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,existsSync} from 'node:fs'
import {strideSamples} from '../tools/ue-daily-stride.mjs'

const source='E:/temp/Pineveil/ManorLight/Preview/Exports/Table.glb'

test('the daily stride rejects an uncalibrated static take',()=>{
  assert.throws(()=>strideSamples(()=>new Float32Array(271*4)),/Unexpected support/)
})

test('both supports from the original clip form one repeatable stride',{skip:!existsSync(source)},()=>{
  const b=readFileSync(source), end=20+b.readUInt32LE(12)
  const model=JSON.parse(b.toString('utf8',20,end)),clip=model.animations[0]
  function track(node,type,n){
    const c=clip.channels.find(({target})=>model.nodes[target.node].name===node&&target.path===type)
    const a=model.accessors[clip.samplers[c.sampler].output],v=model.bufferViews[a.bufferView]
    return new Float32Array(b.buffer,b.byteOffset+end+8+(v.byteOffset??0)+(a.byteOffset??0),a.count*n)
  }
  const {distances,first,loop,end:last}=strideSamples(track)
  assert.equal(distances.length,Math.ceil(last)-first+1)
  assert.ok(distances.every((d,i)=>!i||d>distances[i-1]))
  assert.ok(distances[loop-first]>19&&distances[loop-first]<20)
  const length=distances.at(-1)-distances[loop-first]
  assert.ok(length>82&&length<83)
  assert.ok(last>34&&last<35)
})
