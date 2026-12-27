import {test} from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import * as T from 'three'
import {readFileSync} from 'node:fs'
import {newHousehold} from '../src/core/household.js'
import {estate} from '../src/core/estate.js'
import {moveZone} from '../src/core/grounds.js'
import {advanceLife,initLife} from '../src/core/daily-life.js'
import {countryPlants} from '../src/core/plant-country.js'
import {trailSedges,ridgePlants,riparianGrass,riparianSedges} from '../src/core/valley-plants.js'
import {orchardFloor} from '../src/core/orchard-floor.js'
import {meadowGrass,vergeGrass} from '../src/core/plant-swales.js'
import {nearbyPlants,pullPlant,stepPlants} from '../src/core/foot-plants.js'
import {depth} from '../src/core/country-space.js'
import {groundHerbs,lawnSites} from '../src/core/plant-sites.js'
import {onPaving} from '../src/core/well-site.js'
import {visitPlants,plantById} from '../src/core/plant-index.js'
import {pathAt,trackWear} from '../src/core/yard-tracks.js'
import {flowerState,flowerTip,wildflowers} from '../src/core/wildflowers.js'
import {homeWeather} from '../src/core/home-gear.js'
import {setEnvironment} from '../src/core/environment-preview.js'

registerHooks({resolve:(id,ctx,next)=>next(id==='/three/three.module.js'?'three':id,ctx)})
const {grove}=await import('../src/render/estate-grove.js')
const {estateCraft,locate}=await import('../src/render/estate-craft.js')
const {updatePlants,attachLawn}=await import('../src/render/plant-stands.js')
const {fieldBlooms}=await import('../src/render/estate-wildflowers.js')
const {countryView}=await import('../src/render/estate-country.js')
const {growVerge,trackSampler}=await import('../src/render/estate-tread.js')
const {yardOrigin}=await import('../src/core/property-space.js')

const first=[]
groundHerbs((site,j)=>{if(!j)first.push(site)},()=>{})
function scene(plant=first[0]){
  const {x,y,id}=plant
  const s={life:{},weather:{id:'clear'},day:1,minute:600}
  const leg={x,y,lift:0,yaw:.21}
  const p={x,y,id:'guest',zone:'yard',gait:{scale:.2,legs:[leg]}}
  const step=dt=>stepPlants(s,[p],dt)
  const point=()=>nearbyPlants(s,x,y,1).find(v=>v.id===id)
  return {s,p,leg,id,step,point}
}

test('草根、点击与地表共用位置，按相机之外的真实脚掌落点压伏，离开后恢复',()=>{
  const {s,p,leg,id,step,point}=scene()
  assert.equal(first.length,166)
  const item=point()
  assert.equal(item.species,'林下阔叶草')
  assert.deepEqual(s.life,{})
  p.zone='hall';step(1)
  p.zone='yard';leg.lift=32;step(1)
  assert.deepEqual(s.life,{})
  leg.lift=0;step(.05)
  const m=s.life.trampled.marks[id]
  assert.ok(m.bend>.9&&m.wear<.01&&point().height<item.height*.4)
  for(let i=0;i<180;i++)step(.05)
  assert.ok(m.bend>.9&&m.wear<.12&&!m.dead)
  leg.lift=50;step(.5)
  const bent=point().height
  step(3)
  assert.ok(bent>item.height*.2&&point().height>bent&&point().height<item.height)
  step(90)
  assert.equal(s.life.trampled.marks[id],undefined)
  assert.deepEqual(point(),item)
})

test('脚掌还踩在原地时反复读档不会重复冲击草叶',()=>{
  const {s,p,id,step}=scene()
  step(.05)
  const m=s.life.trampled.marks[id]
  let copy=s
  for(let i=0;i<16;i++){
    copy=JSON.parse(JSON.stringify(copy))
    stepPlants(copy,[structuredClone(p)],.05)
  }
  const restored=copy.life.trampled.marks[id]
  assert.equal(restored.bend,m.bend)
  assert.ok(Math.abs(restored.load+restored.wear-m.load-m.wear)<1e-6)
})

