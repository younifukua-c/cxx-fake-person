import * as T from '/three/three.module.js'
import {craft,group,v} from './garden-craft.js'
import {earth,bedIndex,center} from './garden-earth.js'
import {equipment} from './garden-gear.js'
import {gardenLens} from './garden-lens.js'
import {verge} from './garden-verge.js'
import {tools} from '../core/garden.js'

const {sin,cos}=Math
const clamp=T.MathUtils.clamp
function daylight(scene,shadow){
  const sun=new T.DirectionalLight(0xffdda9,2.72)
  sun.position.set(-3.9,3.6,-1.8)
  if(shadow){
    sun.castShadow=true
    Object.assign(sun.shadow.camera,{left:-2.65,right:2.65,top:2.4,bottom:-2.4,near:.1,far:12})
    sun.shadow.mapSize.set(1536,1536)
    sun.shadow.normalBias=.003;sun.shadow.bias=-.00022;sun.shadow.radius=2
  }
  const rim=new T.DirectionalLight(0xffefcc,1.15)
  rim.position.set(.4,2.9,4.6)
  scene.add(sun,rim,new T.HemisphereLight(0xc5dff4,0xc0ac8f,1.56))
  return sun
}
function tag(o,key){
  for(;o;o=o.parent)if(o.userData[key]!=null)return o
}
export function gardenView(canvas,g,visit){
  const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'high-performance'})
  renderer.setSize(Math.min(1920,Math.max(1200,canvas.clientWidth*devicePixelRatio)),Math.min(1080,Math.max(675,canvas.clientHeight*devicePixelRatio)),false)
  renderer.autoClear=false
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap
  renderer.shadowMap.autoUpdate=false
  renderer.shadowMap.needsUpdate=true
  renderer.toneMapping=T.ACESFilmicToneMapping
  renderer.toneMappingExposure=1.1
  const scene=new T.Scene(),front=new T.Scene()
  const cam=new T.PerspectiveCamera(42,16/9,.02,25)
  const hud=new T.OrthographicCamera(-8,8,4.5,-4.5,.01,120)
  hud.position.z=35
  const sun=daylight(scene,true)
  daylight(front,false)
  scene.background=new T.Color(0x2b3027)
  scene.fog=new T.FogExp2(0x25241b,.051)
  const a=craft(),land=earth(scene,a,g),gear=equipment(a)
  const edge=verge(scene,a),lens=gardenLens(renderer,cam)
  const ray=new T.Raycaster(),floor=new T.Plane(v(0,1),0)
  const dropped={},mounted=group(front)
  const kit=[...tools,'jar']
  const sceneTools=['hoe','can','tongs']
  const carried=Object.fromEntries(sceneTools.map(id=>[id,gear.prop(mounted,id)]))
  for(const id of sceneTools)dropped[id]=gear.prop(scene,id)
  const jar=group(front,6.49,-2.74,2)
  const glass=gear.prop(jar,'jar')
  glass.scale.setScalar(7.25);glass.rotation.x=.28
  const gripBug=land.plants.bug(front)
  gripBug.scale.setScalar(1.57)
  const gripEggs=land.plants.clutch(front)
  gripEggs.scale.setScalar(5.5);gripEggs.rotation.x=-1.28
  const jarEggs=land.plants.clutch(jar)
  jarEggs.scale.setScalar(2.6);jarEggs.position.set(-.17,.095,.37);jarEggs.rotation.x=-1.12
  const jarBugs=Array.from({length:5},(_,i)=>{
    const b=land.plants.bug(jar)
    b.scale.setScalar(1.36);b.position.set(0,.105+i*.102,.24);b.rotation.z=sin(i*11)*.4
    return b
  })
  const glints=Array.from({length:16},()=>a.ball(front,0xfbd587,0,0,0,.038,.058,.043))
  const halo=a.ring(scene,a.material('halo',0xffde8e,{emissive:0xffbb57,emissiveIntensity:.7}),0,0,0,.122,.004)
  halo.castShadow=false
  let focus=null
  let yaw=.12,pitch=.84,dist=3.89,target=v(.02,.035,.17),spin=0,flip=0,magnify=1
  const aim=v(),eye=v()
  let transition=0
  // Keep the original petiole attached to its plant. The camera follows its
  // midrib as the blade is raised. All the other plants still share depth.
  function frame(dt=0){
    if(focus){
      const {leaf,rest}=focus
      // Part the leaves over the same stalk to make room for the raised one.
      for(const {other,angle,direction} of focus.neighbors){
        other.rotation.y=angle+direction*(.32+.68*flip)
        other.updateWorldMatrix(true,true)
      }
      leaf.rotation.x=T.MathUtils.lerp(rest.x,-.94,flip)
      leaf.rotation.z=rest.z+.11*sin(spin)
      leaf.updateWorldMatrix(true,true)
      const size=leaf.getWorldScale(v()).z
      aim.copy(leaf.localToWorld(v(0,.35,.55)))
      const azimuth=rest.y+spin
      const angle=1.29-1.11*flip,r=size*(1.97-.24*flip)/magnify
      eye.set(cos(angle)*sin(azimuth),sin(angle),cos(angle)*cos(azimuth)).multiplyScalar(r).add(aim)
    }else{
      const h=dist*cos(pitch)
      eye.set(h*sin(yaw),dist*sin(pitch),h*cos(yaw)).add(target)
      aim.copy(target)
    }
    if(transition>0){
      transition=Math.max(0,transition-dt)
      const a=transition?1-Math.exp(-dt*15):1
      cam.position.lerp(eye,a)
      cam.quaternion.slerp(new T.Quaternion().setFromRotationMatrix(new T.Matrix4().lookAt(eye,aim,cam.up)),a)
    }else{
      cam.position.copy(eye)
      cam.lookAt(aim)
    }
    cam.updateMatrixWorld()
  }
  function zoom(x,y,factor){
    if(focus)magnify=clamp(magnify*factor,.65,2.65)
    else{
      const prev=dist,point=soilAt(x,y)
      dist=clamp(dist/factor,.72,4.8)
      if(point)target.lerp(point,1-dist/prev)
      if(dist>=3.86)target.set(.02,.035,.17)
      target.x=clamp(target.x,-1.62,1.62);target.z=clamp(target.z,-1.13,1.13)
    }
    frame()
  }
  function rotate(dx,dy,pan=false){
    if(focus){
      flip=clamp(flip+dy*.41,0,1);spin=clamp(spin-dx*.43,-1.23,1.23)
      renderer.shadowMap.needsUpdate=true
    }else if(pan){
      target.x=clamp(target.x-dx*dist*.082,-1.65,1.65)
      target.z=clamp(target.z+dy*dist*.09,-1.17,1.17)
    }else{
      yaw=clamp(yaw-dx*.19,-1.28,1.28)
      pitch=clamp(pitch+dy*.15,.36,1.37)
    }
    frame()
  }
  function inspect(hit){
    if(focus){
      for(const {other,angle} of focus.neighbors){
        other.rotation.y=angle
        other.updateWorldMatrix(true,true)
      }
      focus.leaf.rotation.copy(focus.rest)
      focus.leaf.updateWorldMatrix(true,true)
    }
    if(focus||hit)transition=.38
    focus=hit
    flip=spin=0;magnify=1
    if(hit){
      hit.rest=hit.leaf.rotation.clone()
      hit.neighbors=[]
      for(const other of hit.leaf.parent.children){
        if(other===hit.leaf||other.userData.part!=='leaf')continue
        const angle=other.rotation.y,delta=angle-hit.rest.y
        const gap=Math.atan2(sin(delta),cos(delta))
        if(Math.abs(gap)<.95)hit.neighbors.push({other,angle,direction:(.95-Math.abs(gap))*Math.sign(gap)})
      }
    }
    renderer.shadowMap.needsUpdate=true
    frame()
  }
  function soilAt(x,y){
    ray.setFromCamera({x:x/8,y:y/4.5},cam)
    return ray.ray.intersectPlane(floor,v())
  }
  // Pad tiny drops and the gaps between eggs by a few screen pixels. Only
  // search the visible side of the first leaf, never the leaves behind it.
  const localRay=new T.Ray(),inverse=new T.Matrix4(),centerHit=v()
  function leafTarget(first){
    const leaf=tag(first?.object,'part')
    if(leaf?.userData.part!=='leaf')return leaf
    const pad=first.distance*2*Math.tan(T.MathUtils.degToRad(cam.fov*.5))*5/canvas.clientHeight
    for(const item of leaf.children){
      const kind=item.userData.part
      if(!item.visible||(kind!=='dew'&&kind!=='eggs'))continue
      localRay.copy(ray.ray).applyMatrix4(inverse.copy(item.matrixWorld).invert())
      const {origin,direction}=localRay
      if((kind==='eggs'?direction.y:-direction.y)<.025)continue
      const r=pad/item.getWorldScale(centerHit).x
      localRay.at(-origin.y/direction.y,centerHit)
      if(kind==='eggs'?Math.abs(centerHit.x)<.04+r&&Math.abs(centerHit.z)<.024+r:
        centerHit.lengthSq()<(1+r)**2)return item
    }
    return leaf
  }
  function pick(x,y){
    if(g.jar&&Math.abs(x-6.49)<.61&&y>-2.93&&y<-1.38)return {item:'jar'}
    if(y<-3.51&&y>-4.42&&Math.abs(x)<3.09){
      const item=kit[Math.floor((x+3.09)/1.03)]
      if(item&&!g.rack[item]&&(!focus||item==='tongs'||item==='jar'))return {item}
    }
    if(focus){
      ray.setFromCamera({x:x/8,y:y/4.5},cam)
      const first=ray.intersectObjects(land.plots.map(p=>p.node),true)[0]
      const object=leafTarget(first),part=object?.userData.part
      if(object?.visible&&['bug','eggs','dew'].includes(part)){
        return {part,index:tag(object,'index').userData.index,object}
      }
      return {part:'blade',index:focus.index}
    }
    const at=soilAt(x,y)
    if(!at)return {}
    const hit=ray.intersectObjects([...Object.values(dropped).filter(o=>o.visible),...land.plots.map(p=>p.node)],true)[0]
    const obj=hit?.object
    const drop=tag(obj,'drop')
    if(drop)return {item:drop.userData.drop,ground:true,at}
    const index=tag(obj,'index')?.userData.index??bedIndex(at.x,at.z)
    if(index<0)return {at}
    const [cx,cz]=center(index)
    const leaf=tag(obj,'leaf'),part=leaf||tag(obj,'part')
    const point=hit?.point||at
    return {part:part?.userData.part||'earth',index,at,leaf,object:part,
      grain:part?.userData.grain,x:point.x-cx,z:point.z-cz}
  }
  function sync(){
    land.update(focus?.index)
    for(const id of sceneTools){
      const pos=g.rack[id],obj=dropped[id]
      obj.visible=!!pos
      if(pos){
        obj.position.set(pos.x,id==='hoe'?.047:.035,pos.z)
        obj.rotation.y=pos.x<0?.74:-.74
        if(id==='hoe'){
          obj.rotation.y+=pos.z>0?Math.PI:0
          obj.rotation.z=1.52
        }
        obj.userData.drop=id
        if(id==='tongs')obj.rotation.z=1.55
      }
      carried[id].visible=false
    }
    jar.visible=g.jar
    jarEggs.visible=g.clutches>0
    jarBugs.forEach((b,i)=>b.visible=i<g.caught)
    scene.updateMatrixWorld()
    renderer.shadowMap.needsUpdate=true
    frame()
  }
  const actions=[]
  function settle(action,hit){
    if(!['till','weed','cover','harvest'].includes(action))return
    const start=performance.now()
    if(action==='harvest'){
      const seat=land.harvest[Math.min(g.harvest,land.harvest.length)-1].seat
      let item=hit.object
      if(hit.part!=='fruit')while(item&&item.name!=='crop')item=item.parent
      if(!item)return
      scene.attach(item)
      item.traverse(o=>{o.castShadow=false})
      const from=item.position.clone(),size=item.scale.clone(),to=seat.getWorldPosition(v())
      actions.push(t=>{
        seat.visible=t>=1
        item.position.lerpVectors(from,to,t*t*(3-2*t))
        item.position.y+=Math.sin(t*Math.PI)*.57
        item.scale.copy(size).multiplyScalar(1-(hit.part==='fruit'?.1:.71)*t)
        if(t>=1)item.removeFromParent()
      })
    }else{
      const [x,z]=center(hit.index)
      const crumbs=group(scene,x+(hit.x||0),.055,z+(hit.z||0))
      for(let i=0;i<23;i++){
        const r=.009+.01*sin(i*7)**2
        const soil=a.ball(crumbs,'grains',0,0,0,r,r*.76,r*.82)
        soil.castShadow=false
      }
      actions.push(t=>{
        crumbs.children.forEach((o,i)=>{
          const spread=t*(.09+.16*cos(i*1.5)**2)
          const h=t*(.46+.45*sin(i)**2)-1.55*t*t
          o.position.set(spread*cos(i*2.4),h,spread*sin(i*2.4))
          o.visible=h>-.04
        })
        if(t>=1)crumbs.removeFromParent()
      })
    }
    actions.at(-1).start=start
  }
  let last=performance.now()
  function draw(x,y,hit,motion){
    const now=performance.now()
    for(let i=actions.length-1;i>=0;i--){
      const t=clamp((now-actions[i].start)/580,0,1)
      actions[i](t)
      if(t>=1)actions.splice(i,1)
    }
    edge.update(now,focus||dist<1.9)
    land.push(motion.bed,motion.cover)
    if(transition)frame((now-last)*.001)
    last=now
    const tool=visit.tool
    const {lift=0,catching=false,watering=false}=motion
    const show=(!hit.item&&y>-3.46)||catching
    for(const [id,o] of Object.entries(carried))o.visible=show&&id===tool
    gripBug.visible=catching==='bug'
    gripEggs.visible=catching==='eggs'
    gripBug.position.set(x,y,6)
    gripEggs.position.set(x,y,6)
    if(tool==='hoe'){
      const hoe=carried.hoe
      hoe.rotation.set(.78-lift*.49,.74-lift*.28,0,'YXZ')
      hoe.scale.setScalar(7.6)
      const edge=v(0,-.205,-.051).applyEuler(hoe.rotation).multiplyScalar(7.6)
      hoe.position.set(x,y,3.9);hoe.position.sub(edge)
    }else if(tool==='can'){
      const can=carried.can
      can.scale.setScalar(6)
      can.rotation.z=watering?1.06:.22
      can.position.copy(v(-.394,.305).applyEuler(can.rotation).multiplyScalar(-6).add(v(x,y+.6,4)))
    }else if(tool==='tongs'){
      const t=carried.tongs
      t.scale.setScalar(10.8);t.rotation.z=-2.21
      t.position.set(x+.34,y-.28,6)
      for(const jaw of t.children)jaw.position.x=Math.sign(jaw.position.x)*(catching?.009:.019)
    }
    glints.forEach((o,i)=>{
      o.visible=show&&(i<visit.count||watering)
      if(!o.visible)return
      if(watering)o.position.set(x+.056*sin(i),y+.59-((now/425+i*.117)%1)*.71,5)
      else o.position.set(x+.15+sin(i*2.4)*Math.sqrt(i)*.06,y+.16+cos(i*2.4)*Math.sqrt(i)*.054,5.13)
      o.material=watering?a.material('dew'):a.material('grainColor',0xf7cc73)
    })
    halo.visible=!focus&&hit.index!=null&&!hit.item&&hit.part==='earth'
    if(halo.visible)halo.position.set(hit.at.x,.063,hit.at.z)
    renderer.clear()
    if(focus)lens.focus(scene,aim)
    else renderer.render(scene,cam)
    renderer.clearDepth()
    renderer.render(front,hud)
  }
  function dispose(){
    lens.dispose();edge.dispose();sun.shadow.dispose();a.dispose();renderer.dispose();renderer.forceContextLoss()
  }
  sync()
  return {pick,draw,dispose,settle,sync,rotate,zoom,inspect,soilAt,get focus(){return focus}}
}
