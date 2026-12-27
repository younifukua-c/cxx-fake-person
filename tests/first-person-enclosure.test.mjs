import test from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import * as T from 'three'
import {homeWindows} from '../src/core/home-windows.js'
import {centimeters} from '../src/core/home-scale.js'
import {mainPassage,sparePassage} from '../src/core/bedroom-passages.js'
import {primaryPassage,primaryOutline} from '../src/core/primary-bath.js'
import {bathroomEntry} from '../src/core/estate-layout.js'
import {primaryBathroom} from '../src/core/wash-layout.js'
import {door} from '../src/core/property-space.js'
import {porchEntry} from '../src/core/door-space.js'
import {depth} from '../src/core/country-space.js'
import {feet} from '../src/core/walk-plane.js'
import {lampReachable} from '../src/core/lamp-use.js'
import {areas} from '../src/core/grounds.js'

const aliases={'/three/three.module.js':'three','/three/utils/BufferGeometryUtils.js':'three/addons/utils/BufferGeometryUtils.js'}
const hook=registerHooks({resolve:(id,ctx,next)=>next(aliases[id]??id,ctx)})
const {estateCraft}=await import('../src/render/estate-craft.js')
const {batchFittings}=await import('../src/render/estate-batches.js')
const {house}=await import('../src/render/estate-house.js')
const {facade}=await import('../src/render/estate-facade.js')
const {pendants}=await import('../src/render/eye-pendants.js')
const {estateLamps}=await import('../src/render/estate-weather.js')
const {skylightReturns}=await import('../src/render/eye-daylight.js')
const {encloseHouse,ceilingHeight,upperLights}=await import('../src/render/eye-enclosure.js')
hook.deregister()

test('上亮漫射避开顶面，白天阴晴有别，日落后无残光',()=>{
  const lights=skylightReturns(new T.Scene())
  assert.equal(lights.length,7)
  for(const l of lights){
    assert.ok(ceilingHeight-l.position.y>95)
    const light=(level,haze)=>{
      l.userData.daylight({x:0,z:0,level,direct:0,amber:0,haze})
      return l.intensity
    }
    const midday=light(1,0),cloud=light(.7,.9)
    assert.ok(midday>cloud&&cloud>0)
    assert.equal(light(0,0),0)
  }
})

function fixture(t){
  t.mock.method(T.TextureLoader.prototype,'load',()=>new T.Texture())
  const original=globalThis.document
  t.after(()=>{if(original)globalThis.document=original;else delete globalThis.document})
  const data=(w,h)=>({data:new Uint8Array(w*h*4)})
  const ctx=new Proxy({createImageData:data,getImageData:(x,y,w,h)=>data(w,h)},
    {get:(o,k)=>k in o?o[k]:()=>ctx})
  globalThis.document={createElement:()=>({getContext:()=>ctx})}
  const scene=new T.Scene(),a=estateCraft(scene)
  scene.fog=new T.Fog(0x92b5bd,2020,5280)
  const move=house(a)
  facade(a)
  pendants(a)
  a.flush()
  const lamps=estateLamps(a)
  batchFittings(scene)
  const ceiling=encloseHouse(scene,a)
  assert.equal(encloseHouse(scene,a),ceiling)
  scene.updateMatrixWorld(true)
  return {scene,move,ceiling,lamps,get:name=>scene.getObjectByName(name)}
}

function ray(root,x,h,y,dir,far){
  const meshes=[]
  root.traverseVisible(o=>{
    if(o.isMesh&&o.material.visible&&!o.material.transparent)meshes.push(o)
  })
  const test=new T.Raycaster(new T.Vector3(x,h,y/depth),dir,0,far)
  return test.intersectObjects(meshes,false)
}

