import {W,H} from './lens.js'

// Each strip is a person-free part of a location. Preserve its original
// scale so that the same inverse transform also locates evidence in it.
const strips={
  'gu-washroom':[[0,.31],[.795,1]],
  'gu-barn':[[0,.234],[.786,1]],
  'gu-hearth':[[0,.392]],
  'gu-dinner':[[0,.144],[.727,1]]
}
export function surroundings(img,place){
  const canvas=document.createElement('canvas')
  canvas.width=W;canvas.height=H
  const c=canvas.getContext('2d')
  const edges=strips[place]
  c.fillStyle='#181514';c.fillRect(0,0,W,H)
  for(const [a,b] of edges){
    const x=a*W,w=(b-a)*W
    const right=a>0
    c.save()
    c.filter='blur(1.3px) brightness(.71)'
    c.drawImage(img,a*img.width,0,(b-a)*img.width,img.height,x,0,w,H)
    c.restore()
    const fade=c.createLinearGradient(right?x+w*.33:x+w*.72,0,right?x:x+w,0)
    fade.addColorStop(0,'rgba(24,21,20,0)');fade.addColorStop(1,'#181514')
    c.fillStyle=fade;c.fillRect(x-1,0,w+2,H)
  }
  return {
    canvas,
    point(x,y){if(edges.some(([a,b])=>x>=a*W&&x<=b*W))return [x,y]}
  }
}
