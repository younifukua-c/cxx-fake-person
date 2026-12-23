import {createHash} from 'node:crypto'
import {mkdir,readFile,writeFile} from 'node:fs/promises'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'

const folder='E:/temp/Pineveil/Studio/skins'
const dcc=fileURLToPath(new URL('../Unreal/Saved/SkinStudies/ranger/MH_GuWeidong/Maps/',import.meta.url))
const files={color:'Basecolor',normal:'Normal',srmf:'SRMF'}
const maxBytes=288*1024*1024
export function dimensions(buf){
 if(buf.length<45||buf.subarray(0,8).toString('hex')!=='89504e470d0a1a0a'||buf.toString('ascii',12,16)!=='IHDR')throw Error('PNG')
 const n=buf.readUInt32BE(16)
 if(n!==buf.readUInt32BE(20)||![2048,4096,8192].includes(n)||buf[24]!==8||![2,6].includes(buf[25]))throw Error('PNG dimensions')
 return n
}
export async function serveSkin(req,res,pathname,host){
 const id=pathname.slice('/skin-source/'.length)
 if(req.method==='GET'&&(Object.hasOwn(files,id)||/^[a-f0-9]{64}$/.test(id))){
   const file=Object.hasOwn(files,id)?join(dcc,'Head_'+files[id]+'.png'):join(folder,id+'.png')
   const bytes=await readFile(file)
   dimensions(bytes)
   res.writeHead(200,{'Content-Type':'image/png','Content-Length':bytes.length}).end(bytes)
   return
 }
 if(id!=='add'||req.method!=='POST'||req.headers.origin!=='http://'+host||req.headers['content-type']!=='image/png')throw Error()
 const bytes=Number(req.headers['content-length'])
 if(!Number.isInteger(bytes)||bytes<45||bytes>maxBytes)throw RangeError()
 const buffer=Buffer.allocUnsafe(bytes)
 let offset=0
 for await(const chunk of req){
   if(offset+chunk.length>bytes)throw RangeError()
   chunk.copy(buffer,offset);offset+=chunk.length
 }
 if(offset!==bytes||buffer.toString('ascii',bytes-8,bytes-4)!=='IEND')throw Error('PNG')
 const size=dimensions(buffer),hash=createHash('sha256').update(buffer).digest('hex')
 await mkdir(folder,{recursive:true})
 try{await writeFile(join(folder,hash+'.png'),buffer,{flag:'wx'})}
 catch(e){if(e.code!=='EEXIST')throw e}
 res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify({hash,size}))
}
