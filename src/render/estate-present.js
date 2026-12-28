// WebGL keeps its native colour, depth and MSAA buffers. The stage above it
// owns pointer input and small 2D drawings. Only a consumer needing pixels on
// one surface (photo, recording, inset or export) pays for a full copy.
const active=new WeakMap()
export const estateLayers=stage=>active.get(stage)
// The recording itself always uses the complete stage. While its screen
// is open, remember which pixels also exist on this frame's WebGL surface.
// Nothing here attaches another surface to the page or defers a canvas draw.
const composed=new WeakMap()
export function monitorComposed(stage,on){
  if(on)composed.set(stage,null)
  else composed.delete(stage)
}
export function takeComposedFrame(stage){
  const frame=composed.get(stage)
  if(frame)composed.set(stage,null)
  return frame
}
// Clock and steam are drawn by the world, before the carried-object pass.
// Keep their union in stage pixels, even if that last pass draws nothing.
export function inkBounds(c,x,y,w,h){
  const entry=active.get(c.canvas)??composed.get(c.canvas)
  if(!entry)return
  const {a,b,c:k,d,e,f}=c.getTransform()
  const u=a*x+k*y+e,v=b*x+d*y+f
  const rx=Math.abs(a*w)+Math.abs(k*h)+16,ry=Math.abs(b*w)+Math.abs(d*h)+16
  const [l,t,r,bottom]=entry.ink??[c.canvas.width,c.canvas.height,0,0]
  const left=Math.max(0,Math.floor(u-rx)),top=Math.max(0,Math.floor(v-ry))
  const right=Math.min(c.canvas.width,Math.ceil(u+rx)),end=Math.min(c.canvas.height,Math.ceil(v+ry))
  if(left<right&&top<end)entry.ink=[Math.min(l,left),Math.min(t,top),Math.max(r,right),Math.max(bottom,end)]
}
export function finishOverlay(stage){
  const entry=active.get(stage)??composed.get(stage)
  if(!entry)return
  entry.empty=!entry.ink
  entry.crop=entry.ink
}
function detach(stage){
  const entry=active.get(stage)
  if(!entry)return
  entry.scene.remove()
  entry.veil?.remove()
  active.delete(stage)
}
export function releaseEstate(stage){
  detach(stage)
  takeComposedFrame(stage)
}

// A shutter and a recording still read the fully composed stage. The LCD
// can reproduce this frame's floor lamp from the same frozen beam parameters.
export function retainBeam(stage,paint){
  const frame=composed.get(stage)
  if(frame)frame.beam=paint
}

export function presentEstate(c,scene,main,flat=false,lamp=false){
  const stage=c.canvas
  const native=main&&!flat&&stage.isConnected&&stage.id==='stage'&&stage.width===7680&&stage.height===4320&&
    c.getContextAttributes?.().alpha
  const direct=native&&!lamp&&!stage.dataset.capture
  if(main&&composed.has(stage)){
    const capture=stage.dataset.capture
    const reuse=native&&(capture==='camera'||lamp&&!capture)
    composed.set(stage,reuse?{scene,composed:true}:null)
  }
  c.save()
  c.resetTransform()
  if(direct){
    let entry=active.get(stage)
    if(entry?.scene!==scene){
      detach(stage)
      scene.classList.add('estateSurface')
      scene.setAttribute('aria-hidden','true')
      stage.before(scene)
      entry={scene}
      active.set(stage,entry)
    }
    c.clearRect(0,0,stage.width,stage.height)
    entry.ink=entry.crop=null
    entry.empty=false
  }else{
    if(main)detach(stage)
    c.globalCompositeOperation='copy'
    c.drawImage(scene,0,0)
  }
  c.restore()
}

// Keep the original sight samples and the same world transform. Let the
// compositor expand this soft alpha field once, rather than rasterizing a
// screen-sized copy of it on every frame. No game surface is rescaled.
export function presentSight(c,mask,width,height){
  const stage=c.canvas,entry=active.get(stage)
  if(!entry){
    const frame=composed.get(stage)
    if(frame){
      const {a,d,e,f}=c.getTransform()
      frame.veil=mask
      frame.rect=[e,f,a*width,d*height]
    }
    return false
  }
  if(entry.veil!==mask){
    entry.veil?.remove()
    entry.veil=mask
    mask.classList.add('estateSurface')
    mask.setAttribute('aria-hidden','true')
    stage.after(mask)
  }
  const {a,d,e,f}=c.getTransform()
  const bounds=[100*e/stage.width,100*f/stage.height,100*a*width/stage.width,100*d*height/stage.height]
  const key=bounds.join()
  if(entry.key!==key){
    entry.key=key
    entry.rect=[e,f,a*width,d*height]
    const [left,top,w,h]=bounds.map(v=>v+'%')
    Object.assign(mask.style,{left,top,width:w,height:h})
  }
  return true
}

export function clearSight(stage){
  const entry=active.get(stage)
  if(entry?.veil){
    entry.veil.remove()
    delete entry.veil
    delete entry.key
    delete entry.rect
  }
}