test('反复重踩先积累损伤，随后变枯，读档、跨日和异株互不干扰',()=>{
  const {s,p,leg,id,step,point}=scene()
  p.running=true
  for(let i=0;i<13;i++){
    leg.lift=50;step(.13)
    leg.lift=0;step(.15)
  }
  const stressed=s.life.trampled.marks[id]
  assert.ok(stressed.load>.7&&stressed.wear<.2&&!point().dead)
  const copy=JSON.parse(JSON.stringify(s))
  stepPlants(copy,[],12)
  assert.ok(copy.life.trampled.marks[id].wear>stressed.wear)
  assert.ok(!copy.life.trampled.marks[id].dead)
  stepPlants(copy,[],20)
  assert.equal(copy.life.trampled.marks[id].dead,true)
  assert.equal(copy.life.trampled.marks[first.at(-1).id],undefined)
  assert.equal(point().dead,false)
  copy.day+=6
  stepPlants(copy,[],1)
  assert.equal(copy.life.trampled.marks[id],undefined)
})

function dryStubble(){
  const {s}=scene()
  const marks={}
  for(const root of [...first,...wildflowers]){
    marks[root.id]={bend:0,wear:1,dead:true,until:7,dx:.7,dz:-.3}
  }
  s.life.trampled={revision:0,marks}
  return s
}

test('短雨与干土不冲刷，饱和土壤下久雨只带动少量枯草，活草、根茎和野花不受影响',()=>{
  const s=dryStubble(),{life}=s,{marks}=life.trampled
  const live=first[0].id,picked=first[1].id
  marks[live]={bend:.8,wear:.91,load:0,dx:.7,dz:-.3}
  marks[picked]={pulled:true,until:5}
  for(const [soilWater,sheetRain] of [[1,0],[1,8],[.8,22]]){
    Object.assign(life,{soilWater,sheetRain})
    stepPlants(s,[],.2)
    assert.ok(!Object.values(marks).some(m=>m.wash))
  }
  Object.assign(life,{soilWater:1,sheetRain:24})
  stepPlants(s,[],1)
  const moving=Object.values(marks).filter(m=>m.wash)
  assert.ok(moving.length>0&&moving.length<first.length/3)
  assert.ok(moving.every(m=>m.wash<.08&&m.dead))
  assert.ok(wildflowers.every(f=>!marks[f.id].wash))
  assert.equal(marks[live].wash,undefined)
  assert.equal(marks[picked].wash,undefined)
  const washed=structuredClone(moving)
  life.sheetRain=0
  stepPlants(s,[],8)
  assert.deepEqual(moving,washed)
  life.sheetRain=90
  stepPlants(s,[],60)
  assert.ok(moving.some(m=>m.wash===1))
  assert.ok(moving.some(m=>m.wash<1))
  assert.ok(moving.every(m=>m.until===7))
})

test('参数板从小雨转持续暴雨时先浸湿再冲刷，停雨后不继续流失',()=>{
  const s=dryStubble()
  function rain(level,ticks){
    assert.ok(setEnvironment(s,'rain',level))
    for(let i=0;i<ticks;i++){
      homeWeather(s,[],.1)
      stepPlants(s,[],.1)
    }
    return Object.values(s.life.trampled.marks).reduce((sum,m)=>sum+(m.wash??0),0)
  }
  assert.equal(rain(20,120),0)
  assert.equal(rain(100,90),0)
  const moved=rain(100,320)
  assert.ok(moved>0)
  assert.equal(rain(0,100),moved)
})