test('室内净高十英尺，天花沿两翼外轮廓裁切，屋瓦和烟囱随房顶抬升',t=>{
  const {get}=fixture(t)
  const up=new T.Vector3(0,1,0)
  assert.equal(ceilingHeight,centimeters(304.8))
  for(const [x,y] of [[275,322],[802,339],[1277,220],[1400,417],[509,606],[1150,650],[1430,705],[-112,334]]){
    const sample=ray(get('Interior ceiling'),x,210,y,up,390)
    assert.ok(sample.length,x+','+y)
    const h=sample[0].point.y
    assert.ok(h<=ceilingHeight+.1&&h>=ceilingHeight-11)
  }
  for(const [x,y] of [[-180,620],[146,164],[1470,920]]){
    assert.equal(ray(get('Interior ceiling'),x,210,y,up,390).length,0)
  }
  const box=name=>new T.Box3().setFromObject(get(name))
  assert.ok(box('Hipped roof').min.y>=ceilingHeight)
  assert.ok(box('Chimney stack').max.y>box('Hipped roof').max.y)
  const porch=get('Porch slate'),sill=get('Porch threshold')
  const local=sill.matrixWorld.clone().invert().multiply(porch.matrixWorld)
  const vertices=porch.geometry.attributes.position,pt=new T.Vector3()
  for(let i=0;i<vertices.count;i++)
    assert.ok(pt.fromBufferAttribute(vertices,i).applyMatrix4(local).z>0,'门廊瓦不越过外墙')
})

test('六处吊灯安装于天花，灯泡和开关独立，操作位置可到达且靠近面板',t=>{
  const {lamps,get,scene}=fixture(t)
  const props={life:{plan:{},switches:{}}}
  lamps.prepare(props,[],.9)
  scene.updateMatrixWorld(true)
  const lights=props.fixtures.filter(f=>f.id.startsWith('pendant:'))
  assert.equal(lights.length,6)
  for(const light of lights){
    const {id,stand}=light
    const plate=get('Switch '+id),body=get('Pendant '+id.slice('pendant:'.length))
    assert.ok(plate&&body)
    assert.ok(areas.hall.walkable(stand))
    const actor={x:stand[0],y:stand[1],zone:'hall'}
    assert.ok(lampReachable(light,actor),id)
    assert.ok(!lampReachable(light,{...actor,x:actor.x+60}))
    const d=Math.hypot(actor.x-light.x,(feet(actor)-feet(light))/depth)
    assert.ok(d<80,id+' '+d)
    const eye=new T.Vector3(actor.x,209,feet(actor)/depth)
    const target=plate.localToWorld(new T.Vector3(0,0,5))
    const distance=eye.distanceTo(target),dir=target.sub(eye).normalize()
    const hits=ray(scene,actor.x,209,feet(actor),dir,distance-6)
    assert.equal(hits.length,0,id+' '+hits[0]?.object?.parent?.name)
    const glass=body.getObjectByName('Opal shade')
    const bounds=new T.Box3().setFromObject(glass)
    assert.ok(bounds.min.y>=centimeters(190))
    assert.ok(bounds.max.y<ceilingHeight-10)
    assert.equal(glass.material.emissiveIntensity,0)
    const initial=plate.children[0].rotation.x
    props.life.switches[id]=true
    lamps.prepare(props,[],0)
    assert.equal(lights.filter(f=>f.on).length,1)
    assert.notEqual(plate.children[0].rotation.x,initial)
    assert.ok(glass.material.emissiveIntensity>0)
    props.life.switches[id]=false
    lamps.prepare(props,[],1)
    assert.equal(glass.material.emissiveIntensity,0)
  }
})

