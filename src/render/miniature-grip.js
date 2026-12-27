import * as T from '/three/three.module.js'
import {grip} from './actor-contacts.js'
import {stockTop} from './long-prop.js'
import {stockCloth} from './stock-cloth.js'

const {cos,sin,abs,max,min,hypot}=Math
const {smoothstep,clamp}=T.MathUtils

// The miniature is in 1100-unit space. Fit the mesh after the shared action
// has positioned the joints. No animation time, character ID or extra pose.
function skin(node){
  const geo=node.geometry
  const pos=geo.attributes.position,rest=pos.array.slice()
  const toPart=new T.Matrix4(),toLocal=new T.Matrix4(),v=new T.Vector3()
  function write(part,warp,blend=1){
    toPart.copy(part.matrixWorld).invert().multiply(node.matrixWorld)
    toLocal.copy(toPart).invert()
    for(let i=0;i<pos.count;i++){
      v.fromArray(rest,3*i).applyMatrix4(toPart)
      warp(v,rest[i*3],rest[i*3+1],rest[i*3+2])
      v.applyMatrix4(toLocal)
      if(blend<1)v.lerp(previous.fromBufferAttribute(pos,i),1-blend)
      pos.setXYZ(i,v.x,v.y,v.z)
    }
    finish()
  }
  const previous=new T.Vector3()
  function finish(){
    pos.needsUpdate=true
    geo.computeVertexNormals()
    geo.computeBoundingSphere()
    node.userData.fitTrim?.()
  }
  return {node,rest,write,restore(){pos.array.set(rest);finish()}}
}

function bind({palm,digits,thenar,cuff}){
  const meshes=[]
  const add=node=>{
    const part=skin(node)
    meshes.push(part)
    return part
  }
  const fingers=digits.map(({pad,plate,length})=>({
    pad:add(pad),plate,length
  }))
  return {palm:add(palm),thumb:add(thenar),fingers,cuff:cuff.map(add),restore(){
    for(const mesh of meshes)mesh.restore()
    for(const {plate} of fingers){plate.matrixAutoUpdate=true;plate.updateMatrix()}
  }}
}

// Convex support of the receiver, timber and round barrel about y=7.
// Keep the contact layer outside the steel, including between knuckles.
function surface(ny,nz){
  return max(18.9*abs(nz)+(ny>0?16:-20)*ny,12*ny+9.4,22*nz-ny)
}

