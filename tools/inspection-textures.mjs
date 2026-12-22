// Preserve the Epic downloads in UE Saved. Build only the live game maps.
import {execFileSync} from 'node:child_process'
import {existsSync,readFileSync} from 'node:fs'
import {resolve,basename,sep} from 'node:path'
import {ok,equal} from 'node:assert/strict'

const read=path=>JSON.parse(readFileSync(path,'utf8'))
const studies=resolve('E:/temp/Pineveil/SkinStudies')
const cast=read('Unreal/Saved/HouseholdReport.json')
for(const role of process.argv.length>2?process.argv.slice(2):['ranger']){
  ok(Object.hasOwn(cast,role))
  // Historical exports are read-only. All new render intermediates live on E.
  const root=existsSync(resolve(studies,role+'.json'))?studies:resolve('Unreal/Saved/SkinStudies')
  const {asset}=cast[role]
  const report=read(resolve(root,role+'.json'))
  equal(report.asset,asset)
  ok(report.ready)
  const {model}=read('src/stories/'+role+'.json').appearance
  const maps={color:'BASECOLOR',normal:'NORMAL',cavity:'CAVITY'}
  for(const [kind,label] of Object.entries(maps)){
    const file=report.files.find(f=>basename(f).toUpperCase()===label+'.PNG')
    ok(file,'Missing '+role+' '+kind)
    const source=resolve(root,role,file)
    ok(source.startsWith(resolve(root,role)+sep))
    const destination='public/art/inspect-'+model+'-'+kind+'.webp'
    const size=path=>execFileSync('ffprobe',['-v','error','-select_streams','v:0','-show_entries','stream=width,height','-of','csv=s=x:p=0',path],{encoding:'utf8'}).trim()
    // Some UE render-target outputs contain alignment bytes beyond IEND.
    // Decode only the PNG and re-encode exactly one clean game texture.
    const png=readFileSync(source),end=png.indexOf('IEND')
    ok(end>32&&end+8<=png.length)
    const width=png.readUInt32BE(16),height=png.readUInt32BE(20)
    const dimensions=width+'x'+height
    ok(['2048x2048','4096x4096','8192x8192'].includes(dimensions))
    const args=kind==='normal'?['-lossless','1','-compression_level','3']:['-quality','96']
    const pixels=execFileSync('ffmpeg',['-v','error','-i','pipe:0','-frames:v','1','-pix_fmt','rgb24','-f','rawvideo','pipe:1'],
      {input:png.subarray(0,end+8),maxBuffer:width*height*3+4096})
    equal(pixels.length,width*height*3)
    const srgb=Uint8ClampedArray.from({length:256},(_,n)=>n<=.0031308*255?n*12.92:255*(1.055*(n/255)**(1/2.4)-.055))
    for(let k=0;k<pixels.length;k+=3){
      if(kind==='color'){
        for(let c=0;c<3;c++)pixels[k+c]=srgb[pixels[k+c]]
      }else if(kind==='normal'){
        // The live BC5 surface has X and Y only. Reconstruct the positive Z.
        const x=pixels[k]/127.5-1,y=pixels[k+1]/127.5-1
        pixels[k+2]=Math.round(127.5*(1+Math.sqrt(Math.max(0,1-x*x-y*y))))
      }else{
        const value=Math.min(255,Math.round(pixels[k]*3.7))
        pixels[k]=pixels[k+1]=pixels[k+2]=value
      }
    }
    execFileSync('ffmpeg',['-v','error','-threads','2','-f','rawvideo','-s',dimensions,'-pix_fmt','rgb24','-i','pipe:0','-frames:v','1','-c:v','libwebp',...args,'-y',destination],{input:pixels})
    equal(size(destination),dimensions)
    console.log(role,kind,dimensions)
  }
}
