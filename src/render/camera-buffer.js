// Only for the opaque, sRGB plan view. Resolve the displayed RGBA8 colour
// buffer once on the GPU, never re-render the scene for an exposure.
function target(gl,w,h){
  const buffer=gl.createFramebuffer(),colour=gl.createRenderbuffer()
  const free=()=>{
    gl.deleteFramebuffer(buffer)
    gl.deleteRenderbuffer(colour)
  }
  const old=gl.getParameter(gl.RENDERBUFFER_BINDING)
  try{
    if(!buffer||!colour)throw Error('Camera buffer unavailable')
    gl.bindRenderbuffer(gl.RENDERBUFFER,colour)
    gl.renderbufferStorage(gl.RENDERBUFFER,gl.RGBA8,w,h)
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,buffer)
    gl.framebufferRenderbuffer(gl.DRAW_FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.RENDERBUFFER,colour)
    if(gl.checkFramebufferStatus(gl.DRAW_FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('Camera buffer incomplete')
    return {buffer,free,w,h}
  }catch(e){
    free()
    throw e
  }finally{
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,null)
    gl.bindRenderbuffer(gl.RENDERBUFFER,old)
  }
}

function ready(gl){
  return !gl.isContextLost()&&!gl.isEnabled(gl.SCISSOR_TEST)&&
    !gl.getParameter(gl.DRAW_FRAMEBUFFER_BINDING)&&!gl.getParameter(gl.READ_FRAMEBUFFER_BINDING)&&
    !gl.getParameter(gl.PIXEL_PACK_BUFFER_BINDING)&&!gl.getParameter(gl.PACK_ROW_LENGTH)&&
    !gl.getParameter(gl.PACK_SKIP_PIXELS)&&!gl.getParameter(gl.PACK_SKIP_ROWS)
}

function read(gl,from,image){
  gl.bindFramebuffer(gl.READ_FRAMEBUFFER,from.buffer)
  try{
    gl.readPixels(0,0,from.w,from.h,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(image.data.buffer))
  }finally{gl.bindFramebuffer(gl.READ_FRAMEBUFFER,null)}
}

export function cameraBuffer(scene){
  const gl=scene.getContext?.('webgl2')
  if(!gl||!ready(gl)||gl.drawingBufferColorSpace!=='srgb')return
  const w=gl.drawingBufferWidth,h=gl.drawingBufferHeight
  if(scene.width!==w||scene.height!==h||!gl.getContextAttributes()?.alpha)return
  const original=target(gl,w,h)
  let small,image
  function retain(){
    if(!ready(gl)||gl.drawingBufferWidth!==w||gl.drawingBufferHeight!==h||!gl.isFramebuffer(original.buffer))return false
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,original.buffer)
    try{
      gl.blitFramebuffer(0,0,w,h,0,0,w,h,gl.COLOR_BUFFER_BIT,gl.NEAREST)
    }finally{gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,null)}
    return true
  }
  function preview(ctx){
    const {width,height}=ctx.canvas
    if(small?.w!==width||small.h!==height){
      small?.free()
      small=target(gl,width,height)
      image=ctx.createImageData(width,height)
    }
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER,original.buffer)
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,small.buffer)
    try{
      // Flip on the GPU when scaling into the existing physical LCD.
      gl.blitFramebuffer(0,0,w,h,0,height,width,0,gl.COLOR_BUFFER_BIT,gl.LINEAR)
    }finally{gl.bindFramebuffer(gl.FRAMEBUFFER,null)}
    read(gl,small,image)
    ctx.putImageData(image,0,0)
  }
  function expose(ctx,empty){
    if(!ready(gl)||!gl.isFramebuffer(original.buffer))return false
    const output=empty?ctx:new OffscreenCanvas(w,h).getContext('2d')
    const pixels=output.createImageData(w,h)
    read(gl,original,pixels)
    if(gl.isContextLost())return false
    // A shutter press reads the original, never the viewfinder. WebGL's
    // bottom row is first. The colour pass has an opaque sky background.
    const data=pixels.data,stride=w*4,row=new Uint8ClampedArray(stride)
    for(let top=0,bottom=data.length-stride;top<bottom;top+=stride,bottom-=stride){
      row.set(data.subarray(top,top+stride))
      data.copyWithin(top,bottom,bottom+stride)
      data.set(row,bottom)
    }
    output.putImageData(pixels,0,0)
    if(!empty)ctx.drawImage(output.canvas,0,0)
    return true
  }
  return {scene,displayWidth:w,displayHeight:h,retain,preview,expose,
    close(){small?.free();original.free()}}
}
