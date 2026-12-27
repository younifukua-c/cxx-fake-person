import test from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import * as T from 'three'
import {lampReachable,lightWanted} from '../src/core/lamp-use.js'
import {depth} from '../src/core/country-space.js'
import {areas} from '../src/core/grounds.js'
import {mainPassage,sparePassage} from '../src/core/bedroom-passages.js'
import {door,yardOrigin} from '../src/core/property-space.js'
import {porchEntry} from '../src/core/door-space.js'
import {hayBarn} from '../src/core/estate-layout.js'
import {privy} from '../src/core/outhouse.js'
import {feet} from '../src/core/walk-plane.js'

registerHooks({resolve:(id,context,next)=>next(id==='/three/three.module.js'?'three':id,context)})
const {houseLights}=await import('../src/render/house-lights.js')
const {group,ground,vertical}=await import('../src/render/estate-craft.js')

function sceneProbe(){
  const scene=new T.Scene(),sources=[]
  const a={scene,surfaces:{bulb:new T.MeshBasicMaterial()},beam(){},oval(){},flush(){}}
  function wall(name,x,y,angle=0,parent=scene){
    const panel=ground(parent,x,y)
    panel.name=name
    panel.rotation.y=angle
    return panel
  }
  function source(parent,x,y,z,color=0xff9a4b,range=351){
    const bulb=new T.PointLight(color,1,range)
    bulb.position.set(x,y,z)
    parent.add(bulb)
    const lamp={bulb}
    sources.push(lamp)
    return lamp
  }
  return {a,wall,source,sources,step:houseLights(a,sources)}
}

test('只有正在使用的卫生间触发感应，过路、排队、隐身、换镜头均不改变开关',()=>{
  const life={plan:{}},p={zone:'hall',x:1214,y:526,id:'resident'}
  const light={id:'wash',zone:'hall',washroom:true,x:1214,y:526}
  const wanted=()=>lightWanted(light,life,[p],.81)
  assert.equal(wanted(),false)
  life.plan.indoorQueue=[p.id]
  assert.equal(wanted(),false)
  life.plan.indoor={id:p.id}
  p.private=true
  p.visibility=0
  assert.ok(wanted())
  assert.equal(lightWanted({...light,zone:'yard'},life,[p],.81),false)
  life.switches={wash:false}
  assert.equal(wanted(),false)
  life.plan.indoor=null
  delete life.switches
  assert.equal(wanted(),false)
  p.zone=light.zone='yard'
  life.plan.using={id:p.id}
  assert.ok(wanted())
})

test('厨房按实际站位与工作启用，岛台反射服从灶台灯，走过或隔墙不亮',()=>{
  const {a,wall,source,step}=sceneProbe()
  const cook=source(wall('Farmhouse kitchen',781,246),0,131,0)
  const bounce=source(wall('Butcher block',702,312),0,212,0)
  const lamp=new T.InstancedMesh(new T.SphereGeometry(1,6,4),a.surfaces.bulb,1)
  cook.bulb.parent.add(lamp)
  lamp.setMatrixAt(0,new T.Matrix4().makeTranslation(0,131,0))
  lamp.setColorAt(0,new T.Color(0xffedbe))
  const p={daily:true,zone:'hall',x:765,y:232,task:'idle'},props={life:{}}
  function check(on,darkness=.8){
    step(props,[p],darkness)
    assert.equal(props.fixtures.length,1)
    assert.equal(cook.off,!on)
    assert.equal(bounce.off,!on)
    const color=new T.Color()
    lamp.getColorAt(0,color)
    assert.equal(color.getHex(),on?0xffedbe:0x685e4f)
  }
  check(false)
  p.task='cut';check(true)
  p.walking=true;p.dailyTarget='stir-早餐';check(true,.5)
  p.walking=false;p.task='stir';p.x=694;p.y=217;check(true)
  p.x=580;check(false)
  p.x=884;p.y=229;p.task='dishes';check(true)
  props.life.switches={[props.fixtures[0].id]:false}
  check(false)
})

