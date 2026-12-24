import {test} from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import * as T from 'three'
import baseline from './fixtures/actor-v8.json' with {type:'json'}
import {validate,resources} from '../portrait-studio/schema.js'
import {castKeys,study} from '../portrait-studio/portraits.js'
import {actions} from '../src/core/actions.js'
import {profiles} from '../src/core/catalog.js'
import {newHousehold} from '../src/core/household.js'
import {skeleton,modelIds,phoneSide,handIndex,validateAppearance,validateGait,validateAction} from '../src/core/actor-spec.js'
import {solveLeg} from '../src/core/gait.js'
import {stepPhone} from '../src/core/phone-actions.js'
import {checkRig} from '../src/render/rig-binding.js'
import {grip,palm} from '../src/render/actor-contacts.js'

registerHooks({resolve:(id,ctx,next)=>next(id==='/three/three.module.js'?'three':id,ctx)})
const {actorRig}=await import('../src/render/actor-rig.js')
const {origin,reach,socket}=await import('../src/render/arm-reach.js')
const {inspectionGesture,mountPhone}=await import('../src/render/inspection-gesture.js')
const {sleeves}=await import('../src/render/miniature-costume.js')
const {form}=await import('../src/render/sculpt.js')
const makeRig=(id='gu')=>actorRig(new T.Group(),id)

// A historical document with non-default values. Additions are allowed,
// but removing an old key or silently zeroing it needs a real migration.
test('旧造型的数值、掌纹、配饰和部件编号可再用，固定出演可往返保存',()=>{
  const restored=validate(JSON.parse(JSON.stringify(baseline.actor)))
  for(const section of ['values','parts','fitting']){
    for(const [k,v] of Object.entries(baseline.actor[section]))assert.deepEqual(restored[section][k],v,k)
  }
  for(const [key,choices] of Object.entries(baseline.assets)){
    for(const choice of choices){
      assert.ok(Object.hasOwn(resources[key],choice),key+' · '+choice)
      const data={...restored,parts:{...restored.parts,[key]:choice}}
      assert.equal(validate(data).parts[key],choice)
    }
  }
  for(const id of ['dad','mom','gu']){
    assert.ok(castKeys.includes(id))
    assert.deepEqual(validate(JSON.parse(JSON.stringify(study(id)))),study(id))
  }
})

test('旧动作编号保持可用，新剧本的模型、姿态和参数必须有效',()=>{
  for(const profile of Object.values(profiles))validateAppearance(profile.appearance)
  for(const [id,pose] of Object.entries(baseline.actions))assert.equal(actions[id]?.pose,pose,id)
  for(const [id,spec] of Object.entries(actions))validateAction(id,spec)
  const body={height:220,model:'gu'}
  assert.throws(()=>validateAppearance({...body,model:'missing'}),/模型/)
  assert.throws(()=>validateAppearance({...body,height:NaN}),/身高/)
  assert.throws(()=>validateAppearance({...body,phoneHand:'other'}),/left/)
  assert.throws(()=>validateAppearance({...body,phoneHand:'left',alternatePhoneHand:'false'}),/布尔值/)
  assert.throws(()=>validateGait({...profiles.keeper.animation,length:0}),/步长/)
  assert.throws(()=>validateGait({...profiles.keeper.animation,tread:101}),/落脚/)
  assert.throws(()=>validateAction('test',{label:'挥手',pose:'missing'}),/姿态/)
  for(const key of ['pace','stride','duration'])assert.throws(()=>validateAction('test',{...actions.clean,[key]:0}),new RegExp(key))
})

test('骨架拒绝错侧、断链、无效骨长、坏变换和挂错手的道具',()=>{
  assert.equal(skeleton.version,1)
  assert.deepEqual(palm,[0,-49,5])
  assert.deepEqual(grip,[-9,-45,2])
  for(const id of ['zhou','dad','mom','gu'])checkRig(makeRig(id))
  for(const [corrupt,reason] of [
    [r=>r.version++,/版本/],
    [r=>r.limbs.reverse(),/right/],
    [r=>r.limbs[1].arm.add(r.limbs[1].hand),/left.hand/],
    [r=>r.limbs[0].boot.position.y=0,/right.boot/],
    [r=>r.limbs[1].shin.scale.y=-1,/left.shin/],
    [r=>r.head.position.z=NaN,/head/],
    [r=>r.limbs[1].hand.add(r.knife),/knife/],
    [r=>r.bowl=r.rifle,/重复绑定/]
  ]){
    const rig=makeRig()
    corrupt(rig)
    assert.throws(()=>checkRig(rig),reason)
  }
})

test('装饰排在关节之前仍能找到拇指，手指与持握缺失会报错',()=>{
  const rig=makeRig(),cut=(parent,key,rows)=>form(parent,new T.MeshBasicMaterial(),rows)
  for(const limb of rig.limbs){
    limb.hand.add(new T.Group())
    limb.thumb=sleeves(limb,'gu',{cut}).thumb
    limb.fingers[0].position.y=-41
    limb.arm.children.reverse()
    limb.elbow.children.reverse()
  }
  checkRig(rig,{hands:true})
  assert.throws(()=>checkRig(rig,{phone:true}),/握持/)
  rig.limbs[0].thumb=rig.limbs[0].fingers[0]
  assert.throws(()=>checkRig(rig,{hands:true}),/重复绑定/)
})

