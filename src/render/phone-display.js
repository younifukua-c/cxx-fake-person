import * as T from '/three/three.module.js'

// Two portrait pages on one strip. Only the phone's UV window scrolls.
// Both pictures are crops of existing non-story landscape / wildlife art.
function album(){
  const w=360,h=706
  const strip=document.createElement('canvas')
  strip.width=w;strip.height=2*h
  const ctx=strip.getContext('2d')
  ctx.fillStyle='#080c11';ctx.fillRect(0,0,w,h*2)
  const map=new T.CanvasTexture(strip)
  map.colorSpace=T.SRGBColorSpace
  map.repeat.y=.5
  map.anisotropy=4
  const source=new Image()
  source.onload=()=>{
    const cw=source.width/3,ch=source.height/2
    for(const [i,col] of [2,1].entries()){
      const y=i*h
      const photoH=h-116,crop=(ch-6)*w/photoH
      ctx.drawImage(source,(col+.5)*cw-crop/2,3,crop,ch-6,0,y+46,w,photoH)
      ctx.fillStyle='#e2e9f0'
      ctx.beginPath();ctx.moveTo(19,y+24);ctx.lineTo(28,y+16);ctx.lineTo(28,y+32);ctx.fill()
      for(let n=0;n<3;n++){
        ctx.beginPath();ctx.arc(w-44+n*10,y+24,2.5,0,2*Math.PI);ctx.fill()
      }
      for(let n=0;n<2;n++){
        ctx.fillStyle=n===i?'#fff':'#67717f'
        ctx.beginPath();ctx.arc(w/2-10+n*20,y+h-42,4,0,2*Math.PI);ctx.fill()
      }
      ctx.fillStyle='#ccd4df';ctx.fillRect(w*.34,y+h-14,w*.32,3)
    }
    map.needsUpdate=true
  }
  source.src='/art/seasons.webp'
  return map
}

// The original shattered handset has no powered pixels. Never infer a
// working display from a tap, a character's identity or a line of dialogue.
export function phoneDisplay(panel){
  const broken=panel.material
  let active
  return ({wake,page},display)=>{
    if(display!=='album'){
      panel.material=broken
      return
    }
    if(!active){
      active=broken.clone()
      active.clippingPlanes=broken.clippingPlanes
      active.map=null
      active.color.setHex(0x06090c)
      active.emissive.setHex(0xffffff)
      active.emissiveMap=album()
    }
    panel.material=active
    active.emissiveIntensity=wake*1.14
    active.emissiveMap.offset.y=.5*(1-page)
  }
}
