import {smooth} from '../core/gait.js'

// Wind up before reaching forward. Two-handed props use these weights on
// their common support, then solve both palms against the moved object.
export function throwStroke(p){
  const u=p.active?.started?p.phase/p.active.duration:0
  const wind=smooth(.04,.42,u)*(1-smooth(.42,.87,u))
  return {wind,release:smooth(.42,.94,u)}
}

// The belt and coat rack own the originals. Move those meshes into the
// grip for the throw, including the folded umbrella and the unlit torch.
export function heldTool(scene,models,{kind,id},yaw,point){
  if(!point)return
  if(kind==='axe'){
    const axe=scene.getObjectByName('Felling axe')
    if(!axe?.visible)return
    axe.position.copy(axe.parent.worldToLocal(point))
    axe.rotation.set(0,yaw-Math.PI/2,.71,'YXZ')
  }else if(kind==='gear'){
    const tool=models[id]
    if(!tool)return
    if(id==='umbrella'){
      tool.deploy(0,0)
      tool.frame.position.set(0,0,0)
    }
    tool.root.visible=true
    tool.root.position.copy(point)
    tool.root.rotation.set(id==='umbrella'?-.33:.44,yaw,0,'YXZ')
  }
}
