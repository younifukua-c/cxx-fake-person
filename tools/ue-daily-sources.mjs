// With no arguments, only inspect local files. Pass scan ids or id:channel to resume in
// order, e.g. node tools/ue-daily-sources.mjs weathered_brown_planks:nor_gl
// Default time limit is 180 seconds. Use --seconds=900 before ids for a longer run.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {closeSync,createWriteStream,existsSync,linkSync,mkdirSync,openSync,
  readFileSync,readSync,statSync,unlinkSync,writeFileSync} from 'node:fs'
import {freemem} from 'node:os'
import {pipeline} from 'node:stream/promises'
import {setTimeout as delay} from 'node:timers/promises'
import {basename} from 'node:path'
import {pathToFileURL} from 'node:url'

const folder='E:/temp/Pineveil/VisualSystem/Sources/8k/'
const parallelRanges=3,idleLimitMs=20000,maxAttempts=4
const blockSize=256*1024,freeMemoryFloor=1536*1024*1024
const {official}=JSON.parse(readFileSync(new URL('../docs/visual-8k-sources.json',import.meta.url)))
const families=[...official.textures,official.environment]
const files=families.flatMap(({id,files_8k})=>Object.entries(files_8k)
  .filter(([channel])=>channel!=='exr').map(([channel,file])=>({id,channel,...file})))
assert.equal(files.length,22)
assert.equal(new Set(files.map(file=>file.url)).size,files.length)

function dimensions(bytes,hdr,tail){
  if(hdr){
    const match=bytes.subarray(0,4096).toString('ascii').match(/-Y (\d+) \+X (\d+)/)
    assert.ok(match,'Missing Radiance image dimensions')
    return [+match[2],+match[1]]
  }
  assert.equal(bytes.readUInt16BE(),0xffd8)
  assert.equal(tail,0xffd9)
  for(let p=2;p+9<bytes.length;){
    assert.equal(bytes[p++],0xff)
    while(bytes[p]===0xff)p++
    const marker=bytes[p++]
    if([0xc0,0xc1,0xc2].includes(marker))return [bytes.readUInt16BE(p+5),bytes.readUInt16BE(p+3)]
    if(marker===0xda)break
    const size=bytes.readUInt16BE(p)
    assert.ok(size>=2)
    p+=size
  }
  throw Error('Missing JPEG image dimensions')
}

function location({id,channel,url,size,md5}){
  const hdr=channel==='hdr'
  const leaf=basename(url)
  const prefix=hdr?'HDRIs/hdr/8k/':'Textures/jpg/8k/'+id+'/'
  assert.match(id,/^[a-z0-9_]+$/)
  assert.match(leaf,/^[a-z0-9_]+_8k\.(jpg|hdr)$/)
  assert.equal(url,'https://dl.polyhaven.org/file/ph-assets/'+prefix+leaf)
  assert.ok(Number.isSafeInteger(size)&&size>0&&size<256*1024*1024)
  assert.match(md5,/^[a-f0-9]{32}$/)
  return folder+leaf
}

// Reuse the same block for reading and staging even for the 115 MB HDR.
function* blocks(pieces,output){
  const block=Buffer.allocUnsafe(blockSize)
  for(const {path} of pieces){
    const input=openSync(path,'r')
    try{
      let count
      while((count=readSync(input,block,0,block.length,null))>0){
        const bytes=block.subarray(0,count)
        if(output!==undefined)writeFileSync(output,bytes)
        yield bytes
      }
    }finally{closeSync(input)}
  }
}

export function verify(source,{url,size,md5,channel}){
  const leaf=basename(url),hdr=channel==='hdr'
  const checksum=createHash('md5'),fingerprint=createHash('sha256')
  const header=Buffer.alloc(Math.min(blockSize,size))
  let total=0,tail=0
  for(const bytes of source){
    if(!bytes.length)continue
    if(total<header.length)bytes.copy(header,total)
    total+=bytes.length
    tail=bytes.length>1?bytes.readUInt16BE(bytes.length-2):((tail&255)<<8)|bytes[0]
    checksum.update(bytes)
    fingerprint.update(bytes)
  }
  assert.equal(total,size,leaf)
  assert.equal(checksum.digest('hex'),md5,leaf)
  assert.deepEqual(dimensions(header,hdr,tail),[8192,hdr?4096:8192])
  return fingerprint.digest('hex')
}

function publish(file,path,pieces){
  // The NTFS hard link cannot replace an original created by a concurrent run.
  const staging=path+'.verified-'+process.pid
  const output=openSync(staging,'wx')
  try{
    let hash
    try{hash=verify(blocks(pieces,output),file)}finally{closeSync(output)}
    linkSync(staging,path)
    return hash
  }finally{unlinkSync(staging)}
}