test('实际开关位于门内或门柱，所有站位可达且手能够到，隔墙和门外不能替代操作',()=>{
  const {wall,source,step}=sceneProbe()
  for(const passage of [mainPassage,sparePassage])group(wall(passage.name,...passage.point(),passage.angle))
  for(const name of ['Main bedroom','Second bedroom']){
    const bed=group(wall(name,0,0))
    bed.name='Bed'
    source(bed,name==='Main bedroom'?369:1055,91,490)
  }
  wall('Store partition',406,732,-Math.atan(90/depth/173))
  source(wall('Store shelves',55,793),74,151,41)
  wall('Wall by the stairs',1171,483,-Math.atan(117/depth/323))
  source(wall('Washstand',1358,330),0,139,0)
  const porch=wall('Entry porch',1470,793,.43)
  wall('Porch threshold',...door.hall,porchEntry.yaw)
  const column=group(porch)
  column.name='Porch uprights'
  source(column,91,272,129)
  const yard=wall('Courtyard',yardOrigin[0],yardOrigin[1]-21*vertical)
  yard.position.y=-21
  const barn=wall('Hayloft',hayBarn.x,hayBarn.y,hayBarn.yaw,yard)
  source(barn,0,349,100)
  source(barn,-207,257,-171)
  source(group(wall('Outhouse',privy.x,privy.y,privy.yaw,yard)),-54,237,39)
  const props={life:{}}
  step(props,[],.85)
  const {fixtures}=props
  assert.equal(fixtures.length,8)
  assert.equal(fixtures.find(f=>f.porch).zone,'yard')
  for(const f of fixtures){
    assert.ok(f.switchAt?.every(Number.isFinite),f.id)
    assert.ok(areas[f.zone].walkable(f.stand),f.id)
    const [x,y]=f.stand
    assert.ok(lampReachable(f,{x,y,zone:f.zone}),f.id)
    assert.equal(lampReachable(f,{x:x+57,y,zone:f.zone}),false)
    assert.equal(lampReachable(f,{x,y,zone:'outside'}),false)
    assert.equal(f.on,false)
  }
  assert.ok(mainPassage.local(fixtures[0].stand[0],feet({x:fixtures[0].stand[0],y:fixtures[0].stand[1],zone:'hall'}))[1]>0)
  assert.ok(sparePassage.local(fixtures[1].stand[0],feet({x:fixtures[1].stand[0],y:fixtures[1].stand[1],zone:'hall'}))[1]<0)
})

test('门廊切去屋顶，门框上开关仍可点，灯泡不留隐形点击区',()=>{
  const {wall,source,step}=sceneProbe()
  const deck=wall('Entry porch',1470,793,.43)
  wall('Porch threshold',...door.hall,porchEntry.yaw)
  const canopy=group(deck)
  canopy.name='Porch uprights'
  const lamp=source(canopy,91,272,129)
  const props={life:{switches:{}}}
  step(props,[],.9)
  const [f]=props.fixtures
  const at=[...f.switchAt]
  assert.ok(Math.abs(f.stand[0]+yardOrigin[0]-at[0])>45)
  assert.equal(lamp.off,true)
  props.life.switches[f.id]=true
  canopy.visible=false
  step(props,[],.9)
  assert.equal(f.hidden,true)
  assert.equal(lamp.cutawayRoot,canopy)
  assert.deepEqual(f.switchAt,at)
  assert.equal(lamp.off,false)
  props.life.switches[f.id]=false
  step(props,[],.9)
  assert.equal(lamp.off,true)
})

test('同一网格内的桥灯玻璃独立发光，晚载入时服从存档开关',()=>{
  const {a,wall,source,step}=sceneProbe(),bridge=wall('Mill bridge',0,0)
  for(const x of [-100,100])source(bridge,x,155,37,0xffac57,500)
  const props={life:{switches:{}}}
  step(props,[],.8)
  const [left,right]=props.fixtures
  props.life.switches[left.id]=true
  step(props,[],.8)
  const glass=a.surfaces.bridgeGlass=new T.MeshStandardMaterial({emissive:0xffa344,transparent:true})
  const mesh=new T.InstancedMesh(new T.BoxGeometry(10,10,10),glass,2)
  for(const [i,x] of [-100,100].entries())mesh.setMatrixAt(i,new T.Matrix4().makeTranslation(x,119,0))
  bridge.add(mesh)
  assert.deepEqual([...mesh.geometry.attributes.lampState.array],[1,0])
  props.life.switches[left.id]=false
  props.life.switches[right.id]=true
  step(props,[],.8)
  assert.deepEqual([...mesh.geometry.attributes.lampState.array],[0,1])
  const shader={...T.ShaderLib.standard}
  mesh.material.onBeforeCompile(shader)
  assert.ok(shader.vertexShader.includes('vLamp=lampState;'))
  assert.ok(shader.fragmentShader.includes('totalEmissiveRadiance*=vLamp;'))
})

test('蜡烛熄灭时移除可见焰尖，走近不自燃，点火后恢复原位',()=>{
  const {a,wall,source,step}=sceneProbe(),desk=wall('Desk',40,70)
  const flame=source(desk,0,91,5,0xffad53,96)
  const wick=new T.InstancedMesh(new T.SphereGeometry(1,6,4),a.surfaces.bulb,1)
  desk.add(wick)
  const original=new T.Matrix4().makeTranslation(0,91,5),matrix=new T.Matrix4()
  wick.setMatrixAt(0,original)
  wick.setColorAt(0,new T.Color(0xffb763))
  const props={life:{}}
  step(props,[{zone:'hall',x:40,y:72}],.9)
  const [light]=props.fixtures
  assert.ok(light.candle&&flame.off)
  wick.getMatrixAt(0,matrix)
  assert.equal(matrix.determinant(),0)
  props.life.switches={[light.id]:true}
  step(props,[],.9)
  wick.getMatrixAt(0,matrix)
  assert.ok(matrix.equals(original)&&!flame.off)
})
