import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {test} from 'node:test'
import {checkedBody,ranges,selectFiles,verify} from '../tools/ue-daily-sources.mjs'

test('空参数只查库存，指定通道按输入次序去重，拒绝未知来源',()=>{
  assert.equal(selectFiles([]).size,0)
  const wood='weathered_brown_planks'
  const selected=selectFiles([wood+':nor_gl',wood,'roof_tiles'])
  assert.deepEqual([...selected].map(file=>file.channel),
    ['nor_gl','Diffuse','Rough','Diffuse','nor_gl','Rough'])
  assert.throws(()=>selectFiles(['roof_tiles:exr']),/Unknown/)
  assert.throws(()=>selectFiles(['../wood']),/Unknown/)
})

test('保留旧断点，三段覆盖剩余字节，中断后只请求缺少的区间',()=>{
  const sizes=new Map([['wood.part',4]])
  const parts=()=>ranges('wood',17,path=>sizes.get(path)??0)
  const remaining=()=>parts().filter(p=>p.have<p.end-p.start).map(p=>[p.start+p.have,p.end])
  assert.deepEqual(remaining(),[[4,9],[9,14],[14,17]])
  sizes.set(parts()[1].path,3)
  sizes.set(parts()[2].path,5)
  assert.deepEqual(remaining(),[[7,9],[14,17]])
  sizes.set(parts()[3].path,4)
  assert.throws(parts,/Oversized range/)
  assert.throws(()=>ranges('wood',3,()=>4),/Oversized prefix/)
  assert.deepEqual(ranges('wood',4,()=>4).map(p=>p.have),[4])
})

test('服务端忽略范围、返回错位或截断数据时不能把该段当成已完成',async()=>{
  async function receive(data,status=206,range='bytes 4-6/10'){
    const response=new Response(data,{status,headers:{'Content-Range':range}})
    const chunks=[]
    for await(const chunk of checkedBody(response,4,7,10))chunks.push(chunk)
    return Buffer.concat(chunks).toString()
  }
  assert.equal(await receive('abc'),'abc')
  await assert.rejects(receive('abc',200),/Expected a partial response/)
  await assert.rejects(receive('abc',206,'bytes 5-7/10'),/bytes 5-7/)
  await assert.rejects(receive('abc',206,'bytes 4-6/11'),/bytes 4-6/)
  await assert.rejects(receive('a'),/Interrupted range/)
  await assert.rejects(receive('abcd'),/Range overflow/)
})

test('完整长度、清单摘要和像素尺寸须分别成立',()=>{
  const jpeg=Buffer.from('ffd8ffc0000b082000200001011100ffd9','hex')
  const digest=data=>createHash('md5').update(data).digest('hex')
  const file={url:'sample.jpg',channel:'Diffuse',size:jpeg.length,md5:digest(jpeg)}
  const split=[jpeg.subarray(0,8),jpeg.subarray(8,-1),jpeg.subarray(-1)]
  assert.equal(verify(split,file),createHash('sha256').update(jpeg).digest('hex'))
  assert.throws(()=>verify([jpeg.subarray(0,-1)],file))
  assert.throws(()=>verify([jpeg],{...file,md5:'0'.repeat(32)}))
  const small=Buffer.from(jpeg)
  small.writeUInt16BE(2048,7)
  assert.throws(()=>verify([small],{...file,md5:digest(small)}))
  const hdr=Buffer.from('#?RADIANCE\n-Y 4096 +X 8192\n')
  assert.match(verify([hdr],{url:'sample.hdr',size:hdr.length,md5:digest(hdr),channel:'hdr'}),/^[a-f0-9]{64}$/)
})
