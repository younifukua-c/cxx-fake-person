import {registerHooks} from 'node:module'
import assert from 'node:assert/strict'
import * as T from 'three'

registerHooks({resolve:(id,ctx,next)=>next(id==='/three/three.module.js'?'three':id,ctx)})
const {actorRig}=await import('../src/render/actor-rig.js')
const {newHousehold}=await import('../src/core/household.js')
const {sleeves}=await import('../src/render/miniature-costume.js')
const {form,batchParts}=await import('../src/render/sculpt.js')
const {kitchenTools}=await import('../src/render/miniature-kitchen.js')
const cloth={cut:(group,key,rows,sign,fold)=>form(group,new T.MeshBasicMaterial(),rows,fold)}
const v=new T.Vector3(),edge=new T.Vector3(),bowlPoint=new T.Vector3(),relative=new T.Matrix4()
const results={}
let frames=0

// Distances in the unscaled 1100-unit miniature, before camera projection.
// The bowl is treated as solid, so a fingertip inside it also fails.
function gap({x,y,z},dish){
  if(!dish)return Math.max(Math.hypot(x,y)-(z>=37?9:8),Math.abs(z)-45)
  const radius=y<-21?43+(y+28)*11/7:y<-5?54+(y+21)*14/16:Math.min(79.4,68+(y+5)*11/29)
  return Math.max(Math.hypot(x,z)-radius,-28-y,y-30)
}

const world=newHousehold(0,true)
world.tick(.05)
for(const p of world.all){
  const id=p.profile.appearance.model
  const rig=actorRig(new T.Group(),id)
  const parts=rig.limbs.map(l=>sleeves(l,id,cloth))
  batchParts(rig.root)
  const kitchen=kitchenTools(rig,parts)
  const spoon=rig.spine.getObjectByName('mealSpoonHandle')
  p.daily=true;p.gait.seat=0;p.seatTask=null;p.seat=null;p.holding=false
  for(const job of ['eat','carry','serve','dishes','cut','stir']){
    const dish=job!=='cut'&&job!=='stir'
    const item=dish?rig.bowl:job==='cut'?rig.knife:rig.ladle
    p.task=job
    p.gait.seat=job==='eat'?1:0
    for(let n=0;n<120;n++){
      p.elapsed+=1/30;p.heading=p.target=p.gaze=n*Math.PI/60
      kitchen.prepare()
      rig.update(p,1/30)
      kitchen.fit()
      rig.root.updateWorldMatrix(true,true)
      assert.ok(item.visible)
      assert.equal(spoon.parent.visible,job==='eat')
      for(const [i,hand] of parts.entries()){
        if(!dish&&i)continue
        const utensil=job==='eat'&&i===0?spoon:null
        const intoBowl=utensil&&item.matrixWorld.clone().invert().multiply(utensil.matrixWorld)
        const info=results[utensil?'spoon':job]??={closest:Infinity,farthest:-Infinity}
        let distance=Infinity
        for(const part of [hand.palm,hand.thenar,hand.thenar.children[0],...hand.digits.slice(0,4).flatMap(d=>[d.pad,d.plate])]){
          const pos=part.geometry.attributes.position
          relative.copy((utensil??item).matrixWorld).invert().multiply(part.matrixWorld)
          function sample(){
            if(utensil)assert.ok(gap(bowlPoint.copy(v).applyMatrix4(intoBowl),true)>=-.1,'Spoon hand in bowl')
            const d=utensil?Math.max(Math.hypot(v.x,v.z)-(4+2*v.y),(Math.abs(v.y)-.5)*utensil.scale.y):gap(v,dish)
            distance=Math.min(distance,d)
            if(d<info.closest){
              info.closest=d
              info.peak=[id,n,i,...v.toArray().map(Math.round)]
            }
          }
          for(let j=0;j<pos.count;j++){
            v.fromBufferAttribute(pos,j).applyMatrix4(relative)
            sample()
          }
          // Check long edges as well as vertices. A tool can pass through
          // the middle of a triangle even with both ends outside the wood.
          if(n%20===0){
            const index=part.geometry.index.array
            for(let j=0;j<index.length;j++){
              const next=j%3===2?j-2:j+1
              edge.fromBufferAttribute(pos,index[next])
              for(const f of [.25,.5,.75]){
                v.fromBufferAttribute(pos,index[j]).lerp(edge,f).applyMatrix4(relative)
                sample()
              }
            }
          }
        }
        info.farthest=Math.max(info.farthest,distance)
      }
      frames++
    }
  }
}
console.log(JSON.stringify(results))
for(const [job,{closest,farthest}] of Object.entries(results)){
  assert.ok(closest>=-.1,job+' surface overlap '+closest)
  assert.ok(farthest<=3,job+' contact gap '+farthest)
}
console.log('PASS',frames,'frames, seated spoon grip, bowl rims and tool handles')
