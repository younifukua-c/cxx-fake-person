import {estateLayers,releaseEstate,monitorComposed,takeComposedFrame} from './estate-present.js'
import {cameraBuffer} from './camera-buffer.js'

// The default WebGL back buffer expires after presentation. Retain exactly
// the last displayed scene until the next draw, including LCD-skipped frames.
// Recording still needs the composed stage throughout captureStream.
export function cameraFinder(stage,Frame=globalThis.VideoFrame){
  let fast=typeof Frame==='function',buffer=true,held,layers
  function release(){
    held?.close()
    held=layers=undefined
  }
  function sync(open,recording){
    if(open)stage.dataset.finder='open'
    else delete stage.dataset.finder
    if(!open||recording)release()
    const capture=stage.dataset.capture
    monitorComposed(stage,open&&buffer&&(!capture||capture==='camera'))
    if(capture&&capture!=='camera')return
    if(recording||open&&!fast)stage.dataset.capture='camera'
    else if(capture)delete stage.dataset.capture
  }
  function compose(entry,source){
    const ctx=stage.getContext('2d')
    ctx.save()
    try{
      ctx.resetTransform()
      ctx.globalCompositeOperation=entry.empty?'copy':'destination-over'
      if(source.expose){
        if(!source.expose(ctx,entry.empty))return false
      }else ctx.drawImage(source,0,0)
      if(entry.veil){
        ctx.globalCompositeOperation='source-over'
        ctx.drawImage(entry.veil,...entry.rect)
      }
    }finally{ctx.restore()}
    releaseEstate(stage)
    release()
    return true
  }
  function hold(){
    const entry=estateLayers(stage)??takeComposedFrame(stage)
    // The stage has the final colour of every pixel, including the lamp,
    // carried items and footprints. Use it directly for unbounded overlays.
    if(!entry||entry.composed&&(!entry.empty&&!entry.crop||!buffer))return release()
    if(held?.scene!==entry.scene)release()
    if(buffer)try{
      held??=cameraBuffer(entry.scene)
      if(held?.retain()){
        layers=entry
        return
      }
    }catch{/* Use the browser's native frame when a framebuffer cannot be allocated. */}
    release()
    if(entry.composed){
      monitorComposed(stage,false)
      return
    }
    buffer=false
    if(fast)try{
      held=new Frame(entry.scene,{timestamp:0})
      if(held.displayWidth===stage.width&&held.displayHeight===stage.height){
        layers=entry
        return
      }
    }catch{/* Some browsers expose VideoFrame but reject a WebGL source. */}
    // We are still inside the render callback. Copy before the buffer expires.
    fast=false
    compose(entry,entry.scene)
    sync(true,false)
  }
  function paint(lcd){
    const {width,height}=lcd.canvas
    if(!held)return lcd.drawImage(stage,0,0,width,height)
    if(held.preview){
      try{held.preview(lcd)}catch{
        if(layers.composed){
          release()
          monitorComposed(stage,false)
          return lcd.drawImage(stage,0,0,width,height)
        }
        buffer=false
        hold()
        return paint(lcd)
      }
    }else lcd.drawImage(held,0,0,width,height)
    const x=width/stage.width,y=height/stage.height
    const veil=()=>{
      const [left,top,w,h]=layers.rect
      lcd.drawImage(layers.veil,x*left,y*top,x*w,y*h)
    }
    // Crops of the composed stage already have sight and fill light. Replace that
    // rectangle after the mask. Direct views still use transparent ink.
    if(layers.composed&&layers.veil)veil()
    layers.beam?.(lcd)
    if(layers.crop){
      const [l,t,r,b]=layers.crop
      lcd.drawImage(stage,l,t,r-l,b-t,x*l,y*t,x*(r-l),y*(b-t))
    }else if(!layers.empty)lcd.drawImage(stage,0,0,width,height)
    if(!layers.composed&&layers.veil)veil()
  }
  function expose(){
    const entry=estateLayers(stage)
    if(!entry)return true
    if(entry!==layers||stage.width!==held.displayWidth||stage.height!==held.displayHeight)return false
    return compose(entry,held)
  }
  return {hold,paint,expose,release,sync}
}
