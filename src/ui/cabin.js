import * as T from '/three/three.module.js'
import {cabin,goods} from '../core/cabin.js'
import {lodge} from '../render/cabin-room.js'
import {keeper} from '../render/cabin-keeper.js'

const el=s=>document.querySelector(s)
const canvas=el('canvas')
const renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'})
renderer.shadowMap.enabled=true
renderer.shadowMap.type=T.PCFSoftShadowMap
renderer.setClearColor(0x11100f)
const scene=new T.Scene(),camera=new T.PerspectiveCamera(22,1,60,18000)
const [room,actor]=await Promise.all([lodge(scene),keeper(scene)]).catch(error=>{
  el('#loading').textContent='书房未能载入，请刷新重试'
  throw error
})
let game=cabin(),demo=null,acc=0,then=performance.now(),px=0,pz=0
const keys=new Set(),step=1/120
const ray=new T.Raycaster(),floor=new T.Plane(new T.Vector3(0,1,0),-4)
const v=new T.Vector3()
const ring=new T.Mesh(new T.RingGeometry(52,57,48),new T.MeshBasicMaterial({color:0xffdf95,transparent:true,opacity:.85}))
ring.rotation.x=-Math.PI/2
scene.add(ring)
const tags=goods.map((item,i)=>{
  const button=document.createElement('button')
  button.className='tag'
  button.innerHTML='<b>'+item.name+'</b>'
  button.title='拾取'+item.name
  button.onclick=()=>{interrupt();game.take(game.items[i])}
  el('#markers').append(button)
  return button
})
function resize(){
  camera.aspect=innerWidth/innerHeight
  camera.fov=2*Math.atan(Math.max(.20,.36/camera.aspect))*180/Math.PI
  camera.updateProjectionMatrix()
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.5,2060/innerWidth))
  renderer.setSize(innerWidth,innerHeight,false)
}
function render(dt){
  const {p,items,held,action}=game
  const lag=1-Math.exp(-3.8*dt)
  px+=(p.x*.18-px)*lag
  pz+=(p.z*.22-pz)*lag
  camera.position.set(px+1130,4330,pz+6670)
  camera.lookAt(px,520,pz-55)
  camera.updateMatrixWorld()
  room.tick(p.elapsed)
  actor.pose(game,dt,room.props)
  if(game.target&&!demo)ring.position.set(game.target.x,8,game.target.z)
  ring.visible=!!game.target&&!demo
  renderer.render(scene,camera)
  const near=game.near()
  tags.forEach((tag,i)=>{
    const obj=items[i]
    tag.hidden=!!(held||action||demo)
    if(tag.hidden)return
    v.set(obj.x,obj.grip+142,obj.z).project(camera)
    const x=(v.x+1)*innerWidth/2,y=(1-v.y)*innerHeight/2
    tag.style.transform='translate('+Math.round(x-24)+'px,'+Math.round(y-25)+'px)'
    tag.classList.toggle('close',near===obj)
  })
  const carry=held?'手持　'+held.name:'空手'
  if(el('#carrying').textContent!==carry)el('#carrying').textContent=carry
  const text=game.message||demo?.caption||''
  if(el('#toast').textContent!==text)el('#toast').textContent=text
}
function interrupt(){
  if(!demo)return
  game.stop();demo=null
  el('#play').innerHTML='<span>▷</span> 动作示范'
}
function reset(){
  interrupt()
  keys.clear();game=cabin();px=pz=0
}
function show(){
  reset()
  demo={n:0,time:0,caption:'',dir:0}
  el('#play').textContent='接管操作'
}
// The demonstration only supplies movement and interaction inputs. It runs
// through the same collision, footwork and handoff logic as manual play.
function guide(){
  if(!demo||game.busy)return
  if(demo.time>0){demo.time-=step;return}
  demo.dir=0
  switch(demo.n++){
    case 0:demo.time=.52;break
    case 1:game.take(game.items[0]);break
    case 2:demo.dir=1;demo.time=1.07;break
    case 3:demo.caption='桌沿挡住了去路';demo.time=.48;break
    case 4:demo.caption='';game.go({x:-1250,z:-840});break
    case 5:game.go({x:1330,z:-825});break
    case 6:game.drop({x:1080,z:440});break
    case 7:game.take(game.items[1]);break
    case 8:game.go({x:1100,z:1190});break
    case 9:game.drop({x:-670,z:1120});break
    case 10:game.go({x:-1570,z:1010});break
    case 11:demo.time=.45;break
    default:interrupt()
  }
}
const down=(a,b)=>Number(keys.has(a)||keys.has(b))
function update(dt){
  acc+=dt
  while(acc>=step){
    guide()
    const dx=down('KeyD','ArrowRight')-down('KeyA','ArrowLeft')
    const dz=down('KeyS','ArrowDown')-down('KeyW','ArrowUp')
    game.step(step,demo?.dir||dx,dz)
    acc-=step
  }
  render(dt)
}
addEventListener('resize',resize)
addEventListener('keydown',e=>{
  if(e.altKey||e.ctrlKey||e.metaKey||e.repeat)return
  if(!/^(Key[WASDEGR]|Arrow(Left|Right|Up|Down)|Escape|Space)$/.test(e.code))return
  e.preventDefault()
  interrupt()
  keys.add(e.code)
  if(e.code==='KeyE'||e.code==='Space')game.held?game.drop():game.take()
  if(e.code==='KeyG')game.drop()
  if(e.code==='KeyR')reset()
  if(e.code==='Escape')game.stop()
})
addEventListener('keyup',e=>keys.delete(e.code))
addEventListener('blur',()=>keys.clear())
el('#reset').onclick=reset
el('#play').onclick=()=>demo?interrupt():show()
canvas.oncontextmenu=e=>e.preventDefault()
canvas.onpointerdown=e=>{
  if(e.button!==0&&e.button!==2)return
  interrupt()
  ray.setFromCamera({x:e.clientX/innerWidth*2-1,y:1-e.clientY/innerHeight*2},camera)
  const hit=ray.ray.intersectPlane(floor,new T.Vector3())
  if(!hit)return
  const point={x:hit.x,z:hit.z}
  if(e.button===2)return game.drop(point)
  for(const i of game.items){
    if(!i.held&&ray.intersectObject(room.props.get(i.id)).length)return game.take(i)
  }
  if(game.held&&ray.intersectObject(actor.root).length)return game.drop()
  game.go(point)
}
function play(now){
  update(Math.max(.001,Math.min(.08,(now-then)/1000)))
  then=now
  requestAnimationFrame(play)
}
resize()
update(1/60)
el('#loading').hidden=true
document.body.dataset.ready='true'
if(new URLSearchParams(location.search).has('demo'))show()
requestAnimationFrame(play)
