import test from 'node:test'
import assert from 'node:assert/strict'
import {depth} from '../src/core/country-space.js'
import {door} from '../src/core/property-space.js'
import {doorHandle,doorHeight,porchEntry} from '../src/core/door-space.js'
import {casks} from '../src/core/farm-fixtures.js'
import {gearHeight} from '../src/core/coat-hooks.js'
import {counterYaw} from '../src/core/kitchen-layout.js'
import {spiceSlots} from '../src/core/spice-layout.js'
import {television} from '../src/core/estate-layout.js'
import {planPoint} from '../src/core/plan-angle.js'
import {W,H} from '../src/render/lens.js'
import {manorCamera} from '../src/render/manor-camera.js'
import {pocketGrip,recordBathroom} from '../src/render/door-positions.js'
import {doorTarget,interiorHandle,onBathPanel} from '../src/ui/door-target.js'
import {onPorchPanel} from '../src/ui/porch-ground.js'
import {homeTarget} from '../src/ui/home-actions.js'
import {jarTarget} from '../src/ui/jar-target.js'
import {placeMenu} from '../src/ui/place-menu.js'

const rise=Math.sqrt(1-depth*depth)
const frame=angle=>({angle,x:-102,y:-681,cx:918,cy:550,scale:2.1})
const angles=[Math.PI/2,-Math.PI/2,Math.PI,Math.PI/4,0]

test('主角走到院子后，地上的手电筒在八个机位均能点中',()=>{
  const lens=manorCamera()
  lens.connect({zone:'yard',x:840,y:528})
  const torch={id:'flashlight',zone:'yard',x:870,y:536,hanging:false}
  const state={gear:{flashlight:torch}}
  for(let i=1;i<=8;i++){
    lens.turnPlan(1,true)
    const f=lens.frame()
    const [u,v]=planPoint(f.yard,torch.x,torch.y,gearHeight(torch.id,false)*rise)
    const hit=homeTarget(state,[],f,u,v)
    assert.equal(hit?.id,torch.id,'机位 '+i*45)
    assert.ok(Math.hypot(hit.anchor[0]-u,hit.anchor[1]-v)<1e-6)
  }
})

test('电器状态图标与屏幕一起转动，复位时回到原标记',t=>{
  const nodes=[]
  function element(){
    const el={dataset:{},style:{setProperty(){}},setAttribute(){},append(){},replaceChildren(){}}
    nodes.push(el)
    return el
  }
  const previous={window:globalThis.window,document:globalThis.document}
  t.after(()=>Object.assign(globalThis,previous))
  globalThis.window={innerWidth:W,innerHeight:H}
  globalThis.document={querySelector:element,createElement:element}
  const hero={id:'zhou',zone:'hall',x:801,y:437,height:214,heading:0,visibility:1}
  const menu=placeMenu({},{player:{person:hero,available:()=>true},all:[hero]},()=>[],()=>{})
  const tv=nodes.find(el=>el.dataset.appliance==='tv')
  const {screen:[x,y],height}=television
  for(const angle of angles){
    const hall=frame(angle)
    menu.update({hall,yard:hall},true,false,false,false)
    const [u,v]=planPoint(hall,x,y+height*rise,height*rise)
    assert.ok(Math.hypot(parseFloat(tv.style.left)*W/100-u,parseFloat(tv.style.top)*H/100-v)<1e-6)
  }
})

test('绕门廊看内外两面仍能点中朝向镜头的球把，裁切上方不挡路',()=>{
  const hero={zone:'hall',x:920,y:720}
  const [x,y]=doorHandle(hero,'front')
  const {yaw}=porchEntry
  for(const angle of angles){
    const hall=frame(angle),out=Math.cos(yaw-angle)<0?-12:12
    const knob=planPoint(hall,x+out*Math.sin(yaw),y+out*depth*Math.cos(yaw),doorHeight('front')*rise)
    const hit=doorTarget({},hero,{hall},...knob)
    assert.equal(hit?.id,'front')
    assert.deepEqual(hit.anchor,knob)
    if(angle)assert.ok(!doorTarget({},hero,{hall},...planPoint(frame(0),x,y,doorHeight('front')*rise)))
    assert.ok(onPorchPanel({},hero,{hall},...planPoint(hall,...door.hall,62*rise)))
    assert.ok(!onPorchPanel({},hero,{hall},...planPoint(hall,...door.hall,138*rise)))
  }
})

test('滑门凹把和斜向门板从不同方位取同一个落脚点',()=>{
  const hero={zone:'hall',id:'zhou'}
  const h=pocketGrip.height*rise,slope=.08,base=460,x=514,y=base+slope*x
  recordBathroom([hero],[[x,y-h]],{panels:[{left:495,right:636,base}],slope,height:216})
  for(const angle of angles){
    const hall=frame(angle),knob=planPoint(hall,x,y,h)
    assert.equal(interiorHandle(hero,{hall},...knob)?.id,'indoor')
    assert.ok(onBathPanel(hero,{hall},...knob))
    assert.ok(!onBathPanel(hero,{hall},...planPoint(hall,668,base+slope*668,h)))
  }
})

test('调料瓶的标签随架子转向，侧看重叠时靠前的瓶身挡住后瓶',()=>{
  for(const angle of [-.35,.38,Math.PI,0]){
    const hall=frame(angle)
    for(const item of spiceSlots){
      const point=planPoint(hall,item.x,item.floor,item.floor-item.y)
      const hit=jarTarget({},{hall},...point)
      assert.equal(hit?.id,item.id)
      assert.deepEqual([hit.x,hit.y],point)
      if(angle)assert.equal(jarTarget({},{hall},...planPoint(frame(0),item.x,item.y)),null)
    }
  }
  const hall=frame(counterYaw+Math.PI/2)
  const [,middle,front]=spiceSlots
  const point=planPoint(hall,middle.x,middle.floor,middle.floor-middle.y)
  assert.equal(jarTarget({},{hall},...point)?.id,front.id)
})

test('灯罩、灯绳、开关各按安装高度投影，院外水桶按低处地面投影',()=>{
  const lamp={zone:'hall',id:'desk',kind:'light',lampAt:[230,401-148*rise],lampHeight:148,
    switchAt:[320,590-72*rise],switchHeight:72,height:72,pull:{at:[290,427-93*rise],height:93}}
  for(const angle of angles)for(const scale of [.75,2.1,12]){
    const hall={...frame(angle),scale},yard={...hall,rise:-21*rise}
    for(const [x,y,h,part] of [[230,401,148,'lamp'],[320,590,72,'switch'],[290,427,93,'lamp']]){
      const pos=planPoint(hall,x,y,h*rise)
      const hit=homeTarget({},[lamp],{hall},...pos)
      assert.equal(hit?.part,part)
      assert.deepEqual(hit.anchor,pos)
    }
    for(const cask of casks){
      const pos=planPoint(yard,cask.x,cask.y,cask.height*rise)
      const hit=homeTarget({},[],{hall,yard},...pos)
      assert.equal(hit?.id,cask.id)
      assert.deepEqual(hit.anchor,pos)
    }
  }
})