test('吊灯黄铜座和灯颈朝向室内，顶座周边无穿梁，房梁落在两端墙线上',t=>{
  const {get}=fixture(t)
  const up=new T.Vector3(0,1,0),ceiling=get('Interior ceiling')
  for(const room of ['lounge','entry','kitchen','dining','family','twin']){
    const body=get('Pendant '+room),glass=body.getObjectByName('Opal shade')
    const {x,z}=body.position,s=glass.scale.x
    for(let k=0;k<12;k++){
      const angle=k*Math.PI/6,c=Math.cos(angle),d=Math.sin(angle)
      // Check the underside inside the trim. A trim ring alone must fail.
      const hit=ray(body,x+9*s*c,ceilingHeight-22,(z+9*s*d)*depth,up,22)[0]
      assert.ok(hit&&hit.point.y<ceilingHeight-4&&hit.face.normal.y<0,room+' 顶盘底面')
      const height=ray(ceiling,x+21*c,ceilingHeight-20,(z+21*d)*depth,up,21)[0]?.point.y
      assert.ok(Math.abs(height-ceilingHeight)<.01,room+' 顶座被梁遮住')
    }
    const radial=ray(body,x-22,glass.position.y+17.4*s,z*depth,new T.Vector3(1,0,0),20)[0]
    assert.ok(radial&&radial.point.x<x-6*s,room+' 铜帽')
    assert.ok(new T.Box3().setFromObject(body).max.y<=ceilingHeight+.01)
  }
  const lining=get('House lining')
  // Isolate the receiving wall trim from the tenon we are measuring.
  ceiling.visible=false
  for(const name of ['Kitchen joists','Lounge joists']){
    const root=get(name)
    assert.ok(root)
    const box=new T.Box3().setFromObject(root)
    assert.ok(box.max.y<=ceilingHeight+.01&&box.min.y>=ceilingHeight-11)
    const vertices=[]
    root.traverse(o=>{
      if(!o.isMesh)return
      const position=o.geometry.attributes.position,instance=new T.Matrix4()
      for(let i=0;i<(o.isInstancedMesh?o.count:1);i++){
        if(o.isInstancedMesh)o.getMatrixAt(i,instance)
        for(let k=0;k<position.count;k++){
          const point=new T.Vector3().fromBufferAttribute(position,k).applyMatrix4(instance)
          vertices.push(root.worldToLocal(o.localToWorld(point)))
        }
      }
    })
    const bays=[]
    for(const p of vertices.sort((a,b)=>a.z-b.z)){
      if(!bays.length||p.z-bays.at(-1).max.z>25)bays.push(new T.Box3())
      bays.at(-1).expandByPoint(p)
    }
    assert.equal(bays.length,3)
    for(const {min,max} of bays)for(const side of [-1,1]){
      const end=(side<0?min:max).x,z=(min.z+max.z)/2
      const probe=root.localToWorld(new T.Vector3(end-side*30,ceilingHeight-6,z))
      const dir=new T.Vector3(side,0,0).transformDirection(root.matrixWorld)
      const dist=ray(lining,probe.x,probe.y,probe.z*depth,dir,42)[0]?.distance
      assert.ok(dist<=30&&dist>=15,[name,z,side,dist].join(' '))
    }
  }
})

test('七处上亮窗透光，原窗和拉绳保持单份，采光处无遮挡画布',t=>{
  const {get,scene}=fixture(t)
  assert.equal(upperLights.length,7)
  for(const {id,x,wall,width,low,high} of upperLights){
    const [a,b,u,v]=wall
    const yaw=-Math.atan2((v-b)/depth,u-a)
    const c=Math.cos(yaw),s=Math.sin(yaw)
    const dir=new T.Vector3(s,0,c)
    const hit=(d,h)=>ray(scene,a+c*(x+d)-s*40,h,b+depth*(-s*(x+d)-c*40),dir,80)
    const middle=(low+high)/2
    const light=get(id+' transom')
    assert.ok(light.material.transparent&&!light.castShadow)
    for(const side of [-1,1]){
      assert.equal(hit(width*side*.27,middle).length,0,id)
      assert.ok(hit((width/2+12)*side,middle).length,id)
    }
    const window=homeWindows[id]
    assert.equal(hit(width*.27,window.low+(window.high-window.low)*.3).length,0,id)
    assert.equal(scene.getObjectsByProperty('name',id+' sash pull').length,1)
  }
})

test('东侧门厅外墙止于公卫房角，主卫与公卫视线无遮挡，外墙和室内衬板连续',t=>{
  const {scene,get}=fixture(t),front=get('FarmhouseFront')
  const head=209.7,pitch=-.32
  const eye=(x,y)=>new T.Vector3(x,head,feet({x,y,zone:'hall'})/depth)
  // Reproduce the reported camera and both walkable approaches with the
  // same projected feet. The old wall hit the first ray only 144 units in.
  for(const [x,y,yaw,walk] of [[1301,475,-1.06,false],[1310,457,-1.26,true],[-42,410,-2.35,true]]){
    if(walk)assert.ok(areas.hall.walkable([x,y]))
    const at=eye(x,y),direction=new T.Vector3(Math.cos(yaw)*Math.cos(pitch),
      Math.sin(pitch),Math.sin(yaw)*Math.cos(pitch))
    const shot=ray(scene,at.x,at.y,at.z*depth,direction,400)[0]
    assert.ok(shot?.distance>300,'卫浴入口视线 '+[x,y,shot?.distance])
  }
  const clear=({x,y,z},dir,length)=>{
    const hit=ray(front,x,y,z*depth,dir,length)[0]
    assert.ok(!hit,'外墙挡住卫浴 '+hit?.point.toArray())
  }
  for(const station of [bathroomEntry.toilet,bathroomEntry.mirror,bathroomEntry.tub,
    ...Object.values(primaryBathroom).map(f=>f.at)]){
    const p=eye(...station)
    for(let i=0;i<12;i++){
      const angle=i*Math.PI/6
      clear(p,new T.Vector3(Math.cos(angle),0,Math.sin(angle)),84)
    }
  }
  const sealed=([x,y],[u,v])=>{
    const dz=(v-y)/depth,dir=new T.Vector3(-dz,0,u-x).normalize()
    for(const ratio of [.02,.25,.5,.75,.98]){
      const px=x+(u-x)*ratio,pz=y/depth+dz*ratio
      for(const h of [98,210,343])for(const side of [-1,1]){
        const normal=dir.clone().multiplyScalar(side)
        const hits=ray(scene,px-normal.x*25,h,(pz-normal.z*25)*depth,normal,50)
        assert.ok(hits.length,'围护开口 '+[px,pz,h])
      }
    }
  }
  sealed([1494,600],[1677,776])
  sealed([1197,736],[1306,854])
  sealed([1559,389],[1494,600])
  for(const i of [0,2,3])sealed(primaryOutline[i],primaryOutline[(i+1)%4])
})

