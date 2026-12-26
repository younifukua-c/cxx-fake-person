// Convert the verified 8192 px Poly Haven masters to the real-time set.
// Channel data stays linear. Only the albedo is marked sRGB by surface().
import {execFileSync} from 'node:child_process'
import {readFileSync,statSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {join} from 'node:path'
import assert from 'node:assert/strict'

const source=process.argv[2]??'E:/temp/Pineveil/LivingEstate/Sources/Pine'
const run=(exe,args)=>execFileSync(exe,args,{encoding:'utf8',windowsHide:true}).trim()
const images=['diff','nor_gl','rough'].map(channel=>{
  const path=join(source,'pine_bark_'+channel+'_8k.jpg')
  const meta=JSON.parse(readFileSync(path+'.json','utf8').replace(/^\uFEFF/,''))
  assert.equal(new URL(meta.url).hostname,'dl.polyhaven.org')
  assert.equal(statSync(path).size,meta.size)
  assert.equal(createHash('md5').update(readFileSync(path)).digest('hex'),meta.md5)
  const size=run('ffprobe',['-loglevel','error','-select_streams','v:0','-show_entries','stream=width,height','-of','csv=p=0',path])
  assert.equal(size,'8192,8192')
  return {channel,path}
})
for(const {channel,path} of images){
  const out='public/art/estate/white-pine-'+channel+'.webp'
  run('ffmpeg',['-hide_banner','-loglevel','error','-threads','2','-filter_threads','2','-i',path,
    '-vf','scale=2048:2048:flags=lanczos','-c:v','libwebp','-quality','96','-frames:v','1','-y',out])
  console.log(out,statSync(out).size)
}
