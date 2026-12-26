// Extract three broadleaves from the CC0 ambientCG LeafSet009 atlas.
// https://ambientcg.com/view?id=LeafSet009 • technique listed as Approximation.
// Keep the stem at the bottom and the tip at the top. No synthetic detail.
import {execFileSync} from 'node:child_process'
import {readFileSync,statSync} from 'node:fs'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'

const base='E:/temp/Pineveil/LivingEstate/OrchardLeaf'
const draft=process.argv.includes('--draft')
const fine=process.argv.includes('--fine')
const forest=process.argv.includes('--forest')
const crops=forest?[[16,30,310,448],[354,24,314,472],[14,562,318,400]]:
  [[694,44,300,448],[370,538,272,428],[692,546,306,432]]
const source=(n,channel)=>base+'/'+n+'/LeafSet009_'+n+'K-JPG_'+channel+'.jpg'
const call=(exe,args)=>execFileSync(exe,args,{encoding:'utf8',windowsHide:true}).trim()
function dimensions(path){
  return call('ffprobe.exe',['-v','error','-select_streams','v:0','-show_entries','stream=width,height','-of','csv=s=x:p=0',path])
}
for(const [map,n,channels,w] of fine?[['veins',8,['NormalGL'],768]]:[
  ['diff',draft?1:8,['Color','Opacity'],draft?192:768],
  ['nor_gl',draft?1:2,['NormalGL'],draft?192:384]
]){
  const paths=channels.map(channel=>source(n,channel))
  for(const path of paths)assert.equal(dimensions(path),n*1024+'x'+n*1024)
  const output='public/art/estate/'+(forest?'woodland':'orchard')+'-leaf-'+map+'.webp'
  const merge=channels.length===2?'[0:v]format=rgb24[rgb];[1:v]format=gray[alpha];[rgb][alpha]alphamerge,':''
  const split=merge+'split=3[a][b][c];'
  const filter=split+crops.map(([x,y,width,height],i)=>
    '['+'abc'[i]+']crop='+width*n+':'+height*n+':'+x*n+':'+y*n+
    ',scale='+w+':'+2*w+':flags=lanczos[p'+i+'];'
  ).join('')+'[p0][p1][p2]hstack=inputs=3,format=rgba'
  const pixels=execFileSync('ffmpeg.exe',['-loglevel','error','-filter_complex_threads','1',...paths.flatMap(p=>['-threads','1','-i',p]),
    '-filter_complex',filter,'-frames:v','1','-f','rawvideo','-'],{windowsHide:true,maxBuffer:32e6})
  assert.equal(pixels.length,w*w*24)
  if(channels.length===2)bleed(pixels,3*w,2*w)
  execFileSync('ffmpeg.exe',['-loglevel','error','-threads','1','-f','rawvideo','-pix_fmt','rgba','-s',w*3+'x'+2*w,'-i','-',
    '-frames:v','1','-c:v','libwebp','-lossless','1','-y',output],{input:pixels,windowsHide:true})
  assert.equal(dimensions(output),w*3+'x'+2*w)
  console.log(output,statSync(output).size,createHash('sha256').update(readFileSync(output)).digest('hex'))
}

// Copy nearest interior texels into the transparent margin to avoid dark
// mip fringes. Preserve a 1/255 alpha floor there for WebP encoders.
function bleed(data,w,h){
  const dist=new Uint8Array(w*h)
  for(let i=0;i<dist.length;i++)if(data[i*4+3]>=180)dist[i]=1
  for(let ring=1;ring<=8;ring++)for(let i=w+1;i<dist.length-w-1;i++){
    if(dist[i])continue
    const j=dist[i-w]===ring?i-w:dist[i+w]===ring?i+w:dist[i-1]===ring?i-1:dist[i+1]===ring?i+1:-1
    if(j<0)continue
    dist[i]=ring+1
    data.copy(data,4*i,4*j,4*j+3)
    data[4*i+3]=Math.max(1,data[4*i+3])
  }
}
