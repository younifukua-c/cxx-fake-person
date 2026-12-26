// Poly Haven, Old Planks 02 (CC0). The estate already uses this scan.
// https://polyhaven.com/a/old_planks_02   https://polyhaven.com/license
// Source URLs and 2000 mm footprint: docs/visual-8k-sources.json.
// Keep one continuous board in original pixels, without the adjacent
// joints. Colour, OpenGL normal and roughness share exactly the same cut.
import {readFileSync,existsSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {fileURLToPath} from 'node:url'
import {execFileSync} from 'node:child_process'
import assert from 'node:assert/strict'

const originals='E:/temp/Pineveil/VisualSystem/Sources/8k'
const maps={
  diff:'a22752a685e5d21fc77d6db709eb39d82fa812cd4ee788ac61c75cd84ac5349a',
  nor_gl:'0ff0e07dc892b7b9c899756f3adc3a83cdf627e28f2cdaaf28ee4c4a5dc34fc7',
  rough:'c0e6abb50c3140e986d97a0cec748c94fbf0eeb8c8d6015709e025cf42d01ae4'
}
const opts={cwd:originals,windowsHide:true,env:{...process.env,TMP:originals,TEMP:originals,FFREPORT:''}}
delete opts.env.FFREPORT
function dimensions(path){
  return execFileSync('ffprobe',['-v','error','-select_streams','v:0','-show_entries','stream=width,height',
    '-of','csv=p=0',path],opts).toString().trim()
}
for(const [slot,expected] of Object.entries(maps)){
  const path=originals+'/old_planks_02_'+slot+'_8k.jpg'
  assert.equal(createHash('sha256').update(readFileSync(path)).digest('hex'),expected)
  assert.equal(dimensions(path),'8192,8192')
  const file=fileURLToPath(new URL('../public/art/estate/casement-'+slot+'.webp',import.meta.url))
  if(!existsSync(file))execFileSync('ffmpeg',['-v','error','-n','-threads','2','-i',path,
    '-vf','crop=896:8192:2696:0','-frames:v','1','-c:v','libwebp','-quality','91','-compression_level','5',file],opts)
  assert.equal(dimensions(file),'896,8192')
  console.log(slot,dimensions(file),readFileSync(file).length)
}