test('枯草随水缓移，拾取跟随实例，读档离屏继续流失并按原日期返青',()=>{
  const s=dryStubble()
  Object.assign(s.life,{soilWater:1,sheetRain:20})
  stepPlants(s,[],2)
  const {marks}=s.life.trampled
  const root=first.find(p=>marks[p.id].runoff?.limit===1)
  const {id,x,y}=root,mark=marks[id],{dx,dz}=mark.runoff
  const yard=new T.Group(),mesh=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshBasicMaterial(),1)
  const pose=new T.Matrix4().makeTranslation(x,0,y/depth)
  mesh.setMatrixAt(0,pose)
  mesh.setColorAt(0,new T.Color(0x78934b))
  attachLawn(yard,mesh,[id])
  updatePlants(yard,s.life)
  mesh.getMatrixAt(0,pose)
  assert.ok(Math.abs(pose.elements[12]-x-dx*mark.wash)<.001)
  assert.ok(Math.abs(pose.elements[14]-y/depth-dz*mark.wash)<.001)
  assert.ok(pose.elements[13]<0&&pose.elements[13]>-1)
  const moved=nearbyPlants(s,pose.elements[12],pose.elements[14]*depth,.01)
  assert.ok(moved.some(p=>p.id===id&&p.dead))
  assert.ok(!nearbyPlants(s,x,y,.01).some(p=>p.id===id))
  const copy=JSON.parse(JSON.stringify(s)),actor=scene(root).p
  copy.life.sheetRain=90
  stepPlants(copy,[],64)
  assert.equal(copy.life.trampled.marks[id].wash,1)
  assert.ok(!nearbyPlants(copy,x,y,40).some(p=>p.id===id))
  assert.equal(pullPlant(copy,actor,id),false)
  updatePlants(yard,copy.life)
  mesh.getMatrixAt(0,pose)
  assert.ok(pose.elements[13]<-30)
  copy.day=7
  stepPlants(copy,[],.1)
  updatePlants(yard,copy.life)
  mesh.getMatrixAt(0,pose)
  assert.equal(pose.elements[13],0)
  assert.ok(nearbyPlants(copy,x,y,.01).some(p=>p.id===id&&!p.dead))
})

test('拔草按真实距离和手部复核，旧档默认有草，拔掉后不重复拿取或显示',()=>{
  const {s,p,id,point}=scene()
  assert.equal(pullPlant(s,p,'__proto__'),false)
  for(const extra of [{x:p.x+105},{cupId:'mug'},{absent:true},{walking:true},{active:{task:'drink'}},{zone:'hall'}]){
    assert.equal(pullPlant(s,{...p,...extra},id),false)
  }
  assert.deepEqual(s.life,{})
  assert.ok(pullPlant(s,p,id))
  assert.equal(point(),undefined)
  assert.equal(pullPlant(s,p,id),false)
  assert.equal(s.life.cutGrass,1)
  assert.equal(pullPlant(JSON.parse(JSON.stringify(s)),p,id),false)
  s.day+=5
  stepPlants(s,[],.1)
  assert.ok(point())
})

test('同株花被踩住不反弹，松脚缓起，点选位置、倾角和花冠跟随恢复',()=>{
  for(const flower of wildflowers.slice(0,3)){
    const {s,id,leg,point,step}=scene(flower)
    const root=new T.Group(),update=fieldBlooms(root)
    const matrix=new T.Matrix4(),tip=new T.Vector3()
    const head=root.getObjectByName('Field '+flower.kind+' close')
    const h=()=>{
      update(s.life,flower.x,flower.y,5)
      head.getMatrixAt(0,matrix)
      const expected=flowerTip(s.life,flower)
      tip.set(0,42,0).applyMatrix4(matrix)
      assert.ok(Math.hypot(tip.x-expected.x,tip.z*depth-expected.y,tip.y+1-expected.height)<.25)
      assert.deepEqual(point().tip,expected)
      return tip.y+1
    }
    const upright=h()
    const sockets=mesh=>{
      const {stemRoot,raySample}=mesh.geometry.attributes
      const offsets=new Set()
      for(let i=0;i<stemRoot.count;i++){
        offsets.add(stemRoot.getX(i)+','+stemRoot.getY(i))
        assert.ok(raySample.getX(i)>=0&&raySample.getX(i)<=1&&raySample.getY(i)>=0&&raySample.getY(i)<=1)
      }
      assert.equal(offsets.size,5)
      return offsets
    }
    assert.deepEqual(sockets(root.getObjectByName('Field basal close')),sockets(head))
    assert.ok(head.visible&&head.geometry.attributes.raySample.count>5000)
    assert.ok(head.geometry.attributes.raySample.array.some(n=>n===1))
    const far=root.getObjectByName('Field '+flower.kind)
    assert.ok(head.geometry.index.count>far.geometry.index.count*3)
    step(.05)
    const down=h()
    for(let i=0;i<80;i++)step(.05)
    assert.equal(h(),down)
    assert.ok(down<upright*.2)
    assert.ok(s.life.trampled.marks[id].wear<.1)
    leg.lift=50
    step(.1)
    assert.ok(h()-down<upright*.01)
    let last=down
    for(let i=0;i<44;i++){
      step(.5)
      const now=h()
      assert.ok(now>=last&&now-last<upright*.2)
      last=now
    }
    assert.ok(Math.abs(last-upright)<.01)
    update(s.life,8000,7000,5)
    assert.equal(head.visible,false)
    assert.equal(far.count,wildflowers.filter(f=>f.kind===flower.kind).length)
  }
})