// Keep any legacy .part prefix immutable. Subsequent requests only fill the
// holes after that prefix. Each range has a stable name across interruptions.
const length=path=>existsSync(path)?statSync(path).size:0
export function ranges(path,size,readSize=length){
  const part=path+'.part',prefix=readSize(part)
  assert.ok(prefix<=size,'Oversized prefix '+part)
  const chunks=prefix?[{path:part,start:0,end:prefix,have:prefix}]:[]
  const step=Math.ceil((size-prefix)/parallelRanges)
  for(let start=prefix;start<size;start+=step){
    const end=Math.min(start+step,size)
    const path=part+'.range-'+start+'-'+end
    const have=readSize(path)
    assert.ok(have<=end-start,'Oversized range '+path)
    chunks.push({path,start,end,have})
  }
  return chunks
}

export async function* checkedBody(response,from,end,size,idle){
  assert.equal(response.status,206,'Expected a partial response, got HTTP '+response.status)
  assert.equal(response.headers.get('content-range'),'bytes '+from+'-'+(end-1)+'/'+size)
  assert.ok(!response.headers.has('content-encoding')||response.headers.get('content-encoding')==='identity')
  if(response.headers.has('content-length'))assert.equal(+response.headers.get('content-length'),end-from)
  for await(const bytes of response.body){
    from+=bytes.length
    assert.ok(from<=end,'Range overflow')
    idle?.refresh()
    yield bytes
  }
  if(from!==end)throw Error('Interrupted range')
}

async function resume({url,size},{path,start,end},deadline,stop){
  for(let attempt=1;attempt<=maxAttempts;attempt++){
    const from=start+length(path)
    if(from===end||Date.now()>=deadline||stop.aborted)return
    assert.ok(from<end,path)
    const controller=new AbortController()
    const timer=setTimeout(()=>controller.abort(),deadline-Date.now())
    const idle=setTimeout(()=>controller.abort(),idleLimitMs)
    try{
      const response=await fetch(url,{redirect:'error',signal:AbortSignal.any([stop,controller.signal]),
        headers:{Range:'bytes='+from+'-'+(end-1),'Accept-Encoding':'identity'}})
      if([408,502,503,504].includes(response.status))throw Error('HTTP '+response.status)
      await pipeline(checkedBody(response,from,end,size,idle),createWriteStream(path,{flags:'a'}))
      return
    }catch(error){
      if(Date.now()>=deadline||stop.aborted)return
      console.error(basename(path),error.message,error.cause?.code??'')
      if((error.code&&error.name!=='AbortError')||attempt===maxAttempts)return
    }finally{
      clearTimeout(timer)
      clearTimeout(idle)
      controller.abort()
    }
    if(Date.now()<deadline)await delay(1000*attempt)
  }
}

export function selectFiles(wanted){
  const requested=new Set()
  for(const name of wanted){
    const matches=files.filter(({id,channel})=>name===id||name===id+':'+channel)
    assert.ok(matches.length,'Unknown scan or channel '+name)
    for(const file of matches)requested.add(file)
  }
  return requested
}

async function inventory(selected,deadline,stop){
  let complete=0,partial=0,missing=0,needed=0
  for(const file of new Set([...selected,...files])){
    const path=location(file),leaf=basename(path)
    if(existsSync(path)){
      console.log(leaf,verify(blocks([{path}]),file))
      complete++
      continue
    }
    const requested=selected.has(file)
    if(requested&&Date.now()<deadline&&!stop.aborted){
      mkdirSync(folder,{recursive:true})
      await Promise.all(ranges(path,file.size).map(chunk=>resume(file,chunk,deadline,stop)))
    }
    const pieces=ranges(path,file.size)
    const have=pieces.reduce((sum,chunk)=>sum+chunk.have,0)
    if(have<file.size){
      needed+=file.size-have
      if(have)partial++
      else missing++
      if(requested){
        console.log(leaf,have+'/'+file.size)
        process.exitCode=1
      }
      continue
    }
    if(!requested){
      verify(blocks(pieces),file)
      partial++
      continue
    }
    const hash=publish(file,path,pieces)
    for(const chunk of pieces)unlinkSync(chunk.path)
    complete++
    console.log(leaf,hash)
  }
  console.log(JSON.stringify({complete,partial,missing,needed,ready:complete===files.length}))
}

async function main(wanted){
  const seconds=wanted[0]?.startsWith('--seconds=')?Number(wanted.shift().slice(10)):180
  assert.ok(Number.isSafeInteger(seconds)&&seconds>=1&&seconds<=3600,'Expected --seconds=1..3600')
  const selected=selectFiles(wanted)
  const controller=new AbortController()
  const checkMemory=()=>{
    if(selected.size&&!controller.signal.aborted&&freemem()<freeMemoryFloor){
      console.error('Paused for low system memory. Run the same command to resume.')
      controller.abort()
    }
  }
  checkMemory()
  const watch=setInterval(checkMemory,2000)
  try{await inventory(selected,Date.now()+seconds*1000,controller.signal)}
  finally{clearInterval(watch)}
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)await main(process.argv.slice(2))
