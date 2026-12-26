import test from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {readFileSync} from 'node:fs'
import * as T from 'three'

registerHooks({resolve:(key,ctx,next)=>next(key==='/three/three.module.js'?'three':key,ctx)})
const {finishSurface,timberForms}=await import('../src/render/estate-surfaces.js')
const {meadowPoint,meadow,yardSoil}=await import('../src/render/estate-soil.js')

test('室内外共用扫描资源，颜色走 sRGB，法线和粗糙度不做颜色转换',t=>{
  const files=new Set()
  t.mock.method(T.TextureLoader.prototype,'load',file=>{
    const bytes=readFileSync(new URL('../public'+file,import.meta.url))
    assert.equal(bytes.toString('ascii',8,16),'WEBPVP8 ')
    assert.deepEqual([bytes.readUInt16LE(26),bytes.readUInt16LE(28)],[1024,1024])
    assert.ok(!files.has(file),file)
    files.add(file)
    const tex=new T.Texture()
    tex.name=file
    return tex
  })
  const sources={stone:'masonry',slate:'masonry',plaster:'lime',glaze:'lime',iron:'forged',
    brass:'forged',paint:'siding',joinery:'siding',bark:'bark',hide:'hide'}
  for(const [kind,source] of Object.entries(sources)){
    const a=finishSurface(kind),b=finishSurface(kind,0x9b8362)
    for(const [slot,type] of [['map','diff'],['normalMap','nor_gl'],['roughnessMap','rough']]){
      assert.equal(a[slot].name,'/art/estate/'+source+'-'+type+'.webp')
      assert.equal(a[slot].colorSpace,slot==='map'?T.SRGBColorSpace:T.NoColorSpace)
      assert.equal(a[slot],b[slot])
    }
    assert.notEqual(a.color,b.color)
  }
  assert.equal(files.size,18)
})

test('木板换轴保留倒角、外轮廓和相邻板条的纹理差异',()=>{
  for(const horizontal of [true,false]){
    const board=timberForms(horizontal)
    for(const dims of [[260,12,7],[9,210,16],[8,10,94]]){
      const g=board(...dims,0)
      g.computeBoundingBox()
      assert.deepEqual(g.boundingBox.getSize(new T.Vector3()).toArray(),[1,1,1])
      assert.notDeepEqual(g.attributes.uv.array,board(...dims,1).attributes.uv.array)
      const normal=g.attributes.normal
      for(let i=0;i<normal.count;i++)assert.ok(Math.abs(new T.Vector3().fromBufferAttribute(normal,i).length()-1)<1e-5)
    }
  }
})

test('院界、林道与滚动地块还原同一片地面的纹理坐标和颜色',t=>{
  t.mock.method(T.TextureLoader.prototype,'load',()=>new T.Texture())
  const ground=meadow({map:new T.Texture()})
  const pass={uniforms:{},fragmentShader:''}
  ground.onBeforeCompile(pass)
  const {x,z,width,length}=yardSoil
  for(const u of [x-width/2,x,x+width/2])for(const v of [z-length/2,z,z+length/2]){
    const uv=new T.BufferAttribute(new Float32Array(2),2)
    const colors=[],grid=new T.BufferAttribute(new Float32Array(3),3)
    meadowPoint(u,v,uv,0,colors)
    meadowPoint(u,v,uv,0,grid)
    assert.deepEqual([...grid.array],colors.map(Math.fround))
    const [a,b,c,d]=pass.uniforms.worldFromUV.value.elements
    assert.ok(Math.hypot(a*uv.getX(0)+c*uv.getY(0)-u,b*uv.getX(0)+d*uv.getY(0)-v)<.001)
  }
})