test('反复踏花延迟枯萎，读档仍有残茎，隔六日恢复',()=>{
  const {s,id,leg,step}=scene(wildflowers[0])
  for(let i=0;i<14;i++){
    leg.lift=0;step(.15)
    leg.lift=50;step(.15)
  }
  assert.equal(flowerState(s.life,id),'fresh')
  step(31)
  const next=structuredClone(s)
  assert.equal(flowerState(next.life,id),'broken')
  next.day+=5
  stepPlants(next,[],.1)
  assert.equal(flowerState(next.life,id),'broken')
  next.day++
  stepPlants(next,[],.1)
  assert.equal(flowerState(next.life,id),'fresh')
})

test('同一朵野花的花茎、基生叶一同压下和拔走，原有采花及再生周期保留',()=>{
  const {s,p,id,point,step}=scene(wildflowers[0])
  const yard=new T.Group(),update=fieldBlooms(yard)
  const flowers=yard.getObjectByName('Field daisy')
  const base=yard.getObjectByName('Field basal')
  const before=flowers.count
  const m=new T.Matrix4()
  const h=()=>{flowers.getMatrixAt(0,m);return m.elements[5]}
  const original=h()
  step(.1)
  update(s.life)
  assert.ok(h()<original)
  assert.ok(pullPlant(s,p,id))
  update(s.life)
  assert.equal(s.life.cutFlowers.daisy,1)
  assert.equal(flowerState(s.life,id),'picked')
  assert.equal(point(),undefined)
  assert.equal(flowers.count,before-1)
  assert.equal(base.count,wildflowers.length-1)
  s.day+=2
  stepPlants(s,[],.1)
  homeWeather(s,[],0)
  update(s.life)
  assert.equal(flowers.count,before)
  assert.equal(base.count,wildflowers.length)
  assert.equal(h(),original)
})

test('实机草坪分布与实际路径顶点匹配，拔一撮仅改变对应实例，换档完全复原',()=>{
  const geo=new T.PlaneGeometry(4200,2520,350,210).rotateX(-Math.PI/2)
  geo.translate(2100,0,760)
  const p=geo.attributes.position
  const wear=new T.BufferAttribute(new Float32Array(p.count*2),2)
  for(let i=0;i<p.count;i++){
    const {traffic,hollow}=trackWear(p.getX(i),p.getZ(i))
    wear.setXY(i,traffic,hollow)
  }
  geo.setAttribute('wear',wear)
  const yard=new T.Group(),sample=trackSampler(geo)
  growVerge(yard,sample)
  const all=[]
  lawnSites(site=>all.push(site))
  assert.equal(yard.children.reduce((n,m)=>n+m.count,0),all.length)
  const root=all[25]
  assert.equal(sample(root.x,root.y/depth).path,pathAt(root.x,root.y/depth))
  const {s,p:actor}=scene(root)
  const prior=yard.children.map(m=>m.instanceMatrix.array.slice())
  assert.ok(pullPlant(s,actor,root.id))
  updatePlants(yard,s.life,0)
  let removed=0
  for(const mesh of yard.children)for(let i=0;i<mesh.count;i++)if(mesh.instanceMatrix.array[i*16+13]<-30)removed++
  assert.equal(removed,1)
  updatePlants(yard,{},0)
  yard.children.forEach((m,i)=>assert.deepEqual(m.instanceMatrix.array,prior[i]))
})