function carrying(limb,model,prop){
  const {hand}=limb
  const toProp=new T.Matrix4().copy(prop.matrixWorld).invert().multiply(hand.matrixWorld)
  const wrist=new T.Vector3().setFromMatrixPosition(toProp)
  const anchor=new T.Vector3(...grip).applyMatrix4(toProp)
  const phase=clamp(Math.atan2(wrist.z,wrist.y+2),-1.93,.18)
  const ny=cos(phase),nz=sin(phase)
  const clearance=surface(ny,nz)
  const push=max(0,clearance+21-(wrist.y-7)*ny-wrist.z*nz)
  wrist.y+=ny*push;wrist.z+=nz*push
  // Let the cuff follow the heel of the hand, fading before the elbow.
  for(const sleeve of model.cuff)sleeve.write(prop,(v,x,y)=>{
    const weight=smoothstep(-y,72,180)
    const offset=max(push*weight,clearance-(v.y-7)*ny-v.z*nz)
    v.y+=ny*offset;v.z+=nz*offset
  })
  const sign=Math.sign(hand.scale.z)
  const count=limb.fingers[4].visible?5:4
  const span=count*7
  const cx=max(span+2,anchor.x)
  function wrap(v,x,angle,thickness){
    const a=phase+angle,y=cos(a),z=sin(a)
    const r=surface(y,z)+thickness
    v.set(x,7+r*y,r*z)
  }
  const target=new T.Vector3()
  model.palm.write(prop,(v,x,y,z)=>{
    const heel=smoothstep(y,-48,3)
    const t=clamp((-y-5)/50,0,1)
    wrap(v,cx+sign*z*span/30,t*1.05-.51,15-x*.73)
    // Match the wrist ring to the sleeve, not to the rotation of the prop.
    target.set(x,y,z).applyMatrix4(toProp)
    target.y+=ny*push;target.z+=nz*push
    v.lerp(target,heel)
    const gap=max(0,clearance-(v.y-7)*ny-v.z*nz)*heel
    v.y+=ny*gap;v.z+=nz*gap
  })
  model.thumb.write(prop,(v,x,y,z)=>{
    const t=clamp(-y/46,0,1)
    wrap(v,cx-sign*(span*.68-9*t-z),-.14-1.55*t,13-3*t+x*.83)
  })
  for(const [i,{pad,plate,length}] of model.fingers.entries()){
    if(i>=count)break
    const axis=cx+sign*(i-(count-1)/2)*14
    const angle=y=>.34-y/25
    pad.write(prop,(v,x,y,z)=>{
      const t=clamp(-y/length,0,1)
      const curl=t>.6?3+(t-.6)*25:t*5
      wrap(v,axis+sign*z,angle(y),8.3-.86*(x+curl))
    })
    const a=angle(10-length)
    const centre=new T.Vector3()
    wrap(centre,axis,a,14)
    const basis=new T.Matrix4().makeRotationX(phase+a)
    basis.multiply(new T.Matrix4().makeRotationZ(Math.PI/2))
    basis.multiply(new T.Matrix4().makeRotationX(Math.PI/2))
    basis.scale(plate.scale).setPosition(centre)
    plate.matrixAutoUpdate=false
    plate.matrix.copy(plate.parent.matrixWorld).invert().multiply(prop.matrixWorld).multiply(basis)
    plate.matrixWorldNeedsUpdate=true
  }
}

// The loose hand passes both the stock and the bent knee during a lift.
// Displace the whole palm with its nails, feathering along the forearm.
function support(limb,model,prop){
  const {hand,thigh}=limb
  // Updating the wrist chain does not visit the other branch at the
  // pelvis. Sample this step's knee, even before the first render pass.
  thigh.updateWorldMatrix(true,false)
  const propInverse=new T.Matrix4().copy(prop.matrixWorld).invert()
  const toProp=new T.Matrix4().multiplyMatrices(propInverse,hand.matrixWorld)
  const kneeToProp=new T.Matrix4().multiplyMatrices(propInverse,thigh.matrixWorld)
  const toThigh=new T.Matrix4().copy(kneeToProp).invert().multiply(toProp)
  const centre=new T.Vector3(10,-68,8).applyMatrix4(toThigh)
  const shift=new T.Vector3()
  const radius=hypot(centre.x,centre.z)
  if(radius<103&&centre.y<20&&centre.y>-355){
    shift.set(centre.x,0,centre.z).normalize().multiplyScalar(103-radius)
    shift.applyMatrix3(new T.Matrix3().setFromMatrix4(kneeToProp))
  }
  // Sweep the visible fingertips against the top and the rear edge of
  // the stock. The elbow is behind the wood as the hand withdraws.
  const probe=new T.Vector3(),matrix=new T.Matrix4()
  let lift=0
  function contact({node,rest}){
    matrix.copy(propInverse).multiply(node.matrixWorld)
    for(let i=0;i<rest.length;i+=3){
      const {x,y,z}=probe.fromArray(rest,i).applyMatrix4(matrix).add(shift)
      const top=clamp(22-(x+118)*.26,15,22)
      lift=max(lift,min(top+1-y,(z+18)*1.85,(x+252)*3,(-x-42)*3,(42-z)*3))
    }
  }
  contact(model.palm)
  contact(model.thumb)
  for(const {pad} of model.fingers)if(pad.node.parent.visible)contact(pad)
  shift.y+=lift;shift.z-=lift/1.85
  const move=v=>v.add(shift)
  for(const sleeve of model.cuff)sleeve.write(prop,(v,x,y)=>v.addScaledVector(shift,smoothstep(-y,52,179)))
  model.palm.write(prop,move)
  model.thumb.write(prop,move)
  for(const {pad,plate} of model.fingers){
    pad.write(prop,move)
    plate.updateMatrix()
    const local=new T.Matrix4().copy(plate.parent.matrixWorld).invert().multiply(prop.matrixWorld)
    const delta=shift.clone().applyMatrix3(new T.Matrix3().setFromMatrix4(local))
    plate.matrixAutoUpdate=false
    plate.matrix.setPosition(delta.add(plate.position))
    plate.matrixWorldNeedsUpdate=true
  }
}

