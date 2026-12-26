import {valleyOffset} from '../core/valley-space.js'
import {counterHeight,kitchenLayout,railHeight} from '../core/kitchen-layout.js'
import {countryView} from './estate-country.js'
import {estateWoods} from './estate-woods.js'
import {estateDetail,focusShadows} from './estate-detail.js'
import {walkingHeight} from '../core/terrain.js'
import {harvestLift} from './harvest-motion.js'
import * as T from '/three/three.module.js'
import {W,H} from './lens.js'
import {actorScale} from '../core/gait.js'
import {onMattress} from './bedroom-pose.js'
import {moveSun,refreshShadow} from './room-daylight.js'
import {wearRain} from './wet-clothing.js'
import {estateGear} from './estate-gear.js'
import {cleaningTools} from './housekeeping-tools.js'
import {door,onEstate,yardOrigin} from '../core/property-space.js'
import {feet} from '../core/room.js'
import {furniture} from '../core/furniture.js'
import {buildInterior} from './interior-models.js'
import {placeChair} from './interior-pass.js'
import {stoneWell,wellFoot,crankHandle,axleFoot,crankPhase} from './stone-well.js'
import {enamelCup,fraction} from './enamel-cup.js'
import {diningTableHeight,tableFoot} from './cup-positions.js'
import {movingCups,cupFoot} from './water-models.js'
import {vapor} from './kitchen-heat.js'
import {drawClock} from './clock.js'
import {estateCraft,locate,group,ground,project,depth,vertical,v} from './estate-craft.js'
import {courtyard} from './estate-yard.js'
import {house} from './estate-house.js'
import {facade} from './estate-facade.js'
import {doorAmount} from '../core/doorways.js'
import {barnOffset} from '../core/barn-ladder.js'
import {grove,kitchenGarden} from './estate-grove.js'
import {gardenWeather} from './estate-wind.js'
import {roomSections} from './estate-section.js'
import {estateLamps,rainFinish,forestMist} from './estate-weather.js'
import {bankAngle} from './river-camera.js'
import {batchFurniture,batchFittings} from './estate-batches.js'
import {primeEstate,prepareGrounds} from './estate-warmup.js'

const yardLevel=-21
function grade(x,y,zone){
  if(zone==='yard'){
    const u=x-yardOrigin[0],v=y-yardOrigin[1]
    const rise=walkingHeight(u,v)
    if(rise)return yardLevel+rise
  }
  if(x<1335||x>1630||y<740||y>920)return zone==='hall'?0:yardLevel
  return yardLevel*T.MathUtils.smoothstep(y+.21*(x-1470),828,875)
}

// Measure each assembly in its own axes before batching the wooden parts.
// The open space under a tabletop admits more sky than a solid cupboard.
function footprint({root}){
  root.updateMatrixWorld(true)
  const yaw=root.children.find(o=>o.isGroup)?.rotation.y??0
  const inverse=new T.Matrix4().makeRotationY(-yaw)
  const bounds=new T.Box3(),box=new T.Box3(),transform=new T.Matrix4()
  let largest=0,clearance=0
  root.traverseVisible(o=>{
    if(!o.isMesh||o.material.transparent)return
    if(!o.geometry.boundingBox)o.geometry.computeBoundingBox()
    box.copy(o.geometry.boundingBox).applyMatrix4(transform.multiplyMatrices(inverse,o.matrixWorld))
    bounds.union(box)
    const area=(box.max.x-box.min.x)*(box.max.z-box.min.z)
    if(area>largest){
      largest=area
      clearance=Math.max(0,box.min.y)
    }
  })
  const centre=bounds.getCenter(v()).applyMatrix4(inverse.invert())
  const size=bounds.getSize(v())
  const spread=21+clearance*.55
  return {root,centre,yaw,width:size.x+spread,length:size.z+spread,
    weight:.79/(1+clearance/51)}
}

