// Read the saved video in decode order, including duplicate frames.
// Keep the raw evidence and collect candidates for manual close-up review.
import {execFileSync} from 'node:child_process'
import {readFileSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {doorLocal} from '../src/core/door-space.js'
import {onEstate} from '../src/core/property-space.js'
import {depth} from '../src/core/country-space.js'

for(const tag of process.argv.slice(2)){
  assert.match(tag,/^[a-z0-9-]+$/)
  const cwd='E:/temp/Pineveil/Farmstead/'+tag
  const count=JSON.parse(readFileSync(cwd+'/frames.json')).video.frames
  const raw=execFileSync('ffmpeg',['-loglevel','error','-threads','2','-i','house.mp4',
    '-vf','scale=160:90,format=gray,settb=1/25,setpts=N','-enc_time_base','1:1000','-fps_mode','passthrough','-f','rawvideo','pipe:1'],
    {cwd,windowsHide:true,maxBuffer:256*1024*1024})
  const pixels=160*90
  assert.equal(raw.length/pixels,count)
  const audit=[]
  for(let offset=0;offset<raw.length;offset+=pixels){
    let sum=0,delta=0,max=0
    for(let i=offset;i<offset+pixels;i++){
      sum+=raw[i]
      max=Math.max(max,raw[i])
      if(offset)delta+=Math.abs(raw[i]-raw[i-pixels])
    }
    audit.push({frame:offset/pixels,mean:sum/pixels,delta:delta/pixels,max})
  }
  const rows=JSON.parse(readFileSync(cwd+'/motion.json'))
  let jumps=0,blocked=0,closest=Infinity,pan=0
  for(const [i,r] of rows.entries()){
    if(i){
      const before=rows[i-1]
      const [a,b]=onEstate(before.zone,before.x,before.y)
      const [x,y]=onEstate(r.zone,r.x,r.y)
      if(Math.hypot(x-a,(y-b)/depth)>450*(r.t-before.t)+2)jumps++
      if(r.zone===before.zone&&r.front!==before.front)pan++
    }
    if(r.zone!=='yard')continue
    const [u,z]=doorLocal('yard','front',r.x,r.y)
    closest=Math.min(closest,Math.hypot(Math.abs(u)-127,z-207))
    if(Math.abs(u)<85&&z<204&&r.posts)blocked++
  }
  const summary={tag,count,checks:rows.length,closest,jumps,blocked,pan,
    blank:audit.filter(f=>f.max<28||f.mean>245).length,
    cuts:[...audit].sort((a,b)=>b.delta-a.delta).slice(0,6).map(f=>f.frame)}
  writeFileSync(cwd+'/audit.json',JSON.stringify({summary,audit}))
  console.log(summary)
}
