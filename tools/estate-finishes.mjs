// Offline conversion of the daily scene's six additional Poly Haven CC0 sets.
// Supply the folder of original JPGs as the first argument. Only final WebP
// textures are put in the game. The source files stay outside the project.
import {readFile} from 'node:fs/promises'
import {join} from 'node:path'
import {spawnSync} from 'node:child_process'
import assert from 'node:assert/strict'

const source=process.argv[2]||'E:/temp/Pineveil/MaterialMotion/Scans'
const scans={masonry:'rock_face_03',lime:'plastered_wall_02',forged:'metal_plate_02',
  siding:'weathered_brown_planks',bark:'bark_willow_02',hide:'leather_white'}
const files=[]
for(const [name,slug] of Object.entries(scans)){
  for(const channel of ['diff','nor_gl','rough']){
    const file=join(source,slug+'_'+channel+'_1k.jpg')
    const jpg=await readFile(file)
    assert.equal(jpg.readUInt16BE(0),0xffd8,file)
    assert.equal(jpg.readUInt16BE(jpg.length-2),0xffd9,file)
    files.push({file,out:'public/art/estate/'+name+'-'+channel+'.webp',channel})
  }
}
for(const {file,out,channel} of files){
  const result=spawnSync('ffmpeg',['-v','error','-nostdin','-y','-i',file,'-c:v','libwebp',
    '-quality',channel==='nor_gl'?'94':channel==='diff'?'91':'85',out],{encoding:'utf8'})
  assert.equal(result.status,0,result.stderr||file)
}
console.log(files.length+' material maps packaged')
