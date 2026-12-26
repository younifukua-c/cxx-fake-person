// Preserve the entire 8K atlas. The fragment shader selects the matching
// source rectangle per leaf. No stretching a crop into a larger master.
import {createHash} from 'node:crypto'
import {readFileSync,existsSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {sizeOf} from './estate-quality.mjs'
import assert from 'node:assert/strict'
const base='E:/temp/Pineveil/LivingEstate/OrchardLeaf/8/LeafSet009_8K-JPG_'
const files=['Color','NormalGL','Opacity'].map(id=>base+id+'.jpg')
const hashes=['43ba7415369c9ca1489461dd0bf29371cf23f972b2854139e0cb7b6cc47b84e6',
  '98c507993365e5028225fcb25c196d2723eac80767bdd6cfdf882e4c40c64b7b',
  'ea09e103ddc4864d438ac83b0f03b35a68aa715d772b6a4caf211c59a9d8dc22']
for(const [i,file] of files.entries()){
  const b=readFileSync(file)
  assert.deepEqual(sizeOf(b),[8192,8192])
  assert.equal(createHash('sha256').update(b).digest('hex'),hashes[i])
}
for(const [suffix,args] of [
  ['diff',['-i',files[0],'-threads','1','-i',files[2],'-filter_complex',
    '[0:v]format=rgb24[c];[1:v]format=gray[a];[c][a]alphamerge,format=yuva420p']],
  ['nor_gl',['-i',files[1]]]
]){
  const out='public/art/estate/detail/broadleaf-'+suffix+'.webp'
  if(!existsSync(out))execFileSync('ffmpeg',['-nostdin','-v','error','-threads','1','-filter_complex_threads','1',...args,
    '-frames:v','1','-c:v','libwebp','-quality','96','-compression_level','3','-n',out],{windowsHide:true})
  assert.deepEqual(sizeOf(readFileSync(out)),[8192,8192])
  console.log(out)
}
