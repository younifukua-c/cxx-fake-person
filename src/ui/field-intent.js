import {W,H} from '../render/lens.js'
import {closeBodyScale,planBodyHit,planBodyHeight} from '../render/plan-body-hit.js'
import {yardLevel} from '../render/estate-grade.js'
import {planPoint,planLocal} from '../core/plan-angle.js'
import {depth} from '../core/country-space.js'
import {feet} from '../core/walk-plane.js'
import {seatedPosition} from '../core/seat-projection.js'
import {barnOffset} from '../core/barn-ladder.js'
import {nearbyPlants} from '../core/foot-plants.js'
import {flowerTip} from '../core/wildflowers.js'
import {plantById} from '../core/plant-index.js'
import {think} from '../core/reflection.js'
import {pocketActions} from './house-items.js'
import {actionGlyph} from './action-glyph.js'
import {toast} from './paper.js'
import {msg} from '../languages.js'

const up=Math.sqrt(1-depth*depth)
function ownPosition(p){
  if(p.seatContact?.asset)return seatedPosition(p)
  const [dx,h,dz]=barnOffset(p)
  return {x:p.x+dx,y:feet(p)+dz*depth-up*h,zone:p.zone,height:(p.height||220)*(p.seat?.61:1)}
}

function plantAt(s,p,x,y){
  let best=1,hit
  for(const item of nearbyPlants(s,x,y+14,130)){
    const {x:a,y:b,height:h,radius:r}=item
    if(Math.hypot(p.x-a,(p.y-b)/depth)>295)continue
    const tip=item.tip??item
    const dx=tip.x-a,dy=tip.y-b-h*up
    const u=Math.max(0,Math.min(1,((x-a)*dx+(y-b)*dy)/(dx*dx+dy*dy||1)))
    const d=((x-a-u*dx)/(r+8))**2+((y-b-u*dy)/10)**2
    if(d<best){hit=item;best=d}
  }
  return hit
}

// A pinned menu follows its subject. Hover only reads the available actions.
export function fieldIntent(run,room,actor,life,home,save){
  const p=actor.person
  document.getElementById('fieldIntent')?.remove()
  let root,anchor,touch,ownFocus
  function close(){
    root?.remove()
    root=anchor=ownFocus=null
  }
  function refresh(frame,blocked=false){
    if(!root)return
    if(blocked||p.active||!life.free()||life.work.valid()||life.menu.showing())return close()
    const pos=anchor??ownPosition(p),f=frame[pos.zone]
    if(!f||p.zone!==pos.zone)return close()
    const tip=anchor?.tip?flowerTip(run.life,plantById(anchor.id)):pos
    const [x,y]=ownFocus?planPoint(f,pos.x+ownFocus.dx,pos.y+ownFocus.dy,ownFocus.lift):
      planPoint(f,tip.x,tip.y,tip.height*up*(anchor?.tip?1:anchor?.56:.58))
    if(x<0||y<0||x>W||y>H)return close()
    const pad=anchor?18:110
    root.style.left=Math.max(pad,Math.min(W-pad,x))/W*100+'%'
    root.style.top=Math.max(38,Math.min(H-32,y))/H*100+'%'
    root.className=x>W-115?'edge':x<115?'west':''
  }
  function create(item){
    close()
    life.menu.close()
    root=document.createElement('div')
    root.id='fieldIntent'
    anchor=item
    document.getElementById('game').append(root)
  }
  function action(name,label,runAction){
    const button=document.createElement('button')
    button.type='button'
    button.dataset.intent=name
    button.innerHTML=actionGlyph('hand',name==='torch'?(run.life.gear.flashlight.on?'torchOff':'torchOn'):name)
    const text=document.createElement('span')
    text.textContent=label
    button.append(text)
    button.onclick=()=>{
      close()
      if(!p.active&&life.free()&&!life.work.valid())runAction()
    }
    root.append(button)
    return button
  }
  function onSelf(u,v){
    touch=null
    if(p.active||p.transfer||life.work.valid())return false
    const pos=ownPosition(p),f=room.frame()[p.zone]
    if(!f)return false
    if(!room.eyes&&f.scale>=closeBodyScale){
      const hit=planBodyHit(u,v)
      if(hit!==undefined){
        if(hit===p)touch=[u,v]
        return hit===p
      }
    }
    const [x,y]=planPoint(f,pos.x,pos.y)
    const h=(y-v)/(pos.height*up*f.scale)
    return h>.09&&h<1&&Math.abs(u-x)<(h>.8?23:35)*f.scale
  }
  function ownActions(action){
    pocketActions(run,actor,life,save,action)
    const torch=run.life?.gear?.flashlight
    if(torch?.held&&!p.houseCarry){
      action('torch',msg(torch.on?'house.torchOff':'house.torchOn'),()=>home.use('KeyF',false))
      action('dropTorch',msg('house.dropTorch'),()=>home.use('KeyF',true))
    }
    action('think',msg('field.think'),()=>{
      if(p.walking)actor.stop()
      actor.perform('look',1.1,()=>{
        const line=think(run,p)
        save()
        toast(line)
      },p.seat)
    })
    action('nature',msg('field.nature'),()=>life.command('nature'))
  }
  function self(){
    create(null)
    // At arm's length the torso may be off screen. Pin the menu to the
    // touched surface and keep it there while the camera or walker turns.
    if(touch){
      const pos=ownPosition(p),f=room.frame()[p.zone]
      const level=p.zone==='yard'?yardLevel:0
      const lift=((planBodyHeight(...touch)??level)-level)*up
      const [x,y]=planLocal(f,...touch,lift)
      ownFocus={dx:x-pos.x,dy:y-pos.y,lift}
    }
    ownActions(action)
    refresh(room.frame())
  }
  function plant(u,v){
    const f=room.frame().yard
    if(!f||p.zone!=='yard'||p.onLoft)return
    const [x,y]=planLocal(f,u,v)
    if(Math.abs(p.x-x)>400||Math.abs(p.y-y)>290)return
    return plantAt(run,p,x,y)
  }
  function context(u,v){
    close()
    if(p.active||p.transfer||!life.free()||life.work.valid())return
    if(onSelf(u,v))return self()
    const item=plant(u,v)
    if(!item)return
    create(item)
    const button=action('pull',msg('field.pull')+' · '+item.species,()=>home.approach(item))
    button.className='bud'
    button.dataset.plant=item.id
    refresh(room.frame())
  }
  return {onSelf,ownActions,self,plant,context,refresh,close,showing:()=>!!root}
}
