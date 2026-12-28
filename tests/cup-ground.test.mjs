import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {test} from 'node:test'
import * as T from 'three'
import {walkedHousehold} from './reserve-walk.mjs'
import {shelfStand,cupSource} from '../src/core/cup-sources.js'
import {flightOf} from '../src/core/hand-state.js'
import {yardOrigin} from '../src/core/property-space.js'
import {handPlacement} from '../src/ui/hand-placement.js'
import {yardLevel} from '../src/render/estate-grade.js'

// Build just the production floor meshes. Expose the private courtyard
// builder to this test without loading animals or instantiating the valley.
async function floors(t){
  const yardURL=new URL('../src/render/estate-yard.js?floor',import.meta.url).href
  const hook=registerHooks({
    resolve(id,ctx,next){
      return next(id==='/three/three.module.js'?'three':id.replace(/^\/three\//,'three/addons/'),ctx)
    },
    load(id,ctx,next){
      const module=next(id,ctx)
      if(id===yardURL)module.source+='\nexport {courtyardGround}\n'
      return module
    }
  })
  const data=(w,h)=>({data:new Uint8Array(w*h*4)})
  const ctx=new Proxy({createImageData:data,getImageData:(x,y,w,h)=>data(w,h)},{get:(o,k)=>o[k]??(()=>ctx)})
  t.after(()=>hook.deregister())
  for(const [key,value] of Object.entries({document:{createElement:()=>({getContext:()=>ctx})},Path2D:class {rect(){}}})){
    const prev=globalThis[key]
    if(prev)continue
    globalThis[key]=value
    t.after(()=>{delete globalThis[key]})
  }
  t.mock.method(T.TextureLoader.prototype,'load',()=>new T.Texture())
  const {estateCraft,locate,group}=await import('../src/render/estate-craft.js')
  const {modeledRooms}=await import('../src/render/estate-rooms.js')
  const {batchFittings}=await import('../src/render/estate-batches.js')
  const {courtyardGround}=await import(yardURL)
  const {stationaryCups}=await import('../src/render/stationary-cups.js')
  const scene=new T.Scene(),a=estateCraft(scene)
  modeledRooms(a)
  const yard=locate(group(scene),...yardOrigin,yardLevel)
  courtyardGround(a,yard)
  a.flush()
  batchFittings(scene)
  scene.updateMatrixWorld(true)
  const surfaces=new Map(['Woven rug','Tiled floor','En suite tile','Estate soil','Courtyard tracks','Oak floor']
    .map(name=>[scene.getObjectByName(name),name]))
  assert.ok(!surfaces.has(undefined))
  const ray=new T.Raycaster(new T.Vector3(),new T.Vector3(0,-1,0),0,90)
  function touch(point){
    ray.ray.origin.set(point.x,15,point.z)
    const hit=ray.intersectObjects([...surfaces.keys()],true)[0]
    assert.ok(hit,'落点下有实际地面')
    const name=surfaces.get(hit.object)??surfaces.get(hit.object.parent)
    return {name,gap:point.y-hit.point.y}
  }
  return {scene,touch,view:stationaryCups(scene)}
}

// The room command computes the stand, walks there and plays the release.
// Only the menu host is stubbed. Clock, ownership and routes remain live.
function throwWater(r,x,y,zone='hall'){
  const state=r.s.life.drinking
  const index=state.cups.findIndex(c=>c.place==='kitchen')
  const cup=state.cups[index]
  assert.ok(cup)
  r.walkTo(shelfStand(index),'cup')
  r.water('take',cup.id)
  r.walkTo(cupSource('basin').at,'tap')
  r.water('fill','basin')
  if(zone==='yard')r.through('yard')
  let saved=0
  const ready={free:()=>true,work:{valid:()=>false},stowCamera:()=>true,menu:{close(){}}}
  const field={leaves:{aiming:()=>false},pin:(aim,rows)=>rows}
  const menu=handPlacement(r.s,null,r.w.player,ready,field,()=>saved++)
  const rows=menu.pin(0,0,zone,[x,y])
  const choice=rows&&rows.find(row=>row.id==='throwItem')
  assert.ok(choice,[zone,x,y].join(' '))
  choice.run()
  r.waitFor(()=>saved===1,'release')
  assert.ok(flightOf(cup))
  return {index,cup,mark:state.spills.at(-1)}
}

function land(r,view,scene,x,y,zone){
  const {index,cup,mark}=throwWater(r,x,y,zone)
  const draw=()=>view.update(r.s.life,r.w.all)
  draw()
  const drops=scene.getObjectByName('Cup splash')
  let disposed=0
  for(const asset of [drops,drops.geometry,drops.material])asset.addEventListener('dispose',()=>disposed++)
  r.waitFor(()=>!flightOf(cup),'settle')
  draw()
  assert.equal(scene.getObjectByName('Cup splash'),undefined)
  assert.equal(disposed,3)
  const mesh=scene.getObjectByName('CupSpill_'+mark.id)
  assert.ok(mesh)
  mesh.updateMatrixWorld(true)
  return {mesh,mark,mug:view.mugs[index]}
}

test('实装主屋地毯、两间浴室、院内土面与车道均能走到并投杯，湿痕边缘贴住承托面',async t=>{
  const {scene,touch,view}=await floors(t)
  const circuits=[
    [[515,553,'Woven rug'],[1286,430,'Tiled floor'],[-46,425,'En suite tile'],[623,576,'Courtyard tracks','yard']],
    [[795,513,'Oak floor'],[445,613,'Woven rug'],[693,656,'Estate soil','yard'],[455,576,'Courtyard tracks','yard']]
  ]
  for(const path of circuits){
    const r=walkedHousehold(2)
    for(const [x,y,floor,zone] of path){
      const {mesh,mug}=land(r,view,scene,x,y,zone)
      const centre=touch(mug.contact)
      assert.equal(centre.name,floor)
      if(floor==='Tiled floor'){
        assert.ok(Math.abs(centre.gap-.45)<.001,'正中砖缝，杯沿仍由两侧地砖承托')
        assert.equal(mug.contact.y,1)
      }else assert.ok(Math.abs(centre.gap)<.17)
      function gaps(){
        const {index,attributes:{position}}=mesh.geometry
        // The large pool precedes the small beads. Probe the largest
        // inner ring, and triangle interiors over the irregular ground.
        const outline=zone==='yard'?256:64
        const points=[]
        for(let i=0;i<64;i+=5){
          points.push(new T.Vector3().fromBufferAttribute(position,outline+i))
          if(zone==='yard'){
            const centre=new T.Vector3()
            const tri=3*(i*13+1+(i%4)*2)
            for(let j=0;j<3;j++)centre.add(new T.Vector3().fromBufferAttribute(position,index.getX(tri+j)))
            points.push(centre.multiplyScalar(1/3))
          }
        }
        return points.map(p=>{
          const {gap,name}=touch(p.applyMatrix4(mesh.matrixWorld))
          assert.ok(gap>0&&gap<1,[x,y,name,gap].join(' '))
          return gap
        })
      }
      const distances=gaps()
      t.diagnostic([floor,x,y,Math.min(...distances).toFixed(3),Math.max(...distances).toFixed(3)].join(' '))
      if(zone==='yard'){
        r.waitFor(()=>r.s.minute>r.s.life.drinking.spills.at(-1).minute+17,'drying')
        view.update(r.s.life,r.w.all)
        mesh.updateMatrixWorld(true)
        gaps()
        r.through('hall')
      }
    }
  }
})

test('从杯架连续拿四杯，读档不重置水迹寿命，逐个干透并释放水滴、材质和网格',async t=>{
  const {scene,view}=await floors(t)
  const r=walkedHousehold(2)
  const draw=()=>view.update(r.s.life,r.w.all)
  const pools=()=>scene.children.filter(o=>o.name.startsWith('CupSpill_'))
  draw()
  const baseline=scene.children.length
  for(const xy of [[666,297],[698,290],[730,287],[762,280]])land(r,view,scene,...xy)
  const {spills}=r.s.life.drinking
  assert.deepEqual(spills.map(mark=>mark.id),[1,2,3,4])
  assert.equal(new Set(spills.map(m=>m.cupId)).size,4)
  const names=pools().map(mesh=>mesh.name)
  assert.equal(names.length,4)
  const alpha=pools().map(mesh=>mesh.material.opacity)
  assert.ok(alpha.every((v,i)=>!i||v>alpha[i-1]))
  let disposed=0
  function watch(){
    for(const mesh of pools())for(const asset of [mesh.geometry,mesh.material])
      asset.addEventListener('dispose',()=>disposed++)
  }
  watch()
  r.reload()
  draw()
  assert.deepEqual(r.s.life.drinking.spills,spills)
  assert.deepEqual(pools().map(mesh=>mesh.name),names)
  assert.ok(!scene.getObjectByName('Cup splash'))
  assert.deepEqual(pools().map(mesh=>mesh.material.opacity),alpha)
  assert.equal(disposed,8)
  watch()
  const meshIds=pools().map(mesh=>mesh.id)
  const before=performance.now()
  for(let i=0;i<3000;i++)draw()
  t.diagnostic('3000 次四杯静态场景更新用时 '+(performance.now()-before).toFixed(1)+' ms')
  assert.deepEqual(pools().map(mesh=>mesh.id),meshIds)
  for(const [i,mark] of spills.entries()){
    r.waitFor(()=>r.s.minute>=mark.minute+43.8,'last wet tick')
    draw()
    assert.equal(pools().length,4-i)
    r.waitFor(()=>r.s.minute>=mark.minute+44,'evaporation')
    draw()
    assert.equal(pools().length,3-i)
    assert.equal(disposed,8+2*(i+1))
  }
  for(let i=0;i<300;i++){r.tick();draw()}
  assert.equal(r.s.life.drinking.spills.length,0)
  assert.equal(scene.children.length,baseline)
})