function furnishings(scene,yard,interactive){
  const parts=buildInterior(furniture)
  const bases=interactive?parts.filter(p=>p.ground).map(footprint):[]
  for(const p of parts)scene.add(p.root)
  const well=stoneWell(),crank=crankHandle()
  if(interactive)batchFurniture([...parts,{root:well},{root:crank.lever}])
  yard.add(well,crank.root)
  well.name='Well';crank.root.name='Crank'
  locate(well,...wellFoot)
  locate(crank.root,...axleFoot,115*.83)
  const mugs=[],placing=new WeakMap()
  function supply(people,props,t){
    const {heat,box}=props
    const worn=people.map(p=>p.heatGear).filter(Boolean)
    for(const p of parts){
      if(p.chair)placeChair(p,furniture[p.anchor].seats[p.chair],people)
      const at=p.at??furniture[p.anchor].origin
      locate(p.root,...at,p.cook?counterHeight:p.hang?railHeight:0)
      if(p.hinge){
        p.hinge.rotation.x=-1.85*box.lid
        p.tin.visible=!box.taken&&box.phase<.56
      }
      if(p.meal)p.meal.visible=!!heat?.served
      p.cook?.(!!heat?.cooking,t)
      p.hang?.(worn)
    }
    const cups=movingCups(props.life.drinking?.cups,people,placing,tableFoot())
    crank.lever.rotation.x=crankPhase(people.find(p=>p.zone==='yard'&&!p.absent&&p.cupMotion==='pump'))
    for(const mug of mugs)mug.root.visible=false
    cups?.forEach((cup,i)=>{
      if(cup.place==='hand')return
      const [x,y]=cupFoot(cup,cups,tableFoot())
      if(!Number.isFinite(x+y))return
      const mug=mugs[i]??=enamelCup(scene)
      mug.root.visible=true
      mug.root.name='Mug_'+i
      const floor=cup.place==='floor'
      const [u,w]=floor?onEstate(cup.zone,x,y):[x,y]
      locate(mug.root,u,w,floor?grade(u,w,cup.zone):cup.place==='table'?diningTableHeight:counterHeight)
      mug.root.scale.setScalar(.208);mug.root.rotation.y=.47
      mug.fill(fraction(cup),cup.dirty)
    })
    return cups
  }
  function steam(c,t,heat){
    if(!heat)return
    for(const part of parts){
      if(part.cook)vapor(c,kitchenLayout.pot[0],kitchenLayout.pot[1]-23,t,heat.pot,1.22,heat.extraction)
      if(part.meal?.visible)vapor(c,...project(part.steam.getWorldPosition(v())),t,heat.table)
    }
  }
  return {supply,steam,mugs,bases}
}

