import {createServer} from 'node:http'
import {readFile,writeFile,readdir,mkdir,rename} from 'node:fs/promises'
import {randomUUID} from 'node:crypto'
import {fileURLToPath} from 'node:url'
import {extname,join} from 'node:path'
import {format,validate} from './schema.js'
import {maxFileBytes,storyExcerpt} from './story.js'
import {hairs} from './hairstyles.js'

const port=process.env.PINEVEIL_STUDIO_PORT==='2052'?2052:2051,host='127.0.0.1:'+port
const root=fileURLToPath(new URL('..',import.meta.url)),studio=join(root,'portrait-studio')
const vault=join(studio,'characters'),cache='E:/temp/Pineveil/Studio'
const types={'.json':'application/json','.js':'text/javascript','.css':'text/css','.html':'text/html',
 '.svg':'image/svg+xml','.webp':'image/webp','.png':'image/png','.strand':'application/octet-stream'}
const validId=id=>/^[a-f0-9-]{36}$/.test(id)
const load=async id=>JSON.parse(await readFile(join(vault,id+'.json'),'utf8'))
await mkdir(vault,{recursive:true})
async function characters(req,id){
 if(req.method==='GET'){
   if(id&&validId(id))return load(id)
   const entries=await readdir(vault)
   const list=await Promise.all(entries.filter(f=>f.endsWith('.json')&&validId(f.slice(0,-5)))
      .map(async file=>{const uid=file.slice(0,-5),data=await load(uid);return {id:uid,name:data.name,at:data.at,excerpt:storyExcerpt(data.story)}}))
   return list.sort((a,b)=>b.at-a.at)
 }
 if(req.method!=='POST'||req.headers.origin!=='http://'+host||req.headers['content-type']!=='application/json')throw Error()
 if(Number(req.headers['content-length'])>maxFileBytes)throw RangeError()
 let chunk='',bytes=0
 req.setEncoding('utf8')
 for await(const part of req){
   bytes+=Buffer.byteLength(part)
   if(bytes>maxFileBytes)throw RangeError()
   chunk+=part
 }
 const input=JSON.parse(chunk),data=validate(input)
 if(id){
   if(!validId(id))throw Error()
   const previous=await load(id)
   // Saving from an older tab must not erase a story written in a newer one.
   if(input.format!==format&&previous.story)data.story=previous.story
 }
 const key=id||randomUUID(),temp=join(vault,randomUUID()+'.tmp'),at=Date.now()
 await writeFile(temp,JSON.stringify({...data,at})+'\n',{flag:'wx'})
 await rename(temp,join(vault,key+'.json'))
 return {id:key,at}
}

createServer(async(req,res)=>{
 res.setHeader('Cache-Control','no-store')
 res.setHeader('X-Content-Type-Options','nosniff')
 try{
  if(req.headers.host!==host)throw Error()
  const path=new URL(req.url,'http://'+host).pathname
  const json=path.match(/^\/characters(?:\/([a-f0-9-]+))?$/)
  if(json){
    const data=await characters(req,json[1])
    res.writeHead(200,{'Content-Type':'application/json;charset=utf-8'}).end(JSON.stringify(data))
    return
  }
  if(req.method!=='GET'||!/^\/[a-zA-Z0-9_./-]*$/.test(path)||path.includes('..'))throw Error()
  let file
  if(path==='/')file=join(studio,'index.html')
  else if(path==='/editor/quill.js'||path==='/editor/quill.core.css')file=join(root,'node_modules/quill/dist',path.slice(8))
  else if(path==='/cache/wrist.json')file=join(cache,'wrist.json')
  else if(path==='/cache/fit.json')file=join(cache,'fit.json')
  else if(/^\/studio\/wear\/[a-z]+\.webp$/.test(path))file=join(studio,path.slice(8))
  else if(/^\/cache\/Body_(Basecolor|Normal|SRMF)\.png$/.test(path))file=join(root,'Unreal/Saved/SkinStudies/ranger/MH_GuWeidong/Maps',path.slice(7))
  else if(path==='/play')file=join(root,'public/index.html')
  else if(/^\/thumb\/[\w-]+\.webp$/.test(path)&&Object.hasOwn(hairs,path.slice(7,-5).replace(/-back$/,'')))file=join(cache,path.slice(7))
  else if(/^\/studio\/[\w-]+\.(js|css)$/.test(path))file=join(studio,path.slice(8))
  else if(path==='/cache/head.webp'||(path.endsWith('.strand')&&path.startsWith('/cache/')&&Object.hasOwn(hairs,path.slice(7,-7))))file=join(cache,path.slice(7))
  else if(/^\/src\/(?:(?:core|ui|render)\/)?[\w-]+\.js$|^\/src\/stories\/[\w-]+\.json$/.test(path))file=join(root,path)
  else if(/^\/three\/three\.(module|core)\.js$/.test(path))file=join(root,'node_modules/three/build',path.slice(7))
  else file=join(root,'public',path)
  const type=types[extname(file)]
  if(!type)throw Error()
  let data=await readFile(file)
  // Only the studio's local game preview resolves the inspection factory
  // through this adapter. No override in the normal game or 2.5D lodge.
  if(path==='/play')data=Buffer.from(data.toString().replace('<head>',
    '<head><script type="importmap">{"imports":{"/src/render/inspection-person.js":"/studio/preview.js"}}</script>'))
  res.writeHead(200,{'Content-Type':type,'Content-Length':data.length}).end(data)
 }catch(error){res.writeHead(error instanceof RangeError?413:404).end()}
}).listen(port,'127.0.0.1',()=>console.log('Portrait studio http://'+host+'/'))
