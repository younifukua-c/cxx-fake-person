import * as T from '/three/three.module.js'
import {attach} from './camera-hardware.js'

// Ink and recessed marks only. All edges, dial teeth and bezels underneath
// are physical; no reflections are painted into these atlases.
export function inscription(parent,w,h,x,y,z,draw,samples=30){
  const c=document.createElement('canvas')
  const density=Math.min(samples,1536/Math.max(w,h))
  c.width=Math.ceil(w*density);c.height=Math.ceil(h*density)
  const pen=c.getContext('2d')
  pen.scale(c.width/w,c.height/h)
  pen.translate(w/2,h/2)
  pen.textAlign='center'
  pen.textBaseline='middle'
  pen.fillStyle='#efe6cd'
  draw(pen)
  const map=new T.CanvasTexture(c)
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=4
  const finish=new T.MeshBasicMaterial({map,transparent:true,depthWrite:false})
  return attach(parent,new T.PlaneGeometry(w,h),finish,x,y,z)
}

export function makersMark(parent,z){
  inscription(parent,51,11,1.5,31,z,pen=>{
    pen.fillStyle='#ffefd0'
    pen.font='bold 6.8px Georgia,serif'
    pen.fillText('PINEVEIL',5.9,.4)
    pen.fillStyle='#24201d'
    pen.fillText('PINEVEIL',5.9,.13)
    pen.translate(-1.5,0)
    pen.strokeStyle='#302720';pen.lineWidth=.52
    pen.beginPath()
    pen.arc(-17,0,4.17,0,2*Math.PI)
    pen.moveTo(-17,-3.55);pen.lineTo(-17,3.38)
    for(const side of [-1,1])for(let i=0;i<3;i++){
      pen.moveTo(-17,-3.16+i*1.53)
      pen.lineTo(-17+side*(1.34+.64*i),-1.13+i*1.6)
    }
    pen.stroke()
  })
}

export function dialScale(parent,r,z,values){
  const d=r*2
  inscription(parent,d,d,0,0,z,pen=>{
    pen.font='bold 2.25px Arial'
    for(const [i,value] of values.entries()){
      pen.fillStyle=!i?'#fa713f':'#f1e9d8'
      pen.fillText(value,0,2.27-r)
      pen.fillRect(-.17,-r+.19,.34,.76)
      pen.rotate(2*Math.PI/values.length)
    }
  })
}

export function lensScale(parent,z){
  inscription(parent,61,61,0,0,z,pen=>{
    const text=(str,r,step)=>{
      pen.save()
      pen.rotate(-step*(str.length-1)/2)
      for(const ch of str){
        pen.fillText(ch,0,-r)
        pen.rotate(step)
      }
      pen.restore()
    }
    pen.font='bold 2.8px Arial'
    text('P I N E V E I L   ·   1 : 2 . 8',26.6,.064)
    pen.fillStyle='#d6ab72'
    text('35 mm    MC    Ø 46',-26.6,-.085)
    for(const x of [-26.5,26.5]){
      pen.beginPath()
      pen.arc(x,0,.82,0,2*Math.PI)
      pen.fill()
    }
  })
}

// Soft ambient contact at a circular seat. Kept in the plane of the base
// so the dark edge does not follow the camera around the protruding lens.
export function seatShadow(parent,x,y,z,r,fade=4){
  const size=r+fade
  inscription(parent,2*size,2*size,x,y,z,pen=>{
    const edge=pen.createRadialGradient(0,0,r-.7,0,0,size)
    edge.addColorStop(0,'#080704e6')
    edge.addColorStop(.24,'#120d0866')
    edge.addColorStop(1,'#140d0400')
    pen.fillStyle=edge
    pen.fillRect(-size,-size,size*2,size*2)
  },3)
}