// One draw for soft occlusion under furniture, shoes and loose cups.
// The sun shadow is allowed to refresh less often than the moving feet.
function floorContacts(scene,{bases,mugs},weather){
  const capacity=bases.length+32
  const geometry=new T.PlaneGeometry(1,1).rotateX(-Math.PI/2)
  const opacity=new T.InstancedBufferAttribute(new Float32Array(capacity),1)
  geometry.setAttribute('contactOpacity',opacity)
  const material=new T.ShaderMaterial({
    transparent:true,depthWrite:false,
    vertexShader:`
      attribute float contactOpacity;
      varying vec2 edge;
      varying float weight;
      void main(){
        edge=uv*2.-1.;
        weight=contactOpacity;
        gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec2 edge;
      varying float weight;
      void main(){
        vec2 q=edge*edge;
        float shade=1.-smoothstep(.03,1.,dot(q,q));
        float contact=1.-smoothstep(0.,1.,length(edge));
        gl_FragColor=vec4(.003,.002,.001,weight<0.?-weight*shade:weight*contact);
        #include <colorspace_fragment>
      }`
  })
  const patch=new T.InstancedMesh(geometry,material,capacity)
  patch.name='Ground contacts'
  patch.instanceMatrix.setUsage(T.DynamicDrawUsage)
  opacity.setUsage(T.DynamicDrawUsage)
  patch.frustumCulled=false
  patch.count=0
  scene.add(patch)
  const matrix=new T.Matrix4(),size=v(),point=v(),cache=new WeakMap()
  function stamp(x,h,z,width,length,yaw,weight){
    if(!weight||patch.count===capacity)return
    matrix.makeRotationY(yaw).scale(size.set(width,1,length)).setPosition(x,h,z)
    opacity.setX(patch.count,weight)
    patch.setMatrixAt(patch.count++,matrix)
  }
  function shoes(node){
    if(cache.has(node))return cache.get(node)
    const soles=[]
    node.traverse(o=>{
      if(o.name!=='outsole'||!o.isMesh)return
      if(!o.geometry.boundingBox)o.geometry.computeBoundingBox()
      const {min,max}=o.geometry.boundingBox
      const width=max.x-min.x,length=max.z-min.z
      const centre=(min.x+max.x)*.5
      soles.push({boot:o,width,length,heel:v(centre,min.y,min.z+length*.2),
        ball:v(centre,min.y,min.z+length*.72)})
    })
    cache.set(node,soles)
    return soles
  }
  function actor(node,zone,visibility=1){
    const {x,y,z}=node.position
    stamp(x,y+2.2,z,119,83,0,.34)
    for(const sole of shoes(node)){
      sole.boot.updateWorldMatrix(true,false)
      const m=sole.boot.matrixWorld,e=m.elements
      const yaw=Math.atan2(e[8],e[10])
      const width=sole.width*Math.hypot(e[0],e[1],e[2])
      const length=sole.length*Math.hypot(e[8],e[9],e[10])
      let sx=0,sz=0,clearance=Infinity
      for(const local of [sole.heel,sole.ball]){
        point.copy(local).applyMatrix4(m)
        const h=grade(point.x,point.z*depth-vertical*y,zone)
        sx+=point.x;sz+=point.z
        if(h===yardLevel)clearance=Math.min(clearance,point.y-h)
        const lift=T.MathUtils.smoothstep(point.y-h,0,Math.max(1,length*.57))
        stamp(point.x,h+2.2,point.z,width*(2.1+lift),length*(1.21+lift),yaw,.78*(1-lift))
      }
      if(zone==='yard'&&visibility>=.42)weather.sole(sole.boot,sx*.5,sz*.5,clearance,yaw,width,length)
    }
  }
  function start(){
    patch.count=0
    patch.instanceMatrix.needsUpdate=opacity.needsUpdate=true
    // Negative weights select broad rectangular falloff under the frame.
    for(const {root,centre,yaw,width,length,weight} of bases){
      if(!root.visible)continue
      const {x,y,z}=root.position
      stamp(x+centre.x,y+2.1,z+centre.z,width,length,yaw,-weight)
    }
    for(const mug of mugs){
      if(!mug?.root.visible)continue
      const {x,y,z}=mug.root.position
      stamp(x,y+.65,z,28,28,0,.94)
    }
  }
  return {start,actor}
}

