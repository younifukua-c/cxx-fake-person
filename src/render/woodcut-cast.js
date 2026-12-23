import {portraitFor} from './woodcut-portrait.js'
import {Group} from '/three/three.module.js'
import {actorRig} from './actor-rig.js'
import {projectBowl} from './actor-contacts.js'
import {silhouette} from './woodcut-puppet.js'

// One reusable print surface for the whole cast. Its alpha mask is the
// actor's actual pose, including the shape of carried items.
function layer(width,height){
  const canvas=document.createElement('canvas')
  canvas.width=width
  canvas.height=height
  return canvas.getContext('2d')
}

function grain(c){
  const tile=layer(163,163)
  const pixels=tile.createImageData(163,163)
  let seed=119
  for(let i=0;i<pixels.data.length;i+=4){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0
    const tone=seed>>30===1?255:0
    pixels.data.set([tone,tone*.89,tone*.71,(seed>>>21)%40],i)
  }
  tile.putImageData(pixels,0,0)
  return c.createPattern(tile.canvas,'repeat')
}

export function woodcutCast(faces){
  const cast=new Map(),body=layer(680,880),edge=layer(680,880)
  const paper=grain(body)
  let last=-1
  function frame(people){
    const t=people[0].elapsed
    const dt=last<0||t<last?.12:Math.min(t-last,.12)
    last=t
    for(const p of people){
      const id=p.profile.appearance.model
      let actor=cast.get(p.id)
      if(actor?.id!==id){
        actor={id,rig:actorRig(new Group(),id),portrait:portraitFor(faces,id)}
        cast.set(p.id,actor)
      }
      actor.rig.update(p,dt)
      projectBowl(p,actor.rig)
    }
  }
  function paint(c,p,h){
    const {rig,id,portrait}=cast.get(p.id)
    body.clearRect(0,0,680,880)
    body.save()
    body.translate(340,710);body.scale(.55,.55)
    silhouette(body,rig,id,p,portrait)
    body.restore()
    body.globalCompositeOperation='source-atop'
    body.fillStyle=paper;body.fillRect(0,0,680,880)
    body.globalCompositeOperation='source-over'
    const tint=color=>{
      edge.globalCompositeOperation='source-in'
      edge.fillStyle=color;edge.fillRect(0,0,680,880)
      edge.globalCompositeOperation='source-over'
    }
    edge.clearRect(0,0,680,880)
    edge.drawImage(body.canvas,0,0)
    tint('#071725')
    c.save()
    const scale=h/605
    c.translate(p.x,p.y);c.scale(scale,scale)
    c.save();c.transform(1,.02,.44,-.28,0,-5)
    c.globalAlpha*=.50
    c.drawImage(edge.canvas,-340,-710)
    c.restore()
    c.drawImage(edge.canvas,-336,-707)
    tint(p.x>1380?'#b0dcf3':'#ffdb90')
    c.drawImage(edge.canvas,-338,-711)
    c.drawImage(edge.canvas,-345,-715)
    c.drawImage(body.canvas,-340,-710)
    c.restore()
  }
  return {frame,paint}
}
