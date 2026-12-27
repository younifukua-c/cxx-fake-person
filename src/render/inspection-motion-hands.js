import * as T from '/three/three.module.js'
import {grip} from './actor-contacts.js'
import {stockTop} from './long-prop.js'
import {joint} from './sculpt.js'

const {clamp,lerp,smoothstep}=T.MathUtils
const {abs,cos,sin,max,hypot}=Math

// The inspection scan is a continuous surface, including nails and the
// thumb web. Preserve the source UVs, palm masks and extra-digit topology.
// Do not write to the underlying hand asset used by the phone solver.
function bind(mesh){
  const {geometry}=mesh
  const {position,normal,tendon,thumb}=geometry.attributes
  const rest=position.array.slice(),normals=normal.array.slice(),flex=tendon.array.slice()
  const source=new T.Vector3(),point=new T.Vector3()
  const local=new T.Matrix4(),into=new T.Matrix4()
  function update(space,warp,clearance){
    mesh.updateWorldMatrix(true,false)
    space.updateWorldMatrix(true,false)
    into.copy(space.matrixWorld).invert().multiply(mesh.matrixWorld)
    local.copy(into).invert()
    for(let i=0;i<position.count;i++){
      source.fromArray(rest,i*3)
      point.copy(source).applyMatrix4(into)
      warp(point,source,thumb.getX(i))
      position.setXYZ(i,point.x,point.y,point.z)
    }
    const lift=clearance?.()||0
    for(let i=0;i<position.count;i++){
      point.fromBufferAttribute(position,i)
      if(lift){
        const delta=lift*smoothstep(-rest[i*3+1],0,42)
        point.y+=delta
        point.z-=delta/1.85
      }
      point.applyMatrix4(local)
      position.setXYZ(i,point.x,point.y,point.z)
    }
    position.needsUpdate=true
    geometry.computeVertexNormals()
    geometry.computeBoundingSphere()
  }
  function reset(){
    position.array.set(rest);normal.array.set(normals);tendon.array.set(flex)
    position.needsUpdate=normal.needsUpdate=tendon.needsUpdate=true
    geometry.computeBoundingSphere()
  }
  tendon.array.fill(0)
  tendon.needsUpdate=true
  return {mesh,update,reset}
}

// Depth above the palm-side skin. The open scan already curls at the
// fingertips; compensate that bend before wrapping each section.
function relief(x,d){
  return max(.9,lerp(13,7,smoothstep(d,18,65))+.84*(x-6+17*smoothstep(d,64,113)))
}

// The fitted actor has one continuous hand scan. Curl that surface rather
// than its hidden joint guides, preserving the wrist seam and nail beds.
export function gripLoop({hand,sign},centre,axis,amount,radius,stem=false){
  if(!amount)return
  let scan
  hand.traverseVisible(o=>{if(o.geometry?.attributes.tendon)scan=o})
  if(!scan)return
  const contact=bind(scan),target=new T.Vector3()
  // The roll tilts in transit. A straight wrist-space cylinder clips the
  // outside fingers even if the centre of the palm is on the loop.
  if(axis.z<0)axis.negate()
  const tilt=new T.Quaternion().setFromUnitVectors(new T.Vector3(0,0,1),axis.normalize())
  contact.update(hand,(point,{x,y,z},thumb)=>{
    const d=-y,oppose=thumb*smoothstep(d,15,44)
    // On a narrow bundle the thumb web must wrap on the wrist side
    // of the stalk. Interpolating through +PI seals the channel.
    const arc=lerp((d+centre.y)/(radius+9),(stem?-Math.PI:Math.PI)-(d-53)/19,oppose)
    const pad=lerp(relief(sign*x,d),max(1,7-.82*(sign*x+23)),oppose)
    const r=radius+pad
    target.set(sign*r*cos(arc),-r*sin(arc),lerp(z,z*.61,oppose)).applyQuaternion(tilt).add(centre)
    point.lerp(target,amount*(stem?smoothstep(d,12,35):smoothstep(d,18,51)))
  })
  return contact.reset
}

function carry(bound,prop,hand){
  prop.updateWorldMatrix(true,false)
  hand.updateWorldMatrix(true,false)
  const toProp=new T.Matrix4().copy(prop.matrixWorld).invert().multiply(hand.matrixWorld)
  const wrist=new T.Vector3().setFromMatrixPosition(toProp)
  const contact=new T.Vector3(...grip).applyMatrix4(toProp)
  const phase=clamp(Math.atan2(wrist.z,wrist.y-7),-1.88,.22)
  const center=max(14,contact.x)
  const side=Math.sign(hand.scale.z)
  const target=new T.Vector3()
  bound.update(prop,(point,{x,y,z},thumb)=>{
    const d=-y,w=smoothstep(d,2,49)
    const oppose=thumb*smoothstep(d,9,42)
    const angle=phase+lerp(-(d-11)/30,.12+(d-13)/29,oppose)
    const ny=cos(angle),nz=sin(angle)
    const surface=max(18.9*abs(nz)+(ny>0?16:-20)*ny,12*ny+9.4,22*nz-ny)
    const depth=lerp(relief(x,d),max(1,9-.88*(x+22)),oppose)
    const span=lerp(z,17+(z-33)*.8-.25*(d-45),oppose)
    target.set(center+side*span,7+(surface+depth)*ny,(surface+depth)*nz)
    point.lerp(target,w)
    // At the heel, blend out to the existing wrist instead of cutting
    // across the receiver on the way to the handle.
    const radius=hypot(point.y-7,point.z)
    const clearance=lerp(28,23,smoothstep(point.x,36,49))
    if(radius>0&&radius<clearance&&point.x<154&&point.x> -238){
      const scale=clearance/radius
      point.y=7+(point.y-7)*scale
      point.z*=scale
    }
  })
}

