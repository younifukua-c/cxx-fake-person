// Read small, fixed regions of the raw Dusk viewport. This detects the grey
// fallback seen on a cold DDC. It does not score artistry or change any PNG.
import {execFileSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'

const regions={
  floor:[2700,3460,320,144],
  tabletop:[3100,72,170,90],
  shingles:[5960,1570,192,144]
}

export function statistics(rgb){
  let red=0,green=0,blue=0,luma=0,squared=0
  const n=rgb.length/3
  for(let i=0;i<rgb.length;i+=3){
    const r=rgb[i],g=rgb[i+1],b=rgb[i+2]
    red+=r
    green+=g
    blue+=b
    const y=.2126*r+.7152*g+.0722*b
    luma+=y
    squared+=y*y
  }
  const round=x=>Math.round(x*100)/100
  return {rgb:[red,green,blue].map(x=>round(x/n)),contrast:round(Math.sqrt(Math.max(0,squared/n-(luma/n)**2)))}
}

export function sampleSurfaces(file){
  const path=file instanceof URL?fileURLToPath(file):file
  const samples={}
  for(const [key,[x,y,width,height]] of Object.entries(regions)){
    const rgb=execFileSync('ffmpeg',['-v','error','-threads','1','-filter_threads','1','-i',path,
      '-vf',`crop=${width}:${height}:${x}:${y}`,'-frames:v','1','-pix_fmt','rgb24','-f','rawvideo','-'],
      {windowsHide:true})
    if(rgb.length!==width*height*3)throw Error('Unexpected RGB readback for '+key)
    samples[key]=statistics(rgb)
  }
  return samples
}

// Only for the fixed dusk camera. A neutral shader on wood loses its warm
// response to the key light. On the roof it loses both the lit tile edges
// and the variation between shingles. Never grade other light or weather here.
export function missingSurfaces(reference,actual){
  return Object.keys(regions).filter(key=>{
    const base=reference[key],candidate=actual[key]
    const warmth=({rgb:[red,,blue]})=>red-blue
    if(key==='shingles')return candidate.contrast<base.contrast*.7&&warmth(candidate)<0
    return warmth(candidate)<warmth(base)*.25
  })
}

// UE's ListTextures -CSV reports each texture's largest *resident* mip, not
// the sample chosen by an individual pixel. Keep both dimensions in the record.
export function textureSnapshots(log){
  const views={}
  let view
  for(const line of log.split(/\r?\n/)){
    const start=line.match(/Pineveil texture snapshot (daily|wide|well|gate)\b/)
    if(start)view=views[start[1]]={}
    if(line.includes('Pineveil texture snapshot end'))view=null
    if(!view||!line.includes('/Daily/Masters8K/'))continue
    const row=line.match(/(\d+),(\d+),\d+,[^,]*,(\d+),(\d+),(\d+),([^,]+),[^,]+,\/Game\/Pineveil\/Daily\/Masters8K\/(\w+_8k)\.\7,(YES|NO),/)
    if(!row)continue
    const [,mw,mh,w,h,kb,format,name,streaming]=row
    view[name]={max:[+mw,+mh],current:[+w,+h],kb:+kb,format,streaming:streaming==='YES'}
  }
  return views
}

// Record the adapter selected by the runtime, not the first enumerated GPU.
// Leave unavailable fields unset when reading older diagnostics.
export function runtimeDevice(log){
  const adapter=log.match(/LogD3D12RHI: Chosen D3D12 Adapter Id = (\d+)/)?.[1]
  const adapters=log.split('LogD3D12RHI: Found D3D12 adapter ')
  const selected=adapters.slice(1).find(block=>block.startsWith(adapter+':'))
  const dedicated=selected?.match(/Adapter has (\d+)MB of dedicated video memory/)?.[1]
  const cores=log.match(/LogInit: CPU Page size=\d+, Cores=(\d+)/)?.[1]
  return {
    engine:log.match(/LogInit: Engine Version: (.+)/)?.[1].trim(),
    cpu:log.match(/LogInit: OS: [^\r\n]+, CPU: (.+?), GPU:/)?.[1].trim(),
    engineCores:cores?Number(cores):undefined,
    rhi:log.match(/Creating (\w+) RHI with Max Feature Level (\w+)/)?.slice(1).join(' '),
    gpu:log.match(/LogRHI: +Name: (.+)/)?.[1].trim(),
    dedicatedMB:dedicated?Number(dedicated):undefined,
    driver:log.match(/LogRHI: +Driver Version: (\S+)/)?.[1]
  }
}
