// Build the full-resolution interactive tier independently of the base maps.
// Missing, resized or unverifiable inputs are never accepted as masters.
import {createHash} from 'node:crypto'
import {readFile,mkdir,stat,copyFile,constants} from 'node:fs/promises'
import {join} from 'node:path'
import {execFileSync} from 'node:child_process'
import assert from 'node:assert/strict'

const root=process.argv[2]??'E:/temp/Pineveil/VisualSystem/Sources/8k'
const catalog=JSON.parse(await readFile('docs/visual-8k-sources.json','utf8')).official.textures
const slots={roof_tiles:'tile',old_planks_02:'oak',forest_floor:'duff',cobblestone_floor_03:'road',
  weathered_brown_planks:'siding',leather_white:'hide',rock_face_03:'masonry'}
if(process.argv[3]==='orchard'){
  catalog.length=0
  for(const [id,slot] of [['bark_brown_02','brown'],['sakura_bark','sakura']]){
    slots[id]='orchard-bark-'+slot
    const manifest=JSON.parse((await readFile(join(root,id+'.json'),'utf8')).replace(/^\uFEFF/,''))
    const files_8k=Object.fromEntries(['Diffuse','nor_gl','Rough'].map(k=>[k,manifest[k]['8k'].jpg]))
    catalog.push({id,files_8k})
  }
}else if(['plaid','paper'].includes(process.argv[3])){
  const slot=process.argv[3]
  const scan=JSON.parse(await readFile('docs/inspection-'+slot+'.json','utf8'))
  catalog.splice(0,catalog.length,scan)
  slots[scan.id]=slot
}else if(process.argv[3]==='pine-sprig'){
  const twig=JSON.parse(await readFile('docs/pine-sprig.json','utf8'))
  catalog.splice(0,catalog.length,twig)
  slots[twig.id]='pine-sprig'
}else if(process.argv[3]==='pine'||process.argv[3]==='fruit'){
  const pine=process.argv[3]==='pine'
  catalog.length=0
  const ids=pine?{pine_bark:'white-pine'}:{food_apple_01:'pome-apple',food_pears_asian_01:'pome-pear'}
  for(const [id,name] of Object.entries(ids)){
    slots[id]=name
    const include=pine?{}:JSON.parse((await readFile(join(root,id+'.json'),'utf8')).replace(/^\uFEFF/,'')).gltf['8k'].gltf.include
    const files_8k={}
    for(const [key,channel] of [['Diffuse','diff'],['nor_gl','nor_gl'],['Rough','rough']]){
      if(name==='pome-pear'&&key!=='Diffuse')continue
      const file=id+'_'+channel+'_8k.jpg'
      files_8k[key]=pine?JSON.parse((await readFile(join(root,file+'.json'),'utf8')).replace(/^\uFEFF/,'')):include['textures/'+file]
      assert.equal(new URL(files_8k[key].url).hostname,'dl.polyhaven.org')
    }
    catalog.push({id,files_8k})
  }
}else if(process.argv[3]){
  const extra=JSON.parse(await readFile('docs/estate-scan-index.json','utf8'))
  catalog.length=0
  for(const name of process.argv[3].split(',')){
    const row=extra.find(r=>r.slot===name)
    assert.ok(row?.files.Diffuse,name)
    catalog.push({id:row.id,files_8k:row.files})
    slots[row.id]=name
  }
}
const dir='public/art/estate/detail'
await mkdir(dir,{recursive:true})
function dimensions(file){
  return execFileSync('ffprobe',['-v','error','-select_streams','v:0','-show_entries','stream=width,height',
    '-of','csv=p=0:s=x',file],{encoding:'utf8'}).trim()
}
for(const [key,channel] of [['Diffuse','diff'],['nor_gl','nor_gl'],['Rough','rough'],['arm','arm'],['Displacement','disp']]){
  for(const {id,files_8k} of catalog){
    const entry=files_8k[key],name=slots[id]
    if(key==='Displacement'&&name!=='oldbrick')continue
    if(name==='pome-pear'&&key!=='Diffuse')continue
    if(!entry&&((key==='arm'&&files_8k.Rough)||(key==='Rough'&&files_8k.arm)))continue
    assert.ok(name&&entry,id)
    const source=name==='saddle'&&channel==='diff'?'albedo':channel
    const file=join(root,entry.filename??((name.startsWith('pome-')?'master-':'')+id+'_'+source+'_8k.jpg'))
    await verify(file,entry)
    const mask=channel==='diff'&&files_8k.alpha?join(root,id+'_alpha_8k.png'):null
    if(mask){
      await verify(mask,files_8k.alpha)
      assert.equal(dimensions(mask),dimensions(file))
    }
    const original=dimensions(file).split('x').map(Number)
    // Fabric080 is a 2:1 repeat. Keep its native pixel density on both axes.
    const ratio=name==='plaid'?2:1
    if(ratio===2)assert.deepEqual(original,[8192,4096],file)
    else assert.ok(original.every(n=>n>=8192),file)
    const scanSize=original[0]===8192&&original[1]===8192/ratio?[]:['scale=8192:8192:flags=lanczos']
    // Keep the fabric's reflectance variation but let the mesh supply the
    // dye. The scan is of blue cloth, shared by curtains, aprons and bedding.
    if(name==='flax'&&channel==='diff')scanSize.push('hue=s=0')
    const out=join(dir,name+'-'+channel+'.webp')
    async function build(target,side,filters){
      const existing=await stat(target).catch(e=>{if(e.code!=='ENOENT')throw e})
      if(!existing?.size){
        const tmp=join(root,name+'-'+channel+'-'+side+'-'+process.pid+'.webp')
        const merge='[1:v]format=gray[mask];[0:v][mask]alphamerge,format=yuva420p'
        const transform=mask?['-i',mask,'-filter_complex_threads','1','-filter_complex',[merge,...filters].join(',')]:
          filters.length?['-vf',filters.join(',')]:[]
        const args=['-nostdin','-v','error','-filter_threads','1','-threads','1','-i',file,
          ...transform,'-c:v','libwebp']
        try{
          execFileSync('ffmpeg',[...args,'-compression_level','3','-quality',channel==='nor_gl'?'96':'92','-n',tmp],
            {windowsHide:true,stdio:'pipe'})
        }catch(e){
          // A very dense scan can overflow VP8's first partition (error 6).
          if(!e.stderr?.toString().includes('failed with error: 6'))throw e
          execFileSync('ffmpeg',[...args,'-compression_level','6','-quality','90','-y',tmp],{windowsHide:true})
        }
        assert.equal(dimensions(tmp),side+'x'+side/ratio,tmp)
        await copyFile(tmp,target,existing?0:constants.COPYFILE_EXCL)
      }
      assert.equal(dimensions(target),side+'x'+side/ratio,target)
      console.log(target,(await stat(target)).size)
    }
    await build(out,8192,scanSize)
    if(['flax','thatch','soil','oak-bark','pine-sprig','plaid','paper'].includes(name)){
      const base=join(dir,'..',name+'-'+channel+'.webp')
      await build(base,2048,[...scanSize,'scale=2048:'+2048/ratio+':flags=area'])
    }
  }
}

async function verify(file,entry){
  const bytes=await readFile(file)
  assert.equal(bytes.length,entry.size,file)
  assert.equal(createHash('md5').update(bytes).digest('hex'),entry.md5,file)
}