function wipe(bound,prop,{pressure,x:center},hand){
  const side=Math.sign(hand.scale.z),target=new T.Vector3()
  let lift=0
  bound.update(prop,(point,{x,y,z},thumb)=>{
    const d=-y
    const span=center+side*(z*.87-6)
    const turn=clamp((d-49)/35,0,1)*Math.PI*.5
    const thickness=relief(-x,d)
    target.set(span,stockTop(span)+5+(thickness+3)*cos(turn)-max(0,d-84),
      -33+Math.min(49,d*.88)+(thickness+6)*sin(turn))
    target.z=lerp(target.z,-30-(d-35)*.32,thumb)
    target.y+=65*(1-pressure)
    point.lerp(target,smoothstep(d,0,38)*pressure)
    if(pressure<.8){
      const into=Math.min(stockTop(point.x)+2-point.y,(point.z+20)*1.85,
        (point.x+242)*3,(-44-point.x)*3,(42-point.z)*3)
      lift=max(lift,into)
    }
  },()=>lift*(1-smoothstep(pressure,.56,.8)))
}

// A saucepan or knife handle is aligned with the thumb axis in hand
// space. Close from the palm outward and oppose the thumb across the wood.
function grasp(bound,handle,hand,radius=8){
  const side=Math.sign(hand.scale.z)
  const target=new T.Vector3()
  bound.update(handle,(point,{x,y,z},thumb)=>{
    const d=-y,oppose=thumb*smoothstep(d,17,47)
    const angle=lerp((-handle.position.y-d)/(12+radius),1.2+(d-34)/17,oppose)
    const thickness=lerp(relief(-x,d),max(1,8+.8*(x-23)),oppose)
    const distance=radius+thickness
    target.set(-distance*cos(angle),distance*sin(angle),side*lerp(z,19+(z-33)*.81,oppose))
    point.lerp(target,smoothstep(d,14,51))
  })
}

// The enamel loop curves back towards the lip at either end. Keep the
// fingers around the central arc, in the vessel's units even for small hands.
const handles=new WeakMap()
function gripCup(bound,handle,hand){
  const {path,radius,tubularSegments}=handle.geometry.parameters
  if(!handles.has(handle)){
    const points=path.getSpacedPoints(tubularSegments)
    handles.set(handle,points.map((point,i)=>{
      const tangent=path.getTangentAt(i/tubularSegments)
      return {point,nx:tangent.y,ny:-tangent.x}
    }))
  }
  const arc=handles.get(handle)
  const size=handle.parent.scale.x,units=hand.scale.x/size
  const target=new T.Vector3(),side=Math.sign(hand.scale.z)
  const wall=-handle.userData.wallRadius-4
  bound.update(handle,(point,{x,y,z},thumb)=>{
    const d=-y,oppose=thumb*smoothstep(d,17,47)
    if(d<=14)return
    const along=(.5-.2*Math.tanh(side*z*.024))*tubularSegments
    const i=Math.floor(along),a=arc[i],b=arc[i+1]
    target.lerpVectors(a.point,b.point,along-i)
    const angle=lerp((d*units-47/size)/(radius+8*units),-1.2-(d-34)/17,oppose)
    const thickness=lerp(relief(-x,d),max(1,8+.8*(x-23)),oppose)
    const distance=radius+thickness*units
    const radial=cos(angle)*distance
    target.x+=lerp(a.nx,b.nx,along-i)*radial
    target.y+=lerp(a.ny,b.ny,along-i)*radial
    target.z+=sin(angle)*distance
    point.lerp(target,smoothstep(d,14,51))
    // The enamel wall limits long fingertips on the inside of the loop.
    const excess=point.x-wall
    if(excess>0)point.x=wall+3*excess/(3+excess)
  })
}

export function inspectionGrips(rig,skins){
  const {limbs,rifle,knife,ladle,bowl}=rig
  // The spoon grip is wrist-local. The mug supplies its own curved handle.
  const spoon=joint(limbs[0].hand,18.5,-54,0)
  const states=limbs.map(({hand},i)=>{
    let bound
    function reset(){
      bound?.reset()
      bound=null
    }
    function fit(){
      const cloth=i===0&&rifle.visible&&rifle.userData.wipe
      const stock=i===1&&rifle.visible
      const cup=rig.cupPose?.cup.place==='hand'?rig.cupHandle:null
      const eating=bowl.visible&&bowl.userData.meal
      const handle=i===0&&(knife.visible?knife:ladle.visible?ladle:cup||(eating?spoon:null))
      if(!cloth&&!stock&&!handle){reset();return}
      const scan=skins[i].palm.children.find(node=>node.visible&&node.geometry?.attributes.tendon)
      if(!scan||scan!==bound?.mesh)reset()
      if(!scan)return
      bound??=bind(scan)
      if(handle&&handle===cup)gripCup(bound,handle,hand)
      else if(handle)grasp(bound,handle,hand,eating?4:8)
      else if(cloth)wipe(bound,rifle,cloth,hand)
      else carry(bound,rifle,hand)
    }
    return {fit,reset}
  })
  return {
    fit(){for(const state of states)state.fit()},
    reset(){for(const state of states)state.reset()}
  }
}