test('主卫和卧室移门保留开合，视线剖切关闭，前门通向院子，天光随日照变化',t=>{
  const {get,ceiling,move,scene}=fixture(t)
  const hero={id:'zhou',zone:'hall',x:252,y:417}
  const life={plan:{day:1},devices:{},pantry:{},doors:{front:0}}
  const step=(time,level)=>{
    move(time,false,true,false,0,[hero],life)
    ceiling(hero,time,{heat:{sun:{level}}},1-level)
    scene.updateMatrixWorld(true)
  }
  const heading=new T.Vector3(Math.sin(porchEntry.yaw),0,Math.cos(porchEntry.yaw))
  const [x,y]=door.hall
  const passage=(height=193,offset=0)=>ray(scene,x-heading.x*90+heading.z*offset,height,
    y-depth*(heading.z*90+heading.x*offset),heading,180)
  step(0,0)
  const leaks=[]
  for(const [u,v] of [[252,387],[765,312],[430,613],[1290,237],[-105,337],[1410,700]]){
    for(const h of [280,369]){
      for(let i=0;i<24;i++){
        const angle=(i+.13)*Math.PI/12
        const dir=new T.Vector3(Math.cos(angle),0,Math.sin(angle))
        if(!ray(scene,u,h,v,dir,2540).length)leaks.push([u,v,h,i])
      }
    }
  }
  assert.deepEqual(leaks,[])
  assert.ok(passage().length>0)
  assert.ok(passage(268).length,'门楣缝隙透光')
  for(const side of [-1,1])assert.ok(passage(213,side*porchEntry.half).length,'门边缝隙透光')
  const night=scene.fog.color.r
  life.doors.front=1
  step(2,1)
  assert.equal(passage().length,0)
  assert.equal(passage(250).length,0)
  assert.ok(scene.fog.color.r>night)
  for(const name of ['En suite front','Porch uprights','FarmhouseFront'])assert.ok(get(name).visible)
  for(const p of [mainPassage,sparePassage,primaryPassage]){
    const upper=get(p.name).getObjectByName('Left pocket door').parent
    assert.ok(upper.visible)
  }
})

test('沙发落点看向南窗，护墙板前没有露出的旧支墩，窗台没有悬空灯罩',t=>{
  const {scene,get}=fixture(t),front=get('FarmhouseFront')
  const dir=new T.Vector3(0,0,1).transformDirection(front.matrixWorld)
  const inward=(root,x,y)=>{
    const a=front.localToWorld(new T.Vector3(x,y,-60))
    const hits=ray(root,a.x,y,a.z*depth,dir,110)
    return hits[0]?.distance-60
  }
  const {x,width,low}=homeWindows.loungeWindow
  const cap=[425,625,813].map(u=>inward(scene,(u-150)/Math.cos(front.rotation.y),33))
  const shade=inward(front,x-width/4,low+26)
  assert.ok(cap.every(z=>z>=-16&&z<20),'护墙板内缘 '+cap)
  assert.ok(!Number.isFinite(shade)||shade>=-3,'双扇窗内缘 '+shade)
})
