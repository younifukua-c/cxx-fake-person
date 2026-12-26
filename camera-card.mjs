import {randomUUID} from 'node:crypto'
import {createReadStream} from 'node:fs'
import {mkdir,readFile,readdir,rename,stat,writeFile,appendFile,unlink} from 'node:fs/promises'
import {join,resolve} from 'node:path'
import {homedir} from 'node:os'
import {pipeline} from 'node:stream/promises'

// Only finished captures have an index entry. A partial recording remains
// recoverable as a media file after interruption and never appears in playback.
const folder=resolve(process.env.PINEVEIL_MEDIA||
  (process.platform==='win32'?'E:/Pineveil/Camera':join(homedir(),'.pineveil','camera')))
const formats={jpg:'image/jpeg',webm:'video/webm'}
const sessions=new Map()
const idPattern=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/
const file=(id,ext)=>join(folder,id+'.'+ext)
const bad=()=>{throw new Error('Invalid capture')}
const number=(value,max)=>Number.isInteger(value)&&value>=0&&value<=max?value:bad()
const choice=(value,values)=>values.includes(value)?value:bad()
function identity(data){
  return {day:number(data.day,100000),minute:number(data.minute,1440),
    view:choice(data.view,['room','close','patrol']),zone:choice(data.zone,['hall','yard','outside']),
    light:!!data.light,width:number(data.width,8192),height:number(data.height,8192)}
}
async function bytes(req,limit){
  let total=0
  const parts=[]
  for await(const chunk of req){
    total+=chunk.length
    if(total>limit)bad()
    parts.push(chunk)
  }
  if(!total)bad()
  return Buffer.concat(parts,total)
}
async function read(id){
  const entry=JSON.parse(await readFile(file(id,'json'),'utf8'))
  if(entry.id!==id||!Object.hasOwn(formats,entry.ext))bad()
  return entry
}
async function list(){
  const items=[]
  for(const name of await readdir(folder)){
    const id=name.slice(0,-5)
    if(name.endsWith('.json')&&idPattern.test(id)){
      const item=await read(id).catch(()=>null)
      if(item)items.push(item)
    }
  }
  return items.sort((a,b)=>(b.saved??b.created)-(a.saved??a.created))
}
async function serve(req,res,item){
  const path=file(item.id,item.ext)
  const {size}=await stat(path)
  const range=req.headers.range
  const match=range?.match(/^bytes=(\d+)-(\d*)$/)
  const start=match?Number(match[1]):0,end=match?.[2]?Math.min(size-1,Number(match[2])):size-1
  if(start>end){res.writeHead(416,{'Content-Range':'bytes */'+size}).end();return}
  const headers={'Content-Type':formats[item.ext],'Content-Length':end-start+1,'Accept-Ranges':'bytes'}
  if(match)headers['Content-Range']='bytes '+start+'-'+end+'/'+size
  res.writeHead(match?206:200,headers)
  await pipeline(createReadStream(path,{start,end}),res)
}

export async function cameraCard(req,res,path,desktopOrigin){
  res.setHeader('Cache-Control','no-store')
  res.setHeader('X-Content-Type-Options','nosniff')
  res.setHeader('Cross-Origin-Resource-Policy','same-origin')
  const send=data=>res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify(data))
  const {host,origin}=req.headers
  const validHost=desktopOrigin?desktopOrigin==='https://'+host:/^(127\.0\.0\.1|localhost)(:\d+)?$/.test(host)
  if(!validHost||
    (origin&&origin!==(desktopOrigin??'http://'+host))||['cross-site','same-site'].includes(req.headers['sec-fetch-site'])||
    (req.method!=='GET'&&(req.headers['x-pineveil']!=='camera'||!origin))){
    res.writeHead(403).end();return
  }
  if(process.platform==='win32'&&!/^E:/i.test(folder))throw Error('Camera requires E:')
  await mkdir(folder,{recursive:true})
  if(path==='/camera'){
    if(req.method==='GET')return send(await list())
    if(req.method!=='POST')bad()
    const data=JSON.parse(await bytes(req,1024))
    const id=randomUUID(),ext=choice(data.ext,['jpg','webm'])
    const item={id,ext,created:Date.now(),...identity(data)}
    for(const [key,session] of sessions)if(Date.now()-session.last>3600000)sessions.delete(key)
    sessions.set(id,{item,next:0,last:Date.now(),busy:false})
    return send({id})
  }
  const [, ,id,action,extra]=path.split('/')
  if(!idPattern.test(id)||extra)bad()
  if(req.method==='GET'&&!action)return serve(req,res,await read(id))
  if(req.method==='DELETE'&&!action){
    const item=await read(id)
    await unlink(file(id,'json'))
    await unlink(file(id,item.ext))
    return send({id})
  }
  const session=sessions.get(id)
  if(req.method!=='POST'||!session||session.busy)bad()
  const {item,next}=session
  session.busy=true
  try{
    const partial=file(id,'part')
    if(action==='finish'&&next){
      const info=JSON.parse(await bytes(req,512))
      item.duration=number(info.duration,Number.MAX_SAFE_INTEGER)
      if(info.parts!==next)bad()
      item.saved=Date.now()
      await rename(partial,file(id,item.ext))
      await writeFile(file(id,'index'),JSON.stringify(item),{flag:'wx'})
      await rename(file(id,'index'),file(id,'json'))
      sessions.delete(id)
      return send(item)
    }
    if(action!==String(next)||item.ext==='jpg'&&next)bad()
    const chunk=await bytes(req,32*1024*1024)
    if(!next){
      const magic=item.ext==='jpg'?'ffd8ff':'1a45dfa3'
      if(chunk.subarray(0,magic.length/2).toString('hex')!==magic)bad()
      await writeFile(partial,chunk,{flag:'wx'})
    }else await appendFile(partial,chunk)
    session.last=Date.now()
    return send({parts:++session.next})
  }finally{session.busy=false}
}
