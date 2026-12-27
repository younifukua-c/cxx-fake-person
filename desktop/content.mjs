import {open,readFile} from 'node:fs/promises'
import {extname} from 'node:path'
import {PassThrough,Readable} from 'node:stream'
import {cameraCard} from './camera-card.mjs'

// The session handles this origin in process. No listener, HTTP port or
// external DNS resolution. Stable origin keeps storage across upgrades.
export const origin='https://pineveil.invalid'
const mime={'.js':'text/javascript; charset=utf-8','.html':'text/html; charset=utf-8',
  '.json':'application/json; charset=utf-8','.css':'text/css; charset=utf-8',
  '.webp':'image/webp','.png':'image/png','.jpg':'image/jpeg','.svg':'image/svg+xml','.glb':'model/gltf-binary',
  '.mp3':'audio/mpeg','.strand':'application/octet-stream'}
const policy="default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; connect-src 'self' data: blob:; object-src 'none'; frame-src 'none'; base-uri 'none'; form-action 'none'"

// Supply a streaming response to the same camera controller used in the
// prototype, including ranged playback, upload limits and MIME checks.
function camera(request,path){
  const req=request.body?Readable.fromWeb(request.body):Readable.from([])
  req.method=request.method
  req.headers=Object.fromEntries(request.headers)
  req.headers.host=new URL(request.url).host
  // The session has already restricted writes to our own main frame.
  // Only fill a missing browser header, never replace a conflicting one.
  if(request.method!=='GET')req.headers.origin??=origin
  return new Promise(resolve=>{
    const stream=new PassThrough()
    const headers=new Headers()
    stream.setHeader=(name,value)=>headers.set(name,value)
    stream.writeHead=(status,values={})=>{
      for(const [name,value] of Object.entries(values))headers.set(name,value)
      resolve(new Response(Readable.toWeb(stream),{status,headers}))
      return stream
    }
    cameraCard(req,stream,path,origin).catch(()=>{
      stream.destroy()
      resolve(new Response(null,{status:400}))
    })
  })
}

export async function gameContent(){
  const entries=JSON.parse(await readFile(new URL('./manifest.json',import.meta.url),'utf8'))
  const pack=await open(new URL('./manor.pak',import.meta.url))
  async function respond(request){
    const url=new URL(request.url)
    if(url.origin!==origin)return new Response(null,{status:403})
    const path=url.pathname==='/'?'/index.html':url.pathname
    if(path==='/camera'||path.startsWith('/camera/'))return camera(request,path)
    if(request.method!=='GET')return new Response(null,{status:405})
    const style=path.match(/^\/cast\/([\w-]+)\.json$/)
    if(style)return Response.json({ready:!!entries['/cache/'+style[1]+'.strand']})
    if(!Object.hasOwn(entries,path))return new Response(null,{status:404})
    const [start,length]=entries[path]
    const headers={'content-type':mime[extname(path)],'content-length':String(length),
      'cache-control':'no-store','x-content-type-options':'nosniff','content-security-policy':policy}
    const bytes=Buffer.alloc(length)
    for(let offset=0;offset<length;){
      const {bytesRead}=await pack.read(bytes,offset,length-offset,start+offset)
      if(!bytesRead)throw Error('Incomplete asset '+path)
      offset+=bytesRead
    }
    return new Response(bytes,{headers})
  }
  return {respond,close:()=>pack.close()}
}
