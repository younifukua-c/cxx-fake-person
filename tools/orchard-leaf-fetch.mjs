// ambientCG stores the JPG maps as uncompressed ZIP entries. Download only
// the required entries, verify each one before making textures from it.
import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {mkdirSync,existsSync,readFileSync,writeFileSync,statSync} from 'node:fs'
import {crc32} from 'node:zlib'
import assert from 'node:assert/strict'

const base='E:/temp/Pineveil/LivingEstate/OrchardLeaf'
const run=promisify(execFile)
const width=524288
const pending=[]
const fine=process.argv.includes('--fine')
const levels=process.argv.includes('--draft')?[[1,'sml']]:fine?[[8,'jpg']]:[[8,'jpg'],[2,'normal']]
for(const [level,tail] of levels){
  const name='LeafSet009_'+level+'K-JPG'
  const url='https://acg-download.struffelproductions.com/file/ambientCG-Web/download/LeafSet009_LYAsWiRc/'+name+'.zip'
  const directory=base+'/'+level
  mkdirSync(directory,{recursive:true})
  const size={1:5021446,2:15490495,8:301044757}[level]
  async function range(path,start,end){
    if(existsSync(path)&&statSync(path).size===end-start+1)return
    await run('curl.exe',['--connect-timeout','14','--max-time','90','--retry','5','--retry-all-errors','-sSLf','-A','Pineveil-Orchard-PBR',
      '--range',start+'-'+end,url,'-o',path],{windowsHide:true})
    assert.equal(statSync(path).size,end-start+1)
  }
  const catalog=base+'/'+tail+'.end'
  await range(catalog,size-4096,size-1)
  const d=readFileSync(catalog)
  for(let i=d.indexOf('PK\x01\x02');i>=0;i=d.indexOf('PK\x01\x02',i+4)){
    const file=d.toString('utf8',i+46,i+46+d.readUInt16LE(i+28))
    if(![name+'_Opacity.jpg',name+'_Color.jpg',name+'_NormalGL.jpg'].includes(file))continue
    if(level===8&&!fine&&file.endsWith('NormalGL.jpg')||level===2&&!file.endsWith('NormalGL.jpg'))continue
    assert.equal(d.readUInt16LE(i+10),0)
    const start=d.readUInt32LE(i+42),length=d.readUInt32LE(i+20),check=d.readUInt32LE(i+16)
    const path=directory+'/'+file
    if(existsSync(path)&&crc32(readFileSync(path))===check)continue
    const parts=[]
    const priority=(file.endsWith('NormalGL.jpg')?2:file.endsWith('Color.jpg')?1:0)+level
    const asset={path,parts,length,check,ready:0}
    for(let x=start;x<start+length+128;x+=width){
      const part=level===8&&x===3081?base+'/pilot.part':directory+'/'+x+'.part'
      const end=Math.min(x+width-1,start+length+127)
      parts.push(part)
      pending.push({priority,task:async()=>{
        await range(part,x,end)
        if(++asset.ready!==parts.length)return
        const zip=Buffer.concat(parts.map(p=>readFileSync(p)))
        const offset=30+zip.readUInt16LE(26)+zip.readUInt16LE(28)
        const data=zip.subarray(offset,offset+length)
        assert.equal(crc32(data),check)
        writeFileSync(path,data)
        console.log('CRC verified',path)
      }})
    }
  }
}
pending.sort((a,b)=>a.priority-b.priority)
async function worker(){
  while(pending.length)await pending.shift().task()
}
await Promise.all(Array.from({length:10},worker))
