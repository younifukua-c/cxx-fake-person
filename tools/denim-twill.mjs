// Poly Haven, Denim Fabric 04 (CC0), https://polyhaven.com/a/denim_fabric_04
// Pack two linear channels from the official 8k JPGs. Keep original weave
// proportions and a single GPU texture. This is not a base colour atlas.
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {readFileSync,statSync} from 'node:fs'
import assert from 'node:assert/strict'

const base=process.argv[2]??'E:/temp/Pineveil/LivingEstate/FabricTwill/source'
const output='public/art/estate/denim-twill.webp'
const run=(command,args)=>execFileSync(command,args,{windowsHide:true,encoding:'utf8'}).trim()
function size(file){
  return run('ffprobe.exe',['-v','error','-show_entries','stream=width,height','-of','csv=s=x:p=0',file])
}
const args=[]
for(const [channel,checksum] of [
  ['nor_gl','d4f1aa9c31767faadfe0fa7b7f638fbe'],
  ['rough','a47d7a926f8a904610616ff6e6d728bf']
]){
  const file=base+'/denim_fabric_04_'+channel+'_8k.jpg'
  assert.equal(createHash('md5').update(readFileSync(file)).digest('hex'),checksum)
  assert.equal(size(file),'8193x8085')
  args.push('-threads','1','-i',file)
}
const resize='scale=1536:1516:flags=area:in_range=full:out_range=full'
run('ffmpeg.exe',['-loglevel','error','-filter_complex_threads','1',...args,
  '-filter_complex','[0:v]'+resize+',format=rgb24[normal];[1:v]'+resize+',format=gray[rough];'+
    '[normal][rough]alphamerge,format=rgba','-frames:v','1','-c:v','libwebp','-lossless','1','-y',output])
assert.equal(size(output),'1536x1516')
console.log(output,statSync(output).size,createHash('sha256').update(readFileSync(output)).digest('hex'))
