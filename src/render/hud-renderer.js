import * as T from '/three/three.module.js'

// The menu and the handheld camera never draw at the same time. Retain
// the small transparent drawing surface, not either scene or its meshes.
let released
export function releaseHud(renderer){
  renderer.renderLists.dispose()
  renderer.resetState()
  renderer.domElement.remove()
  released=renderer
}

export function hudRenderer(canvas){
  const renderer=released
  released=null
  if(renderer&&!renderer.getContext().isContextLost()){
    const surface=renderer.domElement
    surface.className=canvas.className
    surface.hidden=false
    canvas.replaceWith(surface)
    return renderer
  }
  renderer?.dispose()
  return new T.WebGLRenderer({alpha:true,antialias:true,canvas,powerPreference:'high-performance'})
}
