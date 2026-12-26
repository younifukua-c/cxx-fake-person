// CC0 https://polyhaven.com/a/food_pears_asian_01 . The reference scan
// is a round Asian pear. Keep only a patch of skin for the Bartlett.
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {createHash} from 'node:crypto'
import {execFileSync} from 'node:child_process'
import assert from 'node:assert/strict'

const dir=process.argv[2]??'E:/temp/Pineveil/LivingEstate/Pomes'
const spec=JSON.parse(readFileSync(join(dir,'food_pears_asian_01.json'),'utf8').replace(/^\uFEFF/,''))
const name='food_pears_asian_01_diff_8k.jpg'
const file=join(dir,'master-'+name)
const meta=spec.gltf['8k'].gltf.include['textures/'+name]
const bytes=readFileSync(file)
assert.equal(new URL(meta.url).hostname,'dl.polyhaven.org')
assert.equal(bytes.length,meta.size)
assert.equal(createHash('md5').update(bytes).digest('hex'),meta.md5)
const size=execFileSync('ffprobe',['-v','error','-show_entries','stream=width,height',
  '-of','csv=p=0',file],{windowsHide:true,encoding:'utf8'}).trim()
assert.equal(size,'8192,8192')
// Right-hand peel island, clear of the stems, torn skin and atlas seams.
execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-threads','2','-filter_threads','2','-i',file,
  '-vf','crop=1792:1792:5760:3584,scale=1024:1024:flags=lanczos','-c:v','libwebp','-quality','97',
  '-frames:v','1','-y','public/art/estate/pome-pear-diff.webp'],{windowsHide:true})
