import * as T from '/three/three.module.js'
import {skeleton} from '../core/actor-spec.js'
import {standingFloor} from './footwear.js'

// A close look changes magnification and aim only. The observer's position,
// near plane and orientation still belong to the walking camera.
export function detailLens(field){
  let sight
  const pan=(x,y)=>field.pan(x,y)
  const zoom=(factor,u,v)=>field.zoom(factor,u,v)
  return {
    pan,rotate:pan,zoom,
    turn(key){
      const dx=key==='left'?-1:key==='right'?1:0
      const dy=key==='up'?-1:key==='down'?1:0
      pan(dx*110,dy*80)
    },
    track(next){sight=next},
    focus(u,v){zoom(1.7,u,v)},
    cut(){
      zoom(1/12)
      if(field.detail)field.focus(field.detail.subject)
    },
    frame(){
      const {camera}=field
      return {yaw:sight?.yaw??0,pitch:camera.rotation.x,scale:camera.zoom}
    }
  }
}

// Fit once at rest, before the first gait sample. Recomputing a bounding
// box during a crouch makes the wearer's entire body grow as they bend.
const crowns=new WeakMap()
function crownHeight(person,p){
  if(!crowns.has(person)){
    person.pose(p,0,0,false,0,0)
    person.root.updateWorldMatrix(true,true)
    // setFromObject also includes disabled grooms. Only the chosen cut
    // should determine how tall the wearer stands next to other people.
    let crown=-Infinity
    person.rig.head.traverseVisible(node=>{
      const points=node.geometry?.attributes.position
      if(!points)return
      const m=node.matrixWorld.elements
      for(let i=0;i<points.count;i++){
        const y=m[1]*points.getX(i)+m[5]*points.getY(i)+m[9]*points.getZ(i)+m[13]
        if(y>crown)crown=y
      }
    })
    crowns.set(person,crown>0&&Number.isFinite(crown)?crown:skeleton.units)
  }
  return crowns.get(person)
}

// Measure in rig space. A separate mount keeps the rig's scale and origin
// untouched for pose constraints and for the dossier photographer.
export function placeDetail(field,person,subject,allowSilhouette=false){
  const crown=crownHeight(person,subject)
  const root=new T.Group(),feet=new T.Group()
  root.name='Resident detail'
  root.visible=false
  root.add(feet)
  feet.add(person.root)
  let animate
  function update(node){
    root.visible=!!node?.visible&&!subject.absent&&(allowSilhouette||!(subject.visibility<.42))
    if(!root.visible)return
    if(root.parent!==field.scene)field.scene.add(root)
    root.position.copy(node.position)
    root.quaternion.copy(node.quaternion)
    root.rotateY(Math.PI/2-(subject.heading??0))
    // In the gait frame an ankle target already includes sole thickness.
    // Use the same crown in either frame, never remeasure a bent pose.
    const floor=person.motion?.usesGait?.(subject)?0:standingFloor
    feet.position.y=-floor
    root.scale.setScalar(subject.height/(crown-floor))
    // Handset clipping planes and the offered bag are computed in world
    // space. Solve only after the daily actor's new foot position is known.
    animate?.()
  }
  function dispose(){
    root.removeFromParent()
    feet.remove(person.root)
    if(field.detail===detail){
      field.detail=null
      field.focus(null)
    }
  }
  const detail={id:subject.id,subject,root,update,dispose,pose(fn){animate=fn}}
  return detail
}

export function mountDetail(field,person,subject){
  const detail=placeDetail(field,person,subject)
  field.detail=detail
  field.focus(subject)
  return detail
}

// The daily reach solvers project hand positions and apply the actor scale
// themselves. Give them the original stage basis until their solve ends.
// The phone clipping plane then sees the true estate transform again.
export function solveInRigSpace(root,solve){
  const automatic=root.matrixWorldAutoUpdate
  root.matrixWorldAutoUpdate=false
  root.matrixWorld.identity()
  try{return solve()}
  finally{
    root.matrixWorldAutoUpdate=automatic
    root.updateWorldMatrix(true,false)
  }
}

export function obstructed(detail,hit,distance){
  if(!hit||hit.distance>=distance-.001)return false
  for(let node=hit.object;node;node=node.parent)if(node===detail.root)return false
  return true
}

// A normal matrix includes inverse scale. Only the rotation should affect a
// pore slope when a studio rig is measured in the smaller estate units.
export function skinInScene(mat){
  if(!mat?.normalMap||mat.userData?.roomSkin)return
  const compile=mat.onBeforeCompile,key=mat.customProgramCacheKey()
  mat.customProgramCacheKey=()=>key+'-room-skin'
  mat.onBeforeCompile=function(shader,renderer){
    compile.call(this,shader,renderer)
    shader.fragmentShader=shader.fragmentShader.replace(/normalMatrix\*vec3\((?=-qPore|dp\*gradient|drop\*bead)/g,
        'normalMatrix/max(.001,length(normalMatrix[0]))*vec3(')
  }
}