export function createEstate(interactive=false){
  const scene=new T.Scene()
  scene.background=new T.Color(0x526d77)
  const yard=locate(group(scene),...yardOrigin,yardLevel)
  yard.name='Courtyard'
  const a=estateCraft(scene)
  const haze=forestMist(yard)
  const hearth=house(a),farm=courtyard(a,yard),front=facade(a)
  const leaf=grove(a,yard),grow=kitchenGarden(a,yard,leaf)
  const furniture=furnishings(scene,yard,interactive)
  a.flush()
  const section=interactive?roomSections(a):null
  const lamps=interactive?estateLamps(a):null
  scene.fog=new T.Fog(0x92b5bd,4020,5880)
  const sky=new T.HemisphereLight(0xafd4f6,0x995938,1.08)
  const key=new T.DirectionalLight(0xb4dbff,1.7)
  key.position.set(410,2300,530);key.target.position.set(1390,0,1700)
  key.castShadow=true
  Object.assign(key.shadow.camera,{left:-2010,right:2010,bottom:-2010,top:2010,near:40,far:5620})
  key.shadow.camera.updateProjectionMatrix()
  key.shadow.mapSize.set(2048,2048);key.shadow.bias=-.00016;key.shadow.normalBias=.7
  const amber=new T.DirectionalLight(0xffce97,.45)
  amber.position.set(2,4,3)
  if(interactive){
    sky.color.set(0xbfdcf6)
    sky.groundColor.set(0xb48a70)
    amber.color.set(0xffdaae)
    amber.position.set(5,2,3)
    key.shadow.radius=1.55
    key.shadow.normalBias=.52
  }
  scene.add(sky,key,key.target,amber)
  if(interactive)batchFittings(scene)
  const gear=interactive?estateGear(a):null
  const cleaners=interactive?cleaningTools(scene):null
  const trees=estateWoods(a,yard,interactive)
  const landscape=interactive?countryView(a,yard):null
  const weather=interactive?gardenWeather(a,yard):null
  const reflect=rainFinish(a,lamps?.lights,weather?.soil)
  const halo=new T.Mesh(new T.RingGeometry(45,46.5,72),new T.MeshBasicMaterial({
    color:0xffda90,transparent:true,opacity:.82,depthWrite:false,side:T.DoubleSide}))
  halo.rotation.x=-Math.PI/2
  scene.add(halo)
  const contacts=interactive?floorContacts(scene,furniture,weather):null
  let shadowInterval=.1
  function step(t,people,props,darkness,right=Infinity,scale=0,cx=1348,cy=758){
    sky.intensity=interactive?1.27-darkness*.43:1.45-darkness*.69
    key.intensity=interactive?2.55-darkness*1.37:2.3-darkness*1.24
    if(interactive)amber.intensity=.51-darkness*.15
    const day=props.life?.plan?.day??1
    const hero=people.find(p=>p.id==='zhou')
    trees(cx-yardOrigin[0],cy-yardOrigin[1],scale,props.life,day,hero?.zone==='hall')
    landscape?.(cx-yardOrigin[0],cy-yardOrigin[1],scale,props.life,day)
    if(!interactive)reflect()
    // The contact pass still follows each sole between shadow updates.
    shadowInterval=scale>1.1&&hero?.walking&&hero.speed>140?1/20:.1
    // Restore the exterior when looking beyond the house from an indoor
    // position. Leave a margin for the door crossing and its foot contacts.
    const yardView=cy-yardOrigin[1]>door.yard[1]+60||cx-yardOrigin[0]>684||cx-yardOrigin[0]<-1180
    const exterior=!hero||hero.zone==='yard'&&(hero.y>485||hero.x>643)||yardView
    if(section?.(hero)||front.visible!==exterior)shadowTime=-Infinity
    front.visible=exterior
    hearth(t,!!props.heat?.cooking,exterior,props.life?.devices?.tv!=null,darkness,people,props.life)
    gear?.(props.life,hero,t)
    cleaners?.(props.life)
    weather?.step(t,cx-yardOrigin[0],cy-yardOrigin[1],props.heat?.air?.intensity??0,!exterior,darkness,props.life,props.heat?.canopy,scale)
    haze(t,weather?.wet.value,weather?.wind)
    const nearRiver=right>yardOrigin[0]+valleyOffset
    farm(t,props.life,doorAmount(props.life,'gate'),hero,nearRiver,scale,exterior)
    grow(props.life.garden?.beds)
    const cups=furniture.supply(people,props,t)
    lamps?.prepare(props,people,darkness)
    return cups
  }
  function place(people,actors){
    halo.visible=false
    if(weather)weather.walker.w=0
    contacts?.start()
    actors.forEach((o,i)=>{
      const p=people[i]
      const [x,y]=onEstate(p.zone,p.x,feet(p))
      const altitude=grade(x,y,p.zone)
      o.visible=!p.absent&&(!!p.bed||!p.private&&(p.visibility!==0||!!p.arriving))
      if(!o.visible)return
      if(p.id==='zhou'&&!p.bed){
        halo.visible=true
        locate(halo,x,y,altitude+2)
      }
      o.scale.setScalar(actorScale(p))
      locate(o,x,y,altitude)
      if(p.onLoft||p.active?.ladder){
        const [dx,h,dz]=barnOffset(p)
        o.position.x+=dx;o.position.y+=h;o.position.z+=dz
        if(p.id==='zhou')halo.position.copy(o.position).y+=2
      }
      onMattress(o,p)
      if(p.active?.treePick)o.position.y+=harvestLift(p)
      if(weather&&p.zone==='yard'){
        const pos=o.position
        if(p.id==='zhou')weather.walker.set(pos.x,pos.y+p.height*.5,pos.z,p.height*.35)
        else if(p.visibility>=.42)weather.person?.(pos,p.height)
      }
      wearRain(o,p)
      scene.add(o)
      if(p.id==='zhou'||p.houseCarry)gear?.mount(o,p)
      if(!p.bed)contacts?.actor(o,p.zone,p.visibility)
    })
    weather?.cover?.(gear.cover,gear.canopyAxis)
    weather?.finish()
  }
  const sunOffset=v(-980,2300,-1170)
  const horizontal=v().crossVectors(key.shadow.camera.up,sunOffset).normalize()
  const upright=v().crossVectors(sunOffset,horizontal).normalize()
  let shadowTime=-Infinity
  function sunlight(x,y,t,scale=1,darkness=0,sun){
    const z=y/depth
    if(interactive){
      moveSun(key,sky,amber,sunOffset,horizontal,upright,sun,a.surfaces.windowGlass)
      lamps.update(x,y,t<0?-1:performance.now()*.001,darkness,scale,sun)
      reflect()
      if(!refreshShadow(key,x,z,scale,t,shadowTime,shadowInterval))return
      shadowTime=t
    }
    const target=key.target.position.set(x,0,z)
    if(interactive){
      // Quantize in the light's plane, not in XZ. A tracking camera then
      // leaves a stationary edge on exactly the same shadow texels.
      const pitch=2*key.shadow.camera.right/key.shadow.mapSize.x
      for(const axis of [horizontal,upright]){
        const offset=target.dot(axis)
        target.addScaledVector(axis,Math.round(offset/pitch)*pitch-offset)
      }
    }
    key.position.copy(target).add(sunOffset)
  }
  const primeGrounds=interactive?prepareGrounds(trees,weather,lamps):null
  return {scene,step,place,sunlight,shadow:key.shadow,primeGrounds,steam:furniture.steam,hiddenPlaces:section?.hiddenPlaces}
}