test('换长短腿和站距后，脚踝仍落在目标且膝盖朝前弯',()=>{
  for(const [upper,lower] of [[279,276],[222,292],[335,244],[304,310]]){
    for(const z of [-86,0,115]){
      const foot={side:80,forward:z,lift:13}
      const drop=470
      const {thigh,knee,side}=solveLeg(foot,62,drop+foot.lift+skeleton.ankleHeight,0,upper,lower)
      const down=upper*Math.cos(thigh)+lower*Math.cos(thigh+knee)
      assert.ok(knee>0&&knee<Math.PI)
      assert.ok(Math.abs(down*Math.sin(side)-18)<1e-7)
      assert.ok(Math.abs(down*Math.cos(side)-drop)<1e-7)
      assert.ok(Math.abs(-upper*Math.sin(thigh)-lower*Math.sin(thigh+knee)-z)<1e-7)
    }
  }
  assert.throws(()=>solveLeg({},0,0,0,0,270),/长度/)
})

test('肩宽和臂长变化后双手能接触同一目标，够不到时不拉长骨段',()=>{
  const rig=makeRig()
  for(const limb of rig.limbs){
    const {arm,elbow,hand,sign}=limb
    const target=new T.Vector3(78*sign,812,208)
    for(const ratio of [.85,1,1.15]){
      arm.position.x=sign*130*ratio
      elbow.position.y=-skeleton.upperArm*ratio
      hand.position.y=-skeleton.forearm*ratio
      arm.rotation.set(.15,0,sign*.12)
      elbow.rotation.set(-.6,sign*.08,0)
      rig.root.updateMatrixWorld(true)
      const upper=origin(elbow).distanceTo(origin(arm)),lower=socket(hand).distanceTo(origin(elbow))
      const contact=reach(limb,target)
      assert.ok(contact.distanceTo(target)<1e-6)
      reach(limb,target.clone().add(new T.Vector3(1200*sign,0,0)))
      assert.ok(Math.abs(origin(elbow).distanceTo(origin(arm))-upper)<1e-6)
      assert.ok(Math.abs(socket(hand).distanceTo(origin(elbow))-lower)<1e-6)
      assert.ok(socket(hand).distanceTo(origin(arm))<upper+lower)
    }
  }
})

test('全部日常动作在现有骨架和不同肢长下产生有效关节变换',()=>{
  const world=newHousehold(0,true)
  world.tick(1/60)
  for(const model of modelIds){
    const source=world.all.find(p=>p.profile.appearance.model===model)??world.people.gu.person
    const rig=makeRig(model)
    for(const ratio of [.85,1,1.15]){
      for(const limb of rig.limbs){
        limb.arm.scale.y=limb.thigh.scale.y=ratio
        limb.shin.scale.y=limb.elbow.scale.y=1/ratio
      }
      for(const task of Object.keys(actions)){
        const person={...source,task,gesture:null,elapsed:2.1,active:null}
        rig.update(person,1/30)
        rig.root.updateMatrixWorld(true)
        rig.root.traverse(node=>assert.ok(node.matrixWorld.elements.every(Number.isFinite),model+' · '+task))
      }
    }
  }
})

test('俯视和观察使用同一帧，左右手从口袋到收回不换侧或改写角色',()=>{
  const world=newHousehold(8,true)
  world.tick(.01)
  for(const side of ['left','right']){
    const p={...world.people.gu.person,phoneHand:side,gesture:'phone'}
    const daily=makeRig(),close=makeRig(),index=handIndex(phoneSide(p))
    const snapshot=()=>JSON.stringify([p.profileId,p.profile,p.traits,p.effect,p.memory,p.phoneHand,p.gait])
    const before=snapshot(),phases=new Set()
    const animate=inspectionGesture({...close,neck:close.head},side,(hand,sign)=>{
      const device=new T.Group()
      hand.add(device)
      return mountPhone(device,sign)
    })
    for(let i=0;i<210;i++){
      if(i===130)p.gesture=null
      stepPhone(p,.05)
      if(!p.phonePose)break
      const frame=p.phonePose
      assert.ok(Object.isFrozen(frame))
      if(!i)assert.throws(()=>{frame.pose=42},TypeError)
      phases.add(frame.phase)
      daily.update(p,.05)
      close.head.rotation.set(0,0,0)
      close.spine.rotation.set(0,0,0)
      animate(frame,i*.05,true)
      assert.equal(animate.phase,frame.phase)
      assert.equal(daily.handset.parent,daily.limbs[index].hand)
      if(frame.phase==='present')assert.equal(animate.presented()?.parent,close.limbs[index].hand)
      assert.equal(snapshot(),before)
    }
    assert.deepEqual([...phases],['reach','draw','look','tap','wait','swipe','check','turn','present','stow'])
    assert.equal(p.phonePose,undefined)
    const broken=inspectionGesture({...close,neck:close.head},side,()=>new T.Group())
    assert.throws(()=>broken({phase:'draw',pose:1},1,true),/手机/)
  }
})
