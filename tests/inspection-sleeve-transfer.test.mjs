import {test} from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import * as T from 'three'

registerHooks({resolve:(id,ctx,next)=>next(id==='/three/three.module.js'?'three':id,ctx)})
const {actorRig}=await import('../src/render/actor-rig.js')
const {form,joint}=await import('../src/render/sculpt.js')
const {sleeves}=await import('../src/render/miniature-costume.js')
const {sleeveFit}=await import('../src/render/inspection-fit.js')
const {elbowJoin,tailorSleeve}=await import('../portrait-studio/coat-cut.js')
const {offerHand}=await import('../src/render/inspection-transfer.js')
const {dressingMotion}=await import('../src/render/inspection-dressing.js')

// 使用观察模型的上、下袖和独立袖口节点。每片衣料保留自己的材质，
// 这样可找到穿脱中的对应网格，不依赖摆件数量或子节点顺序。
function wearer(){
  const {root,spine,limbs}=actorRig(new T.Group(),'gu')
  const outer=joint(spine),cuffs=[]
  outer.userData.part='coat'
  const tunic=form(outer,0x444444,[[-84,130],[45,123],[221,123],[321,128],[372,78]])
  const cut=(parent,key,rows,sign,fold)=>form(parent,new T.MeshBasicMaterial(),rows,fold)
  for(const limb of limbs){
    const {arm,elbow,sign}=limb
    const upper=joint(arm),forearm=joint(elbow)
    cuffs.push(upper,forearm)
    const {top,lower,thumb}=sleeves({...limb,arm:upper,elbow:forearm},'gu',{cut})
    limb.thumb=thumb
    limb.sleeve={top,lower}
    // 皮肤留在手腕，穿脱副本只包含衣料。
    for(const child of [...forearm.children])if(child!==lower)forearm.remove(child)
    sleeveFit(upper,forearm,sign,top)
    for(const mesh of [top,lower]){
      const geo=mesh.geometry
      geo.setAttribute('patternPoint',geo.attributes.position.clone())
      tailorSleeve(mesh,sign,mesh===lower)
    }
    limb.join=elbowJoin(top,lower,elbow,0)
  }
  const change=dressingMotion(spine,outer,tunic,[],null,cuffs,limbs,{})
  function pose(){
    for(const {arm,elbow,hand,sign,join} of limbs){
      arm.rotation.set(.063,sign*.07,sign*.081)
      elbow.rotation.set(-.34,-sign*.12,0,'YXZ')
      hand.rotation.set(0,sign*.25,-sign*.13)
      join()
    }
  }
  function visibleSleeve({top,lower},released){
    const moving=spine.children.find(node=>node!==outer&&node.userData.part==='coat'&&node.visible)
    assert.equal(outer.visible,!released)
    assert.equal(!!moving,released)
    if(!moving)return {top,lower}
    const copy=piece=>moving.children.find(mesh=>mesh.material===piece.material)
    return {top:copy(top),lower:copy(lower)}
  }
  function check(label,released=false){
    root.updateMatrixWorld(true)
    for(const {sleeve,sign} of limbs){
      const {top,lower}=visibleSleeve(sleeve,released)
      assert.ok(top?.visible&&lower?.visible,label+' 缺少可见袖管')
      checkRing(top,lower,label+' 侧 '+sign)
    }
  }
  return {limbs,pose,change,check}
}

// 两片裁片使用不同的非等比缩放，世界法线必须用逆转置矩阵。
function checkRing(top,lower,label){
  const columns=32
  const end=lower.geometry.attributes.position.count-columns
  const a=new T.Vector3(),b=new T.Vector3()
  const upper=new T.Matrix3().getNormalMatrix(top.matrixWorld)
  const forearm=new T.Matrix3().getNormalMatrix(lower.matrixWorld)
  let gap=0,split=0
  for(let i=0;i<columns;i++){
    a.fromBufferAttribute(top.geometry.attributes.position,i).applyMatrix4(top.matrixWorld)
    b.fromBufferAttribute(lower.geometry.attributes.position,end+i).applyMatrix4(lower.matrixWorld)
    gap=Math.max(gap,a.distanceTo(b))
    a.fromBufferAttribute(top.geometry.attributes.normal,i).applyNormalMatrix(upper)
    b.fromBufferAttribute(lower.geometry.attributes.normal,end+i).applyNormalMatrix(forearm)
    assert.ok(a.lengthSq()>.99&&b.lengthSq()>.99,label+' 接缝法线无效')
    split=Math.max(split,a.distanceTo(b))
  }
  assert.ok(gap<.00003&&split<.00003,label+' 最大裂缝 '+gap+'，法线差 '+split)
}

for(const side of [-1,1]){
  test('递包、松手回收及递衣后的肘部接缝连续，交接侧 '+side,()=>{
    const {limbs,pose,check}=wearer()
    const giver=limbs.find(limb=>limb.sign===side)
    for(const part of ['pack','coat']){
      for(const progress of [0,.3,.6,.78,.87,.93,.99,1]){
        pose()
        const rest=giver.elbow.quaternion.clone()
        const hand=offerHand(limbs,{side,part,progress},part==='pack'?()=>{}:undefined)
        assert.equal(hand,giver.hand)
        if(progress===.78)assert.ok(giver.elbow.quaternion.angleTo(rest)>.1)
        if(progress===1)assert.ok(giver.elbow.quaternion.angleTo(rest)<1e-6)
        check(part+' '+progress)
      }
    }
  })

  test('脱下、提住和重新穿上外套时可见袖管接缝连续，持衣侧 '+side,()=>{
    const {pose,change,check}=wearer()
    const steps=[0,.1,.2,.3,.45,.6,.7,.8,.95,1]
    for(const progress of [...steps,...steps.toReversed()]){
      pose()
      change(progress,side,false)
      check('穿脱 '+progress,progress>0)
    }
  })
}
