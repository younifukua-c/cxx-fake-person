// Additional CC0 masters for the playable estate. Only use the matched UV set.
import {readFileSync,writeFileSync,mkdirSync,existsSync} from 'node:fs'
import {join} from 'node:path'
import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'

const ids={wine_barrel_01:'cask',grass_medium_01:'grass',rock_moss_set_01:'rocks',
  plastered_wall_02:'lime',metal_plate_02:'forged',bark_willow_02:'bark',farm_soil:'soil',
  ganges_river_pebbles:'pebbles',aerial_grass_rock:'meadow',rocky_terrain_03:'scree',
  shrub_02:'shrub',vintage_oil_lamp:'lamp',riet_01:'thatch',rough_linen:'flax',
  rock_08:'hearthrock',worn_plaster_wall:'limewash',brown_leather:'saddle',wood_table_001:'veneer',
  brick_wall_006:'oldbrick',jolcham_oak_bark_01:'oak-bark'}
const root=process.argv[2]||'E:/temp/Pineveil/LivingEstate/scan-index'
const dest=join(root,'originals'),records=[]
const curl=promisify(execFile)
async function ranges(url,size){
  const data=Buffer.alloc(size),step=512*1024
  let next=0
  async function worker(){
    while(next<size){
      const at=next,end=Math.min(size,at+step)
      next=end
      const part=join(dest,url.split('/').at(-1)+'.'+at+'.part')
      for(let attempt=1;attempt<=4;attempt++){
        try{
          const cached=existsSync(part)&&readFileSync(part)
          const bytes=cached.length===end-at?cached:(await curl('curl.exe',[
            '-fsS','-A','PineveilManor/1.0 asset verification','--max-time','60',
            '--range',at+'-'+(end-1),url],{encoding:'buffer',maxBuffer:step+1024})).stdout
          assert.equal(bytes.length,end-at)
          if(bytes!==cached)writeFileSync(part,bytes)
          bytes.copy(data,at)
          break
        }catch(e){if(attempt===4)throw e}
      }
    }
  }
  await Promise.all(Array.from({length:4},worker))
  return data
}
mkdirSync(dest,{recursive:true})
for(const [id,slot] of Object.entries(ids)){
  const previous=join('E:/temp/Pineveil/HearthFinish',id+'.json')
  const manifest=existsSync(previous)?previous:join(root,id+'.json')
  if(!existsSync(manifest)){
    const {stdout}=await curl('curl.exe',['-fsS','-A','PineveilManor/1.0 asset verification','--max-time','60',
      'https://api.polyhaven.com/files/'+id],{maxBuffer:2**22})
    assert.ok(JSON.parse(stdout).Diffuse,id)
    writeFileSync(manifest,stdout)
  }
  const data=JSON.parse(readFileSync(manifest,'utf8').replace(/^\uFEFF/,''))
  const channels=slot==='oldbrick'?['Diffuse','nor_gl','arm','Displacement']:
    ['Diffuse','nor_gl',data.Diffuse['8k']?.jpg?.url.includes('/Models/')?'arm':'Rough']
  const files=Object.fromEntries(channels.map(k=>[k,data[k]?.['8k']?.jpg]).filter(([,f])=>f))
  records.push({id,slot,source:'https://polyhaven.com/a/'+id,available:Object.keys(data.Diffuse),files})
}
writeFileSync('docs/estate-scan-index.json',JSON.stringify(records,null,2)+'\n')
if(process.argv.includes('--fetch')){
  const select=process.argv.find(s=>s.startsWith('--only='))?.slice(7).split(',')
  const channel=process.argv.find(s=>s.startsWith('--channel='))?.slice(10)
  for(const {id,files} of records.filter(r=>!select||select.includes(r.slot)))for(const [key,entry] of Object.entries(files)){
    if(channel&&key!==channel)continue
    const {url,md5,size}=entry
    const leaf=url.split('/').at(-1)
    assert.match(leaf,/^[a-z0-9_]+_8k.jpg$/)
    assert.ok(['Textures','Models'].some(t=>url==='https://dl.polyhaven.org/file/ph-assets/'+t+'/jpg/8k/'+id+'/'+leaf))
    const file=join(dest,leaf)
    try{
      const current=existsSync(file)&&readFileSync(file)
      const bytes=current.length===size&&createHash('md5').update(current).digest('hex')===md5?current:await ranges(url,size)
      assert.equal(bytes.length,size)
      assert.equal(createHash('md5').update(bytes).digest('hex'),md5)
      if(bytes!==current)writeFileSync(file,bytes)
      console.log(leaf,size)
    }catch(e){console.error(leaf,e.message.slice(0,180));process.exitCode=1}
  }
}