export function estateView(main,actors){
  // Subscribe before construction. The shared loaders deliver scanned
  // props and animated animals while the base shaders compile.
  const assets=new Promise(resolve=>{
    const manager=T.DefaultLoadingManager,previous=manager.onLoad
    manager.onLoad=()=>{
      manager.onLoad=previous
      resolve()
      previous?.call(manager)
    }
  })
  const world=createEstate(true)
  const silhouette=new T.MeshLambertMaterial({color:0x362e28,side:T.DoubleSide})
  const camera=new T.OrthographicCamera(0,W,0,-H,1,11000)
  let turn=0,last=0
  const pivot=v()
  const frustum=new T.Frustum(),matrix=new T.Matrix4(),body=new T.Sphere(v(),232)
  function visible(p){
    if(p.absent||!p.bed&&(p.private||p.visibility===0&&!p.arriving))return false
    if(p.onLoft||p.active?.ladder)return true
    const [x,y]=onEstate(p.zone,p.x,feet(p))
    const level=grade(x,y,p.zone)
    body.center.set(x,level+110,(y+level*vertical)/depth)
    return frustum.intersectsSphere(body)
  }
  function render(frame,t,people,facts,props,darkness,c=main){
    const {x,y,scale}=frame
    const cx=(W*.5-x)/scale,cy=(H*.5-y)/scale
    const cups=world.step(t,people,props,darkness,(W-x)/scale,scale,cx,cy)
    props.waterModels=true
    const hero=people.find(p=>p.id==='zhou')
    const side=props.riverJob==='spear'||props.riverJob==='draw'
    focusShadows(world.shadow,c.canvas.width)
    world.sunlight(cx,cy,t,side?1:scale,darkness,props.heat?.sun)
    turn=side?Math.min(1,turn+Math.max(0,t-last)/.34):0
    last=t
    const angle=props.bankAngle=bankAngle*T.MathUtils.smoothstep(turn,0,1)
    // Preserve the isometric projection on both sides of the homestead.
    const wide=1-T.MathUtils.smoothstep(scale,.27,.61)
    const [u,w]=angle?onEstate('yard',hero.x,hero.y):[cx,cy-T.MathUtils.clamp(cy,550,1100)*(1-wide)]
    const altitude=angle?yardLevel:0
    // The bank view is centred on the worker at camera depth 5000.
    // Move the fog behind the fishing lane when changing the camera pivot.
    const distant=T.MathUtils.smoothstep(Math.abs(w),0,860)
    world.scene.fog.near=angle?5220:4020+distant*(900-(cy-w)*.89)+wide*2640
    world.scene.fog.far=angle?6680:world.scene.fog.near+1860
    pivot.set(u,altitude,(w+vertical*altitude)/depth)
    camera.position.set(5000*vertical*Math.sin(angle),5000*depth,5000*vertical*Math.cos(angle)).add(pivot)
    camera.lookAt(pivot)
    Object.assign(camera,{left:-x/scale-u,right:(W-x)/scale-u,top:y/scale+w,bottom:(y-H)/scale+w})
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
    let shown
    actors.world(people,cups,(renderer,nodes,subset)=>{
      shown=subset
      world.place(subset,nodes)
      if(renderer.domElement.width!==c.canvas.width||renderer.domElement.height!==c.canvas.height)
        renderer.setSize(c.canvas.width,c.canvas.height,false)
      // Outside perception retain a lit silhouette and real depth, without
      // revealing the person's clothes or turning their body translucent.
      const masked=[]
      try{
        nodes.forEach((node,i)=>{
          if(!node.visible||subset[i].arriving||!(subset[i].visibility<.42))return
          node.traverseVisible(o=>{
            if(!o.isMesh||o.material.transparent)return
            masked.push([o,o.material])
            o.material=silhouette
          })
        })
        renderer.render(world.scene,camera)
        estateDetail(renderer,world.scene,camera,scale)
      }finally{
        for(const [o,m] of masked)o.material=m
      }
      c.save()
      c.resetTransform()
      c.drawImage(renderer.domElement,0,0)
      c.restore()
    },visible)
    if(props.clock!=null)drawClock(c,props.clock)
    world.steam(c,t,props.heat)
    for(const p of shown)if(p.bowlRim&&props.heat?.portions[p.id])
      vapor(c,p.x+p.bowlRim[0],feet(p)+p.bowlRim[1],t,props.heat.portions[p.id],p.task==='eat'?.58:.92)
  }
  render.hiddenPlaces=world.hiddenPlaces
  let ready
  render.prepare=(people,progress)=>{
    if(!ready){
      camera.position.set(0,5000*depth,5000*vertical)
      camera.lookAt(0,0,0)
      camera.right=2696;camera.bottom=-2696*H/W
      camera.updateProjectionMatrix()
      world.sunlight(1348,-camera.bottom/2,-1)
      ready=actors.warmWorld(people,world.scene,camera,assets.then(world.primeGrounds),silhouette,
        (renderer,figures)=>primeEstate(renderer,world.scene,camera,main.canvas,figures,silhouette),progress)
    }
    return ready
  }
  return render
}
