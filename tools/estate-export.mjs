import {chromium} from 'playwright-core'
import {mkdir,writeFile,open} from 'node:fs/promises'
import {join} from 'node:path'
import assert from 'node:assert/strict'

const out=process.env.UE_PINEVEIL_OUTPUT||'E:/temp/Pineveil/ManorLight/Unreal'
await mkdir(out,{recursive:true})
const browser=await chromium.launch({headless:true,channel:process.env.CHROME_CHANNEL||'chrome'})
try{
  const page=await browser.newPage()
  const url='http://127.0.0.1:'+(process.env.PORT||2050)+'/estate-export'
  await page.route(url,r=>r.fulfill({body:'<!doctype html><title>Export</title>',contentType:'text/html'}))
  await page.goto(url)
  const chunks=[]
  await page.exposeFunction('appendChunk',s=>{chunks.push(Buffer.from(s,'base64'))})
  const {doc,lights}=await page.evaluate(async()=>{
    const T=await import('/three/three.module.js')
    const {createEstate}=await import('/src/render/estate-view.js')
    const {gardenState}=await import('/src/core/garden.js')
    const loaded=new Promise((resolve,reject)=>{
      T.DefaultLoadingManager.onLoad=resolve
      T.DefaultLoadingManager.onError=id=>reject(Error(id))
    })
    const stage=createEstate()
    const run={life:{plan:{chores:{}}},day:1,minute:1080}
    gardenState(run)
    stage.step(0,[],{life:run.life,box:{lid:0,taken:false,phase:0}},.46)
    await loaded
    const {scene}=stage
    scene.updateMatrixWorld(true)
    const assets=new Map(),lights=[]
    // Preserve the pivots of moveable items, combining only surfaces on the same object.
    const fixtures=new Set(['Forest trail','Pine grove','Wooded hills','Mill creek','Well','Crank','desk','dining','sofa','fireside','tea','stool','crate','Ledger','GateLeft','GateRight','Cow'])
    const doc={asset:{version:'2.0',generator:'Pineveil estate'},scene:0,scenes:[{nodes:[]}],
      nodes:[],meshes:[],materials:[],textures:[],images:[],buffers:[],bufferViews:[],accessors:[]}
    const refs=new Map(),binary=[]
    let length=0
    function append(array){
      const bytes=new Uint8Array(array.buffer,array.byteOffset,array.byteLength)
      const view=doc.bufferViews.push({buffer:0,byteOffset:length,byteLength:bytes.length})-1
      const block=new Uint8Array((bytes.length+3)&~3)
      block.set(bytes);binary.push(block);length+=block.length
      return view
    }
    function sampler(map){
      if(refs.has(map))return refs.get(map)
      const source=map.image,canvas=document.createElement('canvas')
      const size=Math.min(1,2048/Math.max(source.width,source.height))
      canvas.width=source.width*size;canvas.height=source.height*size
      const ctx=canvas.getContext('2d')
      ctx.drawImage(source,0,0,canvas.width,canvas.height)
      const bytes=Uint8Array.from(atob(canvas.toDataURL('image/png').split(',')[1]),c=>c.charCodeAt(0))
      const i=doc.images.length
      doc.images.push({name:'PineSurface'+i,bufferView:append(bytes),mimeType:'image/png'})
      doc.textures.push({source:i})
      refs.set(map,i)
      return i
    }
    const mats=new Map()
    function material(m,tint){
      // UE's stock glTF master material may ignore vertex colour. Keep distinct
      // dark, light, painted and metallic finishes within each instanced batch.
      const bin=x=>Math.min(5,Math.floor(Math.sqrt(x)*6))
      const key=m.uuid+':'+tint.toArray().map(bin).join(',')
      if(mats.has(key))return mats.get(key)
      const base={metallicFactor:m.metalness||0,roughnessFactor:m.roughness??.68}
      if(m.map?.image)base.baseColorTexture={index:sampler(m.map)}
      if(m.roughnessMap?.image)base.metallicRoughnessTexture={index:sampler(m.roughnessMap)}
      const spec={name:'PineFinish'+mats.size,pbrMetallicRoughness:base,doubleSided:m.side===T.DoubleSide}
      if(m.aoMap?.image)spec.occlusionTexture={index:sampler(m.aoMap)}
      if(m.alphaTest){spec.alphaMode='MASK';spec.alphaCutoff=m.alphaTest}
      if(m.normalMap?.image)spec.normalTexture={index:sampler(m.normalMap),scale:m.normalScale.x}
      if(m.emissiveMap)spec.emissiveTexture={index:sampler(m.emissiveMap)}
      if(m.emissive)spec.emissiveFactor=m.emissive.toArray()
      if(m.isMeshBasicMaterial)spec.emissiveFactor=[1,.56,.17]
      const id=doc.materials.push(spec)-1
      mats.set(key,id)
      return id
    }
    scene.traverseVisible(o=>{
      if(o.isPointLight){
        lights.push({at:o.getWorldPosition(new T.Vector3()).toArray(),color:o.color.toArray(),power:o.intensity,radius:o.distance})
        return
      }
      if(!o.isMesh)return
      if(o.material.transparent&&o.name!=='River'&&!['FarmhouseGlass','ForestPath'].includes(o.material.name))return
      if(o.geometry.attributes.position.array.some(k=>!Number.isFinite(k))){
        throw Error('Invalid geometry '+o.name+' '+o.parent.name+' '+JSON.stringify(o.geometry.parameters))
      }
      let anchor=o
      while(anchor.parent!==scene&&anchor.parent.name!=='Courtyard'&&!fixtures.has(anchor.name)&&!anchor.name.startsWith('Plot_'))anchor=anchor.parent
      const raw=anchor.name
      if(raw==='Cow')return // UE imports the skeletal asset and its grazing clip separately.
      const name=(raw||'Architecture').replace(/\W+/g,'_')
      const move=fixtures.has(raw)||raw.startsWith('Plot_')||raw.startsWith('dining-')
      const pivot=move?anchor.getWorldPosition(new T.Vector3()):new T.Vector3()
      if(!assets.has(name))assets.set(name,{pivot,sets:new Map()})
      const {sets}=assets.get(name)
      const tint=new T.Color()
      for(let ins=0;ins<(o.isInstancedMesh?o.count:1);ins++){
        tint.setRGB(1,1,1)
        if(o.instanceColor)o.getColorAt(ins,tint)
        tint.multiply(o.material.color)
        const id=material(o.material,tint)
        const base=doc.materials[id].pbrMetallicRoughness
        const rgba=tint.toArray().map(c=>Math.max(.008,Math.min(1,c)))
        if(!base.baseColorFactor){
          base.baseColorFactor=[...rgba,o.material.transparent?o.material.opacity:1]
          if(o.material.transparent)doc.materials[id].alphaMode='BLEND'
        }else{
          for(let i=0;i<3;i++)base.baseColorFactor[i]=Math.max(base.baseColorFactor[i],rgba[i])
        }
        if(!sets.has(id))sets.set(id,[])
        sets.get(id).push({o,ins})
      }
    })
    function accessor(data,type,count,min,max){
      return doc.accessors.push({bufferView:append(data),componentType:data instanceof Uint32Array?5125:5126,
        count,type,min,max})-1
    }
    const unit=.008
    const pivots={}
    for(const [name,{pivot,sets}] of assets){
      const primitives=[]
      for(const [material,objects] of sets){
        let points=0,faces=0
        for(const {o} of objects){
          points+=o.geometry.attributes.position.count
          faces+=(o.geometry.index?.count??o.geometry.attributes.position.count)
        }
        const pos=new Float32Array(points*3),norm=new Float32Array(points*3),rgb=new Float32Array(points*3)
        const uv=new Float32Array(points*2),tris=new Uint32Array(faces)
        const tmp=new T.Vector3(),normal=new T.Matrix3(),world=new T.Matrix4(),color=new T.Color()
        const bounds=new T.Box3(),tc=new T.Vector2()
        let j=0,k=0
        for(const {o,ins} of objects){
          const g=o.geometry,attr=g.attributes,m=o.material
          m.map?.updateMatrix()
          {
            world.identity();color.setRGB(1,1,1)
            if(o.isInstancedMesh){
              o.getMatrixAt(ins,world)
              if(o.instanceColor)o.getColorAt(ins,color)
            }
            world.premultiply(o.matrixWorld)
            normal.getNormalMatrix(world)
            color.multiply(m.color)
            const count=g.index?.count??attr.position.count
            for(let l=0;l<count;l++)tris[k++]=j+(g.index?.getX(l)??l)
            for(let i=0;i<attr.position.count;i++,j++){
              tmp.fromBufferAttribute(attr.position,i).applyMatrix4(world).sub(pivot).multiplyScalar(unit)
              bounds.expandByPoint(tmp);tmp.toArray(pos,j*3)
              tmp.fromBufferAttribute(attr.normal,i).applyNormalMatrix(normal).toArray(norm,j*3)
              if(attr.uv){
                tc.fromBufferAttribute(attr.uv,i)
                if(m.map)tc.applyMatrix3(m.map.matrix)
                uv[j*2]=tc.x;uv[j*2+1]=m.map?.flipY===false?tc.y:1-tc.y
              }
              // Preserve local colour variations while giving importers that
              // omit vertex colour a representative constant albedo.
              const tint=doc.materials[material].pbrMetallicRoughness.baseColorFactor
              const paint=m.vertexColors&&attr.color
              rgb[j*3]=Math.min(1,color.r/tint[0]*(paint?paint.getX(i):1))
              rgb[j*3+1]=Math.min(1,color.g/tint[1]*(paint?paint.getY(i):1))
              rgb[j*3+2]=Math.min(1,color.b/tint[2]*(paint?paint.getZ(i):1))
            }
          }
        }
        primitives.push({attributes:{POSITION:accessor(pos,'VEC3',points,bounds.min.toArray(),bounds.max.toArray()),
          NORMAL:accessor(norm,'VEC3',points),TEXCOORD_0:accessor(uv,'VEC2',points),COLOR_0:accessor(rgb,'VEC3',points)},
          indices:accessor(tris,'SCALAR',faces),material})
      }
      const mesh=doc.meshes.push({name,primitives})-1
      doc.scenes[0].nodes.push(doc.nodes.push({name,mesh})-1)
      pivots[name]=pivot.toArray()
    }
    doc.buffers.push({byteLength:length})
    // Transfer aligned blocks directly, without a second scene-sized browser allocation.
    for(const block of binary){
      for(let i=0;i<block.length;i+=1048576){
        let chunk=''
        for(let n=i;n<Math.min(block.length,i+1048576);n+=16384)
          chunk+=String.fromCharCode(...block.subarray(n,Math.min(n+16384,i+1048576)))
        await window.appendChunk(btoa(chunk))
      }
    }
    return {doc,lights:{lights,pivots,unit}}
  })
  const json=Buffer.from(JSON.stringify(doc)),padded=Buffer.alloc((json.length+3)&~3,32)
  json.copy(padded)
  const bin={length:chunks.reduce((n,c)=>n+c.length,0)}
  assert.equal(bin.length,doc.buffers[0].byteLength)
  const header=Buffer.alloc(20),start=Buffer.alloc(8)
  header.write('glTF');header.writeUInt32LE(2,4);header.writeUInt32LE(28+padded.length+bin.length,8)
  header.writeUInt32LE(padded.length,12);header.write('JSON',16)
  start.writeUInt32LE(bin.length);start.write('BIN',4)
  const file=await open(join(out,'Estate.glb'),'w')
  try{
    for(const block of [header,padded,start,...chunks])await file.writeFile(block)
  }finally{await file.close()}
  await writeFile(join(out,'Estate.json'),JSON.stringify(lights,null,2))
  console.log('Estate',doc.meshes.length,'meshes',doc.materials.length,'materials',bin.length,'bytes')
}finally{await browser.close()}
