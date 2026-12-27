import assert from 'node:assert/strict'
import {test} from 'node:test'
import {registerHooks} from 'node:module'
import * as T from 'three'
import {newHousehold} from '../src/core/household.js'
import {grip} from '../src/render/actor-contacts.js'

registerHooks({resolve:(id,ctx,next)=>next(id==='/three/three.module.js'?'three':id,ctx)})
const {longPropPose}=await import('../src/render/long-prop.js')
const {actorRig}=await import('../src/render/actor-rig.js')
const {dress,sleeves}=await import('../src/render/miniature-costume.js')
const {huntingProp}=await import('../src/render/hunting-prop.js')
const {form}=await import('../src/render/sculpt.js')
const fabric={cut(parent,key,rows,sign,fold=.036){
  const mesh=form(parent,new T.MeshBasicMaterial(),rows,fold)
  mesh.name=key
  return mesh
}}

// Sample strictly inside the wood and receiver. The bevel outside these
// profiles can touch the sleeve without the cloth passing through a solid.
function inside({x,y,z}){
  if(x>=-55&&x<=32)return y> -7&&y<20&&Math.abs(z)<15.5
  if(x< -228||x>=-56||Math.abs(z)>=14)return false
  const top=x< -178?19+(x+178)*.10:x< -118?19:x< -89?19-(x+118)*9/29:10+(x+89)*2/37
  const bottom=x< -174?-31+(x+174)*7/54:x< -103?-8+(x+103)*23/71:-8+(x+103)*2/51
  return y>bottom&&y<top
}

test('父亲清理长物、起身、巡守和重新落座，衣袖和躯干不穿入木托，掌心保持握点',()=>{
  const world=newHousehold(0,true)
  const p=world.people.dad.person,id=p.profile.appearance.model
  const {spine,pelvis,limbs,rifle,root,update}=actorRig(new T.Group(),id)
  dress(spine,pelvis,id,fabric)
  const lower=sleeves(limbs[1],id,fabric).lower
  const coat=root.getObjectByName('body')
  huntingProp(rifle)
  const gripPoint=new T.Vector3(),point=new T.Vector3(),local=new T.Matrix4()
  let seated=false,raised=false,standing=false,returning=false
  for(let f=0;f<54*60;f++){
    world.tick(1/60)
    update(p,1/60)
    const seat=p.gait.seat
    if(!rifle.visible||f%6!==0&&(seat===1||seat===0))continue
    seated||=seat===1
    raised||=seat>.1&&seat<.4
    standing||=p.task==='watch'&&seat===0
    returning||=standing&&seat>.4
    root.updateWorldMatrix(true,true)
    limbs[1].hand.localToWorld(gripPoint.set(...grip))
    rifle.worldToLocal(gripPoint)
    assert.ok(gripPoint.distanceTo(point.set(65*longPropPose(seat).lap,0,0))<.01)
    for(const mesh of [lower,coat]){
      local.copy(rifle.matrixWorld).invert().multiply(mesh.matrixWorld)
      const position=mesh.geometry.attributes.position
      for(let i=0;i<position.count;i++){
        point.fromBufferAttribute(position,i).applyMatrix4(local)
        if(inside(point))assert.fail(mesh.name+' '+p.task+' '+f+' '+point.toArray())
      }
    }
  }
  assert.ok(seated&&raised&&standing&&returning)
})
