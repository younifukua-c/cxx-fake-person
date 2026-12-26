// CMA 1961.383, CC0. Keep the photograph out of the source tree.
// The UVs on the carpet mesh restore the native aspect of the woven field.
import {createHash} from 'node:crypto'
import {createReadStream} from 'node:fs'
import {constants,copyFile} from 'node:fs/promises'
import {join} from 'node:path'
import {execFileSync} from 'node:child_process'
import assert from 'node:assert/strict'

const folder=process.argv[2]
assert.ok(folder,'node tools/estate-carpet.mjs <folder containing 1961.383_full.tif>')
const source=join(folder,'1961.383_full.tif')
const checksum=createHash('sha256')
for await(const chunk of createReadStream(source))checksum.update(chunk)
assert.equal(checksum.digest('hex'),'594bca3bc902b5ecbc88029fa232bb7cf9a3b71e1837add2b72e402574ff03c1')
const run=(name,args)=>execFileSync(name,args,{windowsHide:true,encoding:'utf8'}).trim()
function dimensions(file){
  return run('ffprobe',['-v','error','-select_streams','v:0','-show_entries','stream=width,height',
    '-of','csv=s=x:p=0',file])
}
assert.equal(dimensions(source),'9955x12495')
const target=join(folder,'rug-'+process.pid+'.webp')
run('ffmpeg',['-v','error','-nostdin','-n','-i',source,'-frames:v','1','-vf',
  'crop=8800:10904:540:704,scale=8192:8192:flags=lanczos','-c:v','libwebp','-compression_level','5','-quality','92',target])
assert.equal(dimensions(target),'8192x8192')
run('ffmpeg',['-v','error','-xerror','-i',target,'-f','null','-'])
await copyFile(target,'public/art/estate/detail/rug-diff.webp',constants.COPYFILE_EXCL)