// The heel meets the cuff at the solved wrist. Four fingers follow the
// outside fold, with the thumb opposed on the far side of the wood.
function wipe(limb,model,prop,{x:cx,pressure}){
  const side=Math.sign(limb.hand.scale.z)
  const count=limb.fingers[4].visible?5:4
  const wrist=new T.Matrix4().copy(prop.matrixWorld).invert().multiply(limb.hand.matrixWorld)
  const ref=new T.Vector3()
  // Clear the far edge before curling. The blend below scales this lift
  // by pressure, so both endpoints stay on their original contact marks.
  const lift=84*(1-pressure)
  model.palm.write(prop,(p,x,y,z)=>{
    const t=clamp(-y/52,0,1),u=cx+side*z*(count===5?1.08:.9)-7*(1-t)
    ref.set(x,y,z).applyMatrix4(wrist)
    p.set(u,stockTop(u)+20+.74*x+4*sin(t*Math.PI)+lift,-33+48*t).lerp(ref,smoothstep(y,-32,2))
  },pressure)
  model.thumb.write(prop,(p,x,y,z)=>{
    const t=clamp(-y/45,0,1),u=cx+side*(19+17*t+z*.82)
    p.set(u,stockTop(u)+15-19*t+.77*x+lift,-27-6*t)
  },pressure)
  const nail=new T.Matrix4(),inv=new T.Matrix4()
  for(const [i,{pad,length,plate}] of model.fingers.entries()){
    if(i>=count)break
    const axis=cx+side*((count-1)/2-i)*13.6
    function curve(p,x,y,z){
      const t=clamp(-y/length,0,1),a=min(1,t/.63)*Math.PI*.5
      const u=axis+side*z-2*t
      const depth=13+(16+x)*sin(a)+max(0,t-.63)*3
      p.set(u,stockTop(u)-2+(16+x)*cos(a)-max(0,t-.63)*length+lift,depth)
    }
    pad.write(prop,(p,x,y,z)=>{
      const t=clamp(-y/length,0,1)
      const offset=t>.60?3+(t-.6)*25:t*5
      curve(p,(x-offset)*.81,y,z)
    },pressure)
    curve(ref,6,10-length,0)
    nail.makeRotationY(-Math.PI/2).scale(plate.scale).setPosition(ref)
    inv.copy(plate.parent.matrixWorld).invert().multiply(prop.matrixWorld).multiply(nail)
    if(pressure===1)plate.matrix.copy(inv)
    else for(let j=0;j<16;j++)plate.matrix.elements[j]+=pressure*(inv.elements[j]-plate.matrix.elements[j])
    plate.matrixAutoUpdate=false
    plate.matrixWorldNeedsUpdate=true
  }
}

export function miniatureGrip({limbs,rifle},hands){
  let models
  const cloth=stockCloth(rifle)
  return ()=>{
    const motion=rifle.visible&&rifle.userData.wipe
    cloth(motion)
    if(!rifle.visible){
      if(models)for(const model of models)model.restore()
      models=null
      return
    }
    models??=hands.map(bind)
    rifle.updateWorldMatrix(true,false)
    for(const limb of limbs)limb.elbow.updateWorldMatrix(true,true)
    carrying(limbs[1],models[1],rifle)
    if(!motion||motion.pressure<1)support(limbs[0],models[0],rifle)
    else for(const sleeve of models[0].cuff)sleeve.restore()
    if(motion)wipe(limbs[0],models[0],rifle,motion)
  }
}
