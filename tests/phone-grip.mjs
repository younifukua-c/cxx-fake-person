import {registerHooks} from 'node:module'
import {readFile} from 'node:fs/promises'
import {strict as assert} from 'node:assert'
import * as T from 'three'

registerHooks({resolve:(id,ctx,next)=>next(id==='/three/three.module.js'?'three':id,ctx)})
const {handsetGrip}=await import('../portrait-studio/phone-grip.js')
const {sixDigitMesh}=await import('../portrait-studio/sixth.js')
const {actorRig,handAnatomy}=await import('../src/render/actor-rig.js')
const {mountPhone,inspectionGesture}=await import('../src/render/inspection-gesture.js')
const source=JSON.parse(await readFile(process.env.WRIST_MESH||'E:/temp/Pineveil/Studio/wrist.json'))
const box=(a,b)=>new T.Box3(new T.Vector3(...a),new T.Vector3(...b))
const solids=[
  box([-27.5,-55,-3.8],[27.5,55,4.28]),
  box([-28.1,16,-1.1],[-27,28,1.1]),box([27,18,-1.1],[28.1,26,1.1]),
  box([13,29,-5.8],[23,50,-3.7])
]
let tested=0
for(const mesh of [source,sixDigitMesh(source)])
for(const crookedThumb of [false,true])for(const swappedHands of [false,true])for(const sign of [1,-1]){
  const device=mountPhone(new T.Group(),sign),q=device.quaternion.clone().invert()
  device.visible=false
  const pos=new T.Float32BufferAttribute(mesh.xyz,3)
  if(sign<0)for(let i=0;i<pos.count;i++)pos.setX(i,-pos.getX(i))
  const rest=pos.array.slice(),grip=handsetGrip(pos,mesh,device,sign,crookedThumb)
  const points=Array.from({length:pos.count},()=>new T.Vector3())
  const triangle=new T.Triangle()
  const rig=actorRig(new T.Group(),'gu'),side=sign===1?'left':'right'
  const {hand,arm,elbow}=rig.limbs.find(l=>l.sign===sign)
  arm.position.set(122*sign,312,3)
  elbow.position.x=24*sign
  const animate=inspectionGesture({...rig,neck:rig.head},side,h=>{h.add(device);return device})
  handAnatomy(hand,{swappedHands})
  const wrist=new T.Quaternion()
  let contact
  hand.userData.holdPhone=(_,a,touch)=>{
    contact=touch
    wrist.copy(hand.quaternion)
    if(swappedHands){wrist.x*=-1;wrist.y*=-1}
    grip(a,wrist,touch)
  }
  const normal=new T.Vector3(),rotation=new T.Quaternion(),down=new T.Vector3(0,-1,0)
  for(const [desk,delta,end] of [[true,-20,170],[false,95,170],[true,-150,39],[false,30,77]]){
    animate.reset()
    let previous,fromPocket=false
    const swipes=[]
    let tapped=false
    for(let frame=0;frame<end+90;frame++){
      for(const bone of [hand,arm,elbow,rig.head,rig.spine])bone.quaternion.identity()
      animate(frame<end?'phone':null,frame/30,desk,delta,desk?Math.sin(frame/33)*1.25:0)
      if(!device.visible)continue
      tested++
      device.getWorldQuaternion(rotation)
      if(previous)assert.ok(previous.angleTo(rotation)<.34,'abrupt turn at frame '+frame)
      previous=rotation.clone()
      if(!fromPocket){
        fromPocket=true
        const center=rig.spine.worldToLocal(device.getWorldPosition(new T.Vector3()))
        assert.ok(Math.abs(center.x*sign-113)<8&&Math.abs(center.y-20)<10&&Math.abs(center.z-59)<9,'starts at coat pocket')
      }
      assert.ok(down.angleTo(normal.copy(down).applyQuaternion(hand.quaternion))<.20,'wrist bend')
      if(frame===162&&end>162){
        assert.equal(animate.presented(),device)
        const facing=normal.set(0,0,1).applyQuaternion(rotation)
        assert.ok(facing.z>(desk?.59:.70),'display faces forward even when following the viewer')
        assert.ok(normal.set(0,1,0).applyQuaternion(rotation).y>.8)
        if(!swappedHands){
          const bend=rig.spine.worldToLocal(elbow.getWorldPosition(new T.Vector3()))
          const cuff=rig.spine.worldToLocal(hand.getWorldPosition(new T.Vector3()))
          assert.ok(bend.x*sign>110&&bend.x*sign<178,'elbow stays beside the ribs')
          assert.ok(cuff.z-bend.z>60&&Math.abs(cuff.x-bend.x)<67,'reach forward, not sideways')
        }
      }
      points.forEach((p,i)=>p.fromBufferAttribute(pos,i).sub(device.position).applyQuaternion(q).multiply(device.scale))
      if(contact?.press>.99&&!crookedThumb&&!swappedHands){
        const pad=points.filter((p,i)=>mesh.weights[5*i]>.6&&Math.abs(p.x)<25&&p.z>0&&p.z<5.1)
        assert.ok(pad.length,'thumb touches the active glass while pressed')
        if(contact.phase==='tap')tapped=true
        if(contact.phase==='swipe')swipes.push(pad.reduce((n,p)=>n+p.y,0)/pad.length)
      }
      if(frame===162){
        // A hand floating off the rim is just as misleading as penetration.
        const gap=Array(5).fill(Infinity)
        points.forEach((p,i)=>{
          for(let digit=0;digit<5;digit++){
            if(mesh.weights[5*i+digit]>.5&&-mesh.xyz[i*3+1]>[48,74,77,75,68][digit])
              gap[digit]=Math.min(gap[digit],solids[0].distanceToPoint(p))
          }
        })
        assert.ok(gap.every(d=>d<1),gap.join(','))
        if(mesh.base){
          const sixth=points.slice(mesh.base,mesh.base+mesh.vertices.length)
          assert.ok(Math.min(...sixth.map(p=>solids[0].distanceToPoint(p)))<1)
          assert.ok(sixth.every(p=>p.y<-30))
        }
        const thumb=points.filter((_,i)=>mesh.weights[5*i]>.5&&-mesh.xyz[i*3+1]>65)
        assert.ok(thumb.length>0&&thumb.every(p=>p.x*sign*(swappedHands?1:-1)>15))
        // Check world handedness, including both reflections in a swapped
        // grip. A camera orbit must never choose the opposite wrist.
        const tip=points.findIndex((_,i)=>mesh.weights[5*i]>.5&&-mesh.xyz[3*i+1]>65)
        const thumbWorld=hand.localToWorld(new T.Vector3().fromBufferAttribute(pos,tip))
        const center=device.getWorldPosition(new T.Vector3())
        assert.ok((thumbWorld.x-center.x)*sign*(swappedHands?1:-1)>0)
      }
      for(let j=0;j<mesh.index.length;j+=3){
        triangle.set(points[mesh.index[j]],points[mesh.index[j+1]],points[mesh.index[j+2]])
        for(const solid of solids)if(solid.intersectsTriangle(triangle)){
          assert.fail(JSON.stringify({side,desk,delta,frame,j,center:triangle.getMidpoint(new T.Vector3()).toArray()}))
        }
      }
    }
    assert.ok(fromPocket)
    if(end>162&&!crookedThumb&&!swappedHands){
      assert.ok(tapped&&swipes.length>5)
      assert.ok(swipes.at(-1)-swipes[0]>12,'thumb moves up the glass')
    }
    assert.equal(device.visible,false)
  }
  assert.deepEqual(pos.array,rest)
}
console.log('PASS',tested,'visible frames, both grips clear the case, glass, keys, camera and release exactly')
