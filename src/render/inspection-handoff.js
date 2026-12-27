import * as T from '/three/three.module.js'
import {detachablePack} from './inspection-dressing.js'
import {detailHand} from './inspection-hands.js'
import {joint,form} from './sculpt.js'
import {offerHand,curlGrip,palmGrip,fabricGrip,gripWeight,handleRadius} from './inspection-transfer.js'
import {gripLoop} from './inspection-motion-hands.js'

const {smoothstep:ease}=T.MathUtils

function rolledCuff(hand,row){
  const sleeve=new T.MeshStandardMaterial({color:0x383344,roughness:.87,vertexColors:true})
  const cuff=form(hand,sleeve,[row(146,37,42,27,78),row(149,41,47,28,80),
    row(153,43,49,30,83),row(158,44,50,31,88),row(161,41,47,32,90),
    row(164,44,49,33,94),row(167,45,50,34,97),row(171,43,49,35,99),
    row(181,49,53,39,105),row(193,51,60,45,117),row(211,48,65,53,138),
    row(222,56,66,61,154),row(249,59,69,77,188),row(273,57,70,99,218),
    row(286,60,72,116,237),row(302,60,74,127,259)],.063,48)
  const p=cuff.geometry.attributes.position
  const color=new T.BufferAttribute(new Float32Array(p.count*3),3)
  for(let i=0;i<p.count;i++){
    const y=p.getY(i),fold=Math.sin(p.getX(i)*.062+p.getZ(i)*.043)
    const shade=1+.08*fold-.38*(1-ease(y,146,153))-.32*(1-ease(Math.abs(y-161),0,5))
    p.setY(i,y+fold*3)
    color.setXYZ(i,shade,shade,shade)
  }
  cuff.geometry.setAttribute('color',color)
  cuff.geometry.computeVertexNormals()
}

function receivingHand(spine,viewer,sign){
  const hand=joint(spine),thumb=joint(hand)
  hand.userData.part='receivingHand'
  const fingers=Array.from({length:4},(_,i)=>joint(hand,0,-49,21-i*14))
  // The keeper wears rolled sleeves. Carry the forearm through the lower
  // edge of the view, with the cuff above the elbow and the wrist exposed.
  const row=(y,w,d,down,out)=>[y,w,d,out,-sign*down]
  detailHand({hand,thumb,sign,fingers},viewer.id,[
    row(14,17.5,21,0,1),row(21,17.8,21,.4,3),row(30,18.3,21.6,.9,6),
    row(39,19,22.3,1.6,10),row(50,20,23.5,2.7,16),row(64,21.5,25.1,4.2,24),
    row(82,24.5,28.5,7,35),row(100,28.5,33,11,46),row(115,32,36,15,56),
    row(128,34,38,20,65),row(149,35,40,28,81),row(166,33,39,34,96),
    row(182,31,35,37,104)],viewer.profile.appearance.skinColor)
  rolledCuff(hand,row)
  return {sign,hand,thumb,fingers}
}

function takeHandle(limb,anchor,taking,grasp){
  const {hand,sign,thumb}=limb
  const tilt=-.59-.13*(1-taking),up=Math.sin(tilt),forward=Math.cos(tilt)
  hand.quaternion.setFromRotationMatrix(new T.Matrix4().set(
    0,0,sign,0,sign*forward,up,0,0,-sign*up,forward,0,0,0,0,0,1))
  const pad=palmGrip(new T.Vector3(),sign).applyQuaternion(hand.quaternion)
  hand.position.copy(anchor).sub(pad)
  hand.position.x+=sign*161*(1-taking)
  hand.position.y-=550*(1-taking)
  hand.position.z+=244*(1-taking)
  thumb.rotation.set(-.46,-sign*.35,-sign*.33)
  for(const [i,finger] of limb.fingers.entries())finger.rotation.set((i-1.5)*.08,0,-sign*.18)
  curlGrip(limb,grasp)
}

// The actor and keeper meet at a grip in the wearer's spine coordinates.
// The original gear remains attached to the shared rig for the next frame.
export function inspectionHandoff(person){
  const {spine,limbs}=person.rig
  const outer=spine.children.find(o=>o.userData.part==='coat')
  const pack=outer?.children.find(o=>o.userData.part==='pack')
  const grip=new T.Vector3(),travel=new T.Vector3()
  const receivers=new Map()
  let moving,receiver,held,display,releaseGrip
  function reset(){
    if(receiver)receiver.hand.visible=false
    if(moving)moving.layer.visible=false
    if(held){pack.visible=!outer.userData.noBag;held=false}
    if(display){display.visible=true;display=null}
    if(releaseGrip){releaseGrip();releaseGrip=null}
  }
  function pose(frame,{hasReceiver=false}={}){
    if(!frame)return
    const {viewer,part,progress:u,remove}=frame
    const support=person.rig.rifle.visible&&person.rig.rifle.children.length?limbs[1]:null
    const side=support?limbs[0].sign:frame.side
    const offering=support?{...frame,side}:frame
    const bag=part==='pack'
    if(bag&&(!pack||outer.userData.noBag))return
    const taking=ease(u,.56,.805),release=ease(u,.835,1)
    person.neck.rotation.x+=.14*Math.sin(Math.PI*u)
    if(bag){
      moving??=detachablePack(spine,pack,limbs)
      held=true
      pack.visible=false
      moving.layer.visible=u<1
      if(u===1)return
      const limb=limbs.find(l=>l.sign===side)
      const {thumb,fingers,hand}=limb
      const rotation=thumb?.rotation.clone()
      const rest=fingers.map(f=>f.rotation.clone())
      offerHand(support?[limb]:limbs,offering,palm=>moving.dress(ease(u,0,.65),palm,side,true))
      moving.handleAt(grip,-side)
      const local=point=>hand.worldToLocal(spine.localToWorld(point))
      const axis=local(grip.clone()).sub(local(moving.handleAt(new T.Vector3(),side)))
      const releaseScan=gripLoop(limb,palmGrip(new T.Vector3(),side),axis,gripWeight(u),handleRadius(pack.userData.harness))
      releaseGrip=()=>{
        releaseScan?.()
        if(thumb)thumb.rotation.copy(rotation)
        fingers.forEach((f,i)=>{
          f.rotation.copy(rest[i])
          f.userData.curlHandle?.(0)
        })
      }
    }else{
      if(!remove)return
      const hand=offerHand(limbs,offering)
      person.settle(side)
      const centre=fabricGrip(grip,side)
      const weight=ease(u,.36,.54)*(1-ease(u,.835,.91))
      releaseGrip=gripLoop({hand,sign:side},centre,new T.Vector3(0,0,1),weight,11)
      spine.worldToLocal(hand.localToWorld(centre))
      grip.x-=side*57
    }
    const cargo=bag?moving.layer:remove?spine.children.find(o=>o!==outer&&o.userData.part==='coat'):null
    if(cargo&&u===1){cargo.visible=false;display=cargo}
    if(!taking||u===1)return
    // The room already contains the player's whole body and reaching arm.
    if(hasReceiver)return
    if(!receivers.has(side))receivers.set(side,receivingHand(spine,viewer,-side))
    receiver=receivers.get(side)
    receiver.hand.visible=true
    // Transfer in rig units. Changing zoom or the camera pitch during the
    // exchange must not pull the pack out of either palm.
    travel.set(0,-714*release,480*release)
    if(cargo)cargo.position.add(travel)
    takeHandle(receiver,grip.add(travel),taking,ease(u,.77,.84))
  }
  return {pose,reset,hasPack:()=>!!pack&&!outer.userData.noBag}
}