test('真实批次中各阔叶共享一株根，受压和复原不重建网格',t=>{
  const before=globalThis.document
  t.after(()=>{if(before)globalThis.document=before;else delete globalThis.document})
  const ctx={createRadialGradient:()=>({addColorStop(){}}),fillRect(){},beginPath(){},moveTo(){},
    lineTo(){},stroke(){},save(){},restore(){},translate(){},rect(){},clip(){}}
  globalThis.document={createElement:()=>({getContext:()=>ctx})}
  t.mock.method(T.TextureLoader.prototype,'load',()=>new T.Texture())
  const yard=locate(new T.Group(),...yardOrigin,-21)
  const a=estateCraft(yard)
  grove(a,yard);a.flush()
  const {s,p,step,id}=scene()
  const leaves=yard.getObjectByName('Understory').children.filter(m=>m.material===a.surfaces.underLeaf)
  const prior=leaves.map(m=>m.instanceMatrix.array.slice())
  const changed=()=>{
    let count=0
    leaves.forEach((mesh,j)=>{
      const buffer=mesh.instanceMatrix.array
      for(let k=0;k<mesh.count;k++)if(buffer[k*16+5]!==prior[j][k*16+5])count++
    })
    return count
  }
  step(.05);updatePlants(yard,s.life)
  assert.ok(changed()>=4)
  assert.ok(pullPlant(s,p,id))
  updatePlants(yard,s.life)
  assert.ok(changed()>=4)
  updatePlants(yard,{})
  assert.equal(changed(),0)
})

test('正篇寻路与步态连续进入草坪，移动和静止的足迹随时间分别恢复',()=>{
  const w=newHousehold(3),s=estate(w)
  initLife(s,w)
  moveZone(w.player,'yard',[552,535],0)
  assert.ok(w.player.go([810,625]))
  for(let i=0;i<300;i++){
    advanceLife(s,w,.02)
    w.tick(.02)
  }
  assert.equal(w.player.person.walking,false)
  const marks=s.life.trampled.marks
  const path=Object.keys(marks).filter(id=>id.startsWith('lawn:'))
  assert.ok(path.length>10)
  assert.ok(path.some(id=>marks[id].bend<.45))
  stepPlants(s,[],120)
  assert.ok(path.every(id=>!marks[id]))
})

test('井边铺石没有可点击的穿模草，石边草丛保留旧存档编号',()=>{
  let nearby=0
  visitPlants(697,238,204,p=>{
    assert.equal(onPaving(p.x,p.y),false,p.id)
    nearby++
  })
  assert.ok(nearby>0)
  for(const x of [620,726,766])for(let i=0;i<16;i++){
    const p=plantById('edge:'+x+':'+i)
    assert.equal(onPaving(p.x,p.y,p.radius),false,p.id)
  }
})

test('林道、溪岸、山坡、果园、石边与牧场的局部点击和稳定编号一致',()=>{
  const unique=new Set()
  for(const layout of [trailSedges,ridgePlants,riparianGrass,riparianSedges,orchardFloor,
    vergeGrass,add=>meadowGrass(add,add)]){
    const list=[]
    layout(plant=>list.push(plant))
    for(const root of list){
      assert.ok(!unique.has(root.id))
      unique.add(root.id)
    }
    for(const root of [list[0],list.at(-1)]){
      const {s,p,id,point}=scene(root)
      assert.equal(point().id,id)
      assert.ok(pullPlant(s,p,id))
      assert.equal(point(),undefined)
    }
  }
})

test('远郊切换地块不会把已拔的草移到新地块，返回后按原位读档',t=>{
  t.mock.method(T.FileLoader.prototype,'load',(path,load)=>load(JSON.parse(readFileSync('public'+path))))
  t.mock.method(T.TextureLoader.prototype,'load',()=>new T.Texture())
  const keys=['shrub','fir','bark','wood','grass','rocks']
  const a={surfaces:Object.fromEntries(keys.map(k=>[k,new T.MeshStandardMaterial()]))}
  const yard=new T.Group(),step=countryView(a,yard),list=[]
  countryPlants(65,44,item=>list.push(item))
  const plant=list[0],{s,p,id}=scene(plant)
  assert.ok(pullPlant(s,p,id))
  function pulled(x,life){
    step(x,plant.y,1.5,life)
    updatePlants(yard,life)
    let count=0
    yard.traverse(mesh=>{
      if(mesh.material!==a.surfaces.grass)return
      for(let i=0;i<mesh.count;i++){
        if(mesh.instanceMatrix.array[16*i]<.0002&&mesh.instanceMatrix.array[16*i+5]<.001)count++
      }
    })
    return count
  }
  assert.equal(pulled(plant.x,s.life),1)
  assert.equal(pulled(plant.x+3700,s.life),0)
  assert.equal(pulled(plant.x,JSON.parse(JSON.stringify(s.life))),1)
  assert.equal(pulled(plant.x,{}),0)
})
