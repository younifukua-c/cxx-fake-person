// Keep Poly Haven's CC0 masters and the file manifests from
// https://api.polyhaven.com/files/<asset> on E:, outside the real-time package.
import {execFileSync} from 'node:child_process'
import {statSync,readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {join} from 'node:path'
import assert from 'node:assert/strict'

const folder=process.argv[2]??'E:/temp/Pineveil/LivingEstate/OrchardBark'
const scans=[
  ['bark_brown_02','brown','e311560de3d714d746362842fb2b6bbc','2090e5073120d6b4e65520e0963a92e8','1ba5818f1cd482ada86481af41d83052'],
  ['sakura_bark','sakura','338095a065b5a56761c2895add337a33','8736cebe6b262063f1b33c7a5d14d633','8044cef4239f2705cd994e2cc6f53246']
]
const run=(exe,args)=>execFileSync(exe,args,{encoding:'utf8',windowsHide:true}).trim()
const dimensions=path=>run('ffprobe',['-loglevel','error','-select_streams','v:0','-show_entries',
  'stream=width,height','-of','csv=p=0',path])

const selection=process.argv[3]
if(selection)assert.ok(scans.some(([name])=>name===selection))
const images=scans.filter(([name])=>!selection||selection===name).flatMap(([name,slot,...hashes])=>{
  const manifest=JSON.parse(readFileSync(join(folder,name+'.json'),'utf8').replace(/^\uFEFF/,''))
  return ['diff','nor_gl','rough'].map((suffix,i)=>{
    const file=name+'_'+suffix+'_8k.jpg'
    const entry=manifest[['Diffuse','nor_gl','Rough'][i]]['8k'].jpg
    assert.equal(entry.url,'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/8k/'+name+'/'+file)
    const path=join(folder,file)
    assert.equal(statSync(path).size,entry.size)
    assert.equal(entry.md5,hashes[i])
    assert.equal(createHash('md5').update(readFileSync(path)).digest('hex'),entry.md5)
    assert.equal(dimensions(path),'8192,8192')
    return {path,output:'public/art/estate/orchard-bark-'+slot+'-'+suffix+'.webp',side:i===2?1024:2048}
  })
})

for(const {path,output,side} of images){
  run('ffmpeg',['-hide_banner','-loglevel','error','-threads','2','-filter_threads','2','-i',path,
    '-vf','scale='+side+':'+side+':flags=lanczos','-c:v','libwebp','-quality','96','-frames:v','1','-y',output])
  assert.equal(dimensions(output),side+','+side)
  console.log(output,side,statSync(output).size)
}
