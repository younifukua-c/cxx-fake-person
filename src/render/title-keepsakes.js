import * as T from '/three/three.module.js'
import {makeJournal} from './title-journal.js'
import {makeGears} from './title-gears.js'
import {makeKey} from './title-key.js'
import {makePack} from './title-pack.js'
import {makeHouse} from './title-house.js'
import {releaseHud} from './hud-renderer.js'

const build={continue:makeKey,new:makeHouse,survival:makePack,book:makeJournal,settings:makeGears}
const pitch=128
// Render only the strip occupied by the props, on demand. The HTML buttons
// own focus and input, even if the graphics context cannot be created.
export function createKeepsakes(renderer,items,ready){
  const canvas=renderer.domElement
  const resize=()=>{
    if(disposed||!shown||!canvas.clientHeight)return
    const limit=Math.min(1536,Math.floor(renderer.capabilities.maxTextureSize/items.length))
    const edge=Math.min(limit,Math.max(256,Math.ceil(canvas.clientWidth*devicePixelRatio*1.5)))
    if(canvas.width!==edge||canvas.height!==edge*items.length)renderer.setSize(edge,edge*items.length,false)
    animate()
  }
  const observer=new ResizeObserver(resize)
  observer.observe(canvas)
  const half=items.length*pitch/2
  const camera=new T.OrthographicCamera(-pitch/2,pitch/2,half,-half,1,700)
  camera.position.z=340
  const scene=new T.Scene()
  const light=(x,y,z,col,k)=>{
    const lamp=new T.DirectionalLight(col,k)
    lamp.position.set(x,y,z)
    scene.add(lamp)
  }
  scene.add(new T.HemisphereLight(0xe1f2ff,0x7a664d,1.48))
  light(-4,7,5,0xffddae,2.83)
  light(4,4,-3,0xacdcff,3.82)
  light(5,-3,2,0xfbb974,.84)
  const still=matchMedia('(prefers-reduced-motion: reduce)')
  let frame=0,last=0,active='',disposed=false,shown=false,prepared=false
  let responsiveUntil=0
  let tx=0,ty=0,held=false
  const animate=()=>{
    if(!frame&&shown&&prepared&&!disposed)frame=requestAnimationFrame(draw)
  }
  function respond(){
    responsiveUntil=performance.now()+240
    animate()
  }
  let firstFrame=true
  function restore(){firstFrame=true;animate()}
  canvas.addEventListener('webglcontextrestored',restore)
  const slots=items.map((id,i)=>{
    const parent=new T.Group()
    scene.add(parent)
    return {id,parent,move:build[id](parent),value:0,rx:0,ry:0,pressure:0}
  })
  // The matching shelf remains visible during parallel shader compilation.
  // Keep the materials alive until Three has finished polling the programs,
  // even if the player starts a game before the first animated frame.
  renderer.compileAsync(scene,camera).catch(error=>console.warn('Title shader warmup',error)).then(()=>{
    prepared=true
    if(disposed)freeModels()
    else respond()
  })
  function draw(now){
    frame=0
    if(!shown||disposed||renderer.getContext().isContextLost())return
    const quick=still.matches||document.body.classList.contains('still')
    const dt=Math.min(.065,(now-last)/1000)
    if(!quick&&now>responsiveUntil&&dt<.024)return animate()
    last=now
    const ease=1-Math.exp(-dt*32)
    let changed=false
    for(const [i,slot] of slots.entries()){
      const goal=Number(slot.id===active)
      // A departing prop settles from its own last pose. A new hover
      // should never tilt the previous row or carry over a held click.
      slot.rx=quick?0:slot.rx+(goal*tx-slot.rx)*ease
      slot.ry=quick?0:slot.ry+(goal*ty-slot.ry)*ease
      slot.pressure=quick?0:slot.pressure+(goal*Number(held)-slot.pressure)*ease
      const {rx,ry,pressure}=slot
      const done=quick||Math.abs(goal-slot.value)<.002
      const f=slot.value=done?goal:goal+(slot.value-goal)*Math.exp(-24*dt)
      const time=quick?0:now*.001
      const {parent}=slot
      parent.position.y=half-pitch*(i+.5)-2+(5-8*pressure)*f
      parent.scale.setScalar(.88+(.19-.12*pressure)*f)
      parent.rotation.set(f*(.1+ry*.41),(.09*Math.sin(time*1.4+i)+rx*.54)*f,.04*Math.cos(time+i)*f)
      slot.move(f,time)
      changed||=!done
    }
    renderer.render(scene,camera)
    if(firstFrame){firstFrame=false;ready()}
    if(!quick&&(changed||active))animate()
  }
  function select(id){
    if(id!==active){tx=ty=0;held=false}
    active=id
    shown=!!id
    canvas.hidden=!shown
    if(shown)respond()
  }
  function dispose(){
    disposed=true
    canvas.removeEventListener('webglcontextrestored',restore)
    observer.disconnect()
    cancelAnimationFrame(frame)
    if(prepared)freeModels()
    releaseHud(renderer)
  }
  function freeModels(){
    const resources=new Set()
    scene.traverse(o=>{
      if(o.isMesh||o.isSprite||o.isLine||o.isPoints){
        resources.add(o.geometry)
        for(const m of [o.material].flat()){
          resources.add(m)
          for(const prop of Object.values(m))if(prop?.isTexture)resources.add(prop)
        }
      }
    })
    for(const r of resources)r.dispose()
  }
  return {select,dispose,tilt(x,y){tx=x;ty=y;respond()},hold(down){held=down;respond()}}
}
