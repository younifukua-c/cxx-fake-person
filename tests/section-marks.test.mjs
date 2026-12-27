import test from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import * as T from 'three'
import {placeMenu} from '../src/ui/place-menu.js'
import {seats} from '../src/core/furniture.js'
import {W,H} from '../src/render/lens.js'

registerHooks({resolve:(key,ctx,next)=>next(key==='/three/three.module.js'?'three':key,ctx)})
const {roomSections}=await import('../src/render/estate-section.js')
const {ground}=await import('../src/render/estate-craft.js')

function partitions(){
  const scene=new T.Scene()
  for(const [name,x,y] of [['Office',852,544],['Hearth room',335,445],['Wall by the stairs',1171,483]]){
    const panel=ground(scene,x,y)
    panel.name=name
    const wall=new T.Mesh(new T.BoxGeometry(320,200,20))
    wall.position.set(160,100,0)
    panel.add(wall)
  }
  return {scene,clip:roomSections({scene,beam(){},flush(){}})}
}

test('墙体剖切前先同步物件，显示标记不抢走当帧阴影更新，返回后恢复',()=>{
  const {scene,clip}=partitions()
  for(const [id,x,y,items] of [['Office',901,426,['drawer']],['Hearth room',635,397,['tv','stove']],
    ['Wall by the stairs',1320,391,['radio','rates']]]){
    const panel=scene.getObjectByName(id)
    const eye={x,y,zone:'hall',heading:0}
    for(const key of items)assert.ok(clip.hiddenPlaces(eye).has(key))
    assert.ok(panel.visible)
    assert.ok(clip(eye))
    assert.equal(panel.visible,false)
    assert.equal(clip(eye),false)
    const front={...eye,y:590}
    for(const key of items)assert.ok(!clip.hiddenPlaces(front).has(key))
    assert.ok(clip(front))
    assert.ok(panel.visible)
  }
})

test('餐桌遮住抽屉时保留椅面的操作点，切回未剖切的画面可查抽屉',t=>{
  const el=()=>({dataset:{},style:{setProperty(){}},setAttribute(){},append(){},replaceChildren(){}})
  const previous={window:globalThis.window,document:globalThis.document}
  t.after(()=>Object.assign(globalThis,previous))
  globalThis.window={innerWidth:W,innerHeight:H}
  globalThis.document={querySelector:el,createElement:el}
  const hero={id:'zhou',zone:'hall',x:801,y:437,height:214,heading:0,visibility:1}
  const w={player:{person:hero,available:()=>true},all:[hero]}
  const menu=placeMenu({},w,()=>[],()=>{})
  const hall={scale:2.43,x:-1008.37,y:-361.06}
  const frame={hall,yard:hall}
  const {clip}=partitions()
  const dots=menu.update(frame,true,false,false,false,clip.hiddenPlaces(hero))
  assert.ok(menu.hiddenByWall('drawer'))
  assert.ok(!menu.shown('drawer'))
  assert.ok(menu.shown('map'))
  const [x,y]=seats['dining-east'].pad
  assert.ok(dots.some(([u,v])=>Math.hypot((u-hall.x)/hall.scale-x,(v-hall.y)/hall.scale-y)<18))
  menu.update(frame,true,false,false,false)
  assert.ok(!menu.hiddenByWall('drawer'))
  assert.ok(menu.shown('drawer'))
  const eyes={...frame,eyes:true}
  assert.deepEqual(menu.update(eyes,true,false,false,false,clip.hiddenPlaces(hero)),[])
  assert.ok(!menu.shown('drawer')&&menu.shown('map'))
  menu.update(eyes,false,false,false,false)
  assert.ok(!menu.shown('map'))
  menu.update(eyes,true,false,false,false)
  assert.ok(menu.shown('drawer')&&!menu.shown('unknown'))
})
