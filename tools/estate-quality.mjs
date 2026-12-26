// Read dimensions from the original bytes, including GLB embedded images.
// Dimension alone says nothing about the source, style or lighting.
import {openSync,readSync,closeSync,readFileSync,readdirSync,existsSync,writeFileSync} from 'node:fs'
import {join,extname} from 'node:path'
import {fileURLToPath} from 'node:url'
import {renderAsset} from '../portrait-studio/game-assets.mjs'

export function sizeOf(b){
  if(b.toString('ascii',1,4)==='PNG')return [b.readUInt32BE(16),b.readUInt32BE(20)]
  if(b.toString('ascii',8,12)==='WEBP'){
    switch(b.toString('ascii',12,16)){
      case 'VP8X':return [1+b.readUIntLE(24,3),1+b.readUIntLE(27,3)]
      case 'VP8 ':return [b.readUInt16LE(26)&16383,b.readUInt16LE(28)&16383]
      case 'VP8L':{
        const n=b.readUInt32LE(21)
        return [1+(n&16383),1+(n>>>14&16383)]
      }
    }
  }
  if(b.readUInt16BE(0)===0xffd8){
    for(let at=2;at+9<b.length&&b[at]===255;){
      const k=b[at+1],length=b.readUInt16BE(at+2)
      if(k>=192&&k<=207&&![196,200,204].includes(k))return [b.readUInt16BE(at+7),b.readUInt16BE(at+5)]
      if(!length||k===218)break
      at+=length+2
    }
  }
  throw Error('Unrecognized image')
}
// PNG and WebP store their dimensions in the first 30 bytes. JPEG may
// have variable EXIF sections before the frame header.
function header(file){
  if(/\.jpe?g$/i.test(file))return readFileSync(file)
  const fd=openSync(file,'r')
  try{
    const bytes=Buffer.alloc(32)
    return bytes.subarray(0,readSync(fd,bytes,0,bytes.length,0))
  }finally{closeSync(fd)}
}
export function pairMasters(rows){
  const large=new Set(rows.filter(r=>r.tier==='8K-square').map(r=>r.file))
  for(const row of rows){
    if(row.tier!=='below'||!/^public\/art\/estate\/[^/]+\.webp$/.test(row.file))continue
    const master=row.file.replace('/estate/','/estate/detail/')
    if(large.has(master))row.master=master
  }
  return rows
}
export function inventory(){
  const rows=[]
  function record(file,bytes){
    const [width,height]=sizeOf(bytes)
    const tier=width>=8192&&height>=8192?'8K-square':
      width>=7680&&height>=4320?'8K-frame':'below'
    rows.push({file:file.replaceAll('\\','/'),width,height,tier})
  }
  for(const root of ['public','portrait-studio/wear']){
    for(const leaf of readdirSync(root,{recursive:true}).sort()){
      const file=join(root,leaf)
      if(/\.(webp|png|jpe?g)$/i.test(leaf))record(file,header(file))
      if(extname(leaf)!=='.glb')continue
      const b=readFileSync(file),end=20+b.readUInt32LE(12)
      const gltf=JSON.parse(b.toString('utf8',20,end))
      for(const [i,img] of (gltf.images??[]).entries()){
        if(img.uri)throw Error('Check external image '+img.uri)
        const view=gltf.bufferViews[img.bufferView],at=end+8+(view.byteOffset??0)
        record(file+'#'+i,b.subarray(at,at+view.byteLength))
      }
    }
  }
  for(const id of ['head.webp','Body_Basecolor.png','Body_Normal.png','Body_SRMF.png']){
    const route='/cache/'+id,file=renderAsset(route)
    if(existsSync(file))record(route,header(file))
    else rows.push({file:route,tier:'unavailable'})
  }
  return pairMasters(rows)
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
  const rows=inventory()
  console.log(rows.length,Object.entries(Object.groupBy(rows,r=>r.tier)).map(([k,v])=>[k,v.length]))
  console.log('Same-name square 8K detail files for smaller textures:',rows.filter(r=>r.master).length)
  if(process.argv[2])writeFileSync(process.argv[2],JSON.stringify(rows,null,2)+'\n')
}
