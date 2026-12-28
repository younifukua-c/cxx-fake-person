import {W,H} from './lens.js'
import {releaseEstate} from './estate-present.js'

// Preserve the exact order of the soft floor, WebGL subject and lens edge.
// When only watching, the pointer canvas can keep the fixed edge between
// draws. A camera, export or a second use of the renderer needs one image.
const layers=new WeakMap()
export function releasePortrait(stage){
  const placed=layers.get(stage)
  if(!placed)return
  placed.subject.remove()
  placed.base.remove()
  placed.base.width=placed.base.height=1
  layers.delete(stage)
}

function edge(c){
  const vignette=c.createRadialGradient(W/2,H*.45,264,W/2,H*.45,1000)
  vignette.addColorStop(0,'rgba(9,8,8,0)');vignette.addColorStop(1,'rgba(0,4,7,.64)')
  c.fillStyle=vignette;c.fillRect(0,0,W,H)
}

function attach(c,subject){
  const stage=c.canvas
  const base=stage.ownerDocument.createElement('canvas')
  base.width=stage.width
  base.height=stage.height
  const floor=base.getContext('2d',{alpha:false})
  if(!floor)return
  for(const node of [base,subject]){
    node.classList.add('estateSurface')
    node.setAttribute('aria-hidden','true')
  }
  subject.classList.add('watchSurface')
  stage.before(base,subject)
  c.clearRect(0,0,W,H)
  edge(c)
  floor.setTransform(stage.width/W,0,0,stage.height/H,0,0)
  const placed={base,subject,floor}
  layers.set(stage,placed)
  return placed
}

export function presentPortrait(c,subject,shared,backdrop){
  const stage=c.canvas
  releaseEstate(stage)
  c.setTransform(stage.width/W,0,0,stage.height/H,0,0)
  const direct=!shared&&stage.id==='stage'&&stage.isConnected&&stage.dataset.sculpt&&
    !stage.dataset.capture&&!stage.dataset.finder&&stage.width===7680&&stage.height===4320&&
    subject.width===stage.width&&subject.height===stage.height&&c.getContextAttributes?.().alpha
  const placed=layers.get(stage)
  if(placed&&(!direct||placed.subject!==subject))releasePortrait(stage)
  if(direct){
    const view=layers.get(stage)??attach(c,subject)
    if(view){backdrop(view.floor);return}
  }
  backdrop(c)
  c.drawImage(subject,0,0,W,H)
  edge(c)
}
