import * as T from '/three/three.module.js'

// A still for the dossier only. Borrow the loaded actor for one synchronous
// pass, with a separate lens. Never turn the world actor to face a camera.
export function portraitPass(renderer){
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(24,1,5,2500)
  const light=new T.DirectionalLight(0xffe4bd,2.65)
  const edge=new T.DirectionalLight(0xffc886,2.8)
  const fill=new T.DirectionalLight(0xc6dfff,.8)
  light.position.set(3,4,4)
  edge.position.set(-3,2,-3)
  fill.position.set(-3,1,2)
  scene.add(light,edge,fill,new T.HemisphereLight(0xfff1de,0xa48675,1.12))
  return (root,center,span,angle=.13)=>{
    const old=root.parent,order=old?.children.indexOf(root)
    const size=396
    const viewport=renderer.getViewport(new T.Vector4())
    const stored=renderer.getSize(new T.Vector2())
    const resized=renderer.domElement.width<size||renderer.domElement.height<size
    const canvas=document.createElement('canvas')
    canvas.width=canvas.height=size
    const out=canvas.getContext('2d')
    const range=span/(2*Math.tan(Math.PI/15))
    camera.position.set(Math.sin(angle)*range,range*.075+center,Math.cos(angle)*range)
    camera.lookAt(0,center,0)
    try{
      scene.add(root)
      const surface=renderer.domElement
      if(resized)renderer.setSize(size,size,false)
      renderer.setViewport(0,0,size,size)
      renderer.render(scene,camera)
      out.drawImage(surface,0,surface.height-size,size,size,0,0,size,size)
    }finally{
      if(resized)renderer.setSize(stored.x,stored.y,false)
      renderer.setViewport(viewport)
      scene.remove(root)
      if(old){
        old.add(root)
        old.children.splice(order,0,old.children.pop())
      }
    }
    return canvas
  }
}
