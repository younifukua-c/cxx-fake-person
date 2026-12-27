import * as T from '/three/three.module.js'
import {joint} from './sculpt.js'
import {swingPack,handlePoint,holdingPoint,foldHarness,fabricGrip} from './inspection-transfer.js'

const {smoothstep:ease,lerp:mix}=T.MathUtils

// The fitted tube is closed at the placket. Give the moving garment
// separate edges, preserving all UVs and the original pocket topology.
function openFront(source,columns,opening=0){
  const rings=source.attributes.position.count/columns
  const geo=new T.BufferGeometry(),triangles=[]
  for(const [name,a] of Object.entries(source.attributes)){
    const target=new T.BufferAttribute(new a.array.constructor((columns+1)*rings*a.itemSize),a.itemSize,a.normalized)
    for(let r=0;r<rings;r++)for(let j=0;j<=columns;j++)
      target.copyAt(r*(columns+1)+j,a,r*columns+j%columns)
    geo.setAttribute(name,target)
  }
  for(let r=1;r<rings;r++)for(let j=opening;j<columns-opening;j++){
    const k=r*(columns+1)+j,b=k-columns-1
    triangles.push(b,b+1,k,b+1,k+1,k)
  }
  geo.setIndex(triangles)
  return geo
}

// Work in spine coordinates. Original meshes remain available to the
// portrait fitter, the hand/phone drivers and the search raycaster.
function panel(layer,source,columns){
  const geometry=columns?openFront(source.geometry,columns,source.userData.opening):source.geometry.clone()
  const view=source.isLineSegments?new T.LineSegments(geometry,source.material):new T.Mesh(geometry,source.material)
  view.castShadow=source.castShadow
  view.receiveShadow=source.receiveShadow
  view.renderOrder=source.renderOrder
  if(view.isLineSegments)view.raycast=()=>{}
  layer.add(view)
  const {position,frontSide}=geometry.attributes,point=new T.Vector3()
  const transform=new T.Matrix4()
  function animate(inverse,move){
    transform.multiplyMatrices(inverse,source.matrixWorld)
    const original=source.geometry.attributes.position
    for(let i=0;i<position.count;i++){
      const end=columns&&i%(columns+1)===columns
      const at=columns?Math.floor(i/(columns+1))*columns+(end?0:i%(columns+1)):i
      point.fromBufferAttribute(original,at).applyMatrix4(transform)
      // A button may straddle the centre line, but it is sewn to one leaf.
      const side=frontSide?.getX(at)||Math.sign(point.x)||1
      move(point,i,end?-1:columns&&i%(columns+1)===0?1:side,original.getY(at))
      position.setXYZ(i,point.x,point.y,point.z)
    }
    position.needsUpdate=true
    if(view.isMesh)geometry.computeVertexNormals()
    geometry.computeBoundingSphere()
  }
  return {source,view,animate}
}

// The two moving pieces are both in the spine frame. Use the neighbouring
// rings for shading, excluding the caps facing into the hollow sleeve.
function sleeveJoin(top,lower){
  const a=top.geometry.attributes,b=lower.geometry.attributes
  const columns=32,end=b.position.count-columns
  const n=new T.Vector3(),m=new T.Vector3()
  return ()=>{
    for(let i=0;i<columns;i++){
      b.position.copyAt(end+i,a.position,i)
      n.fromBufferAttribute(a.normal,columns+i)
      m.fromBufferAttribute(b.normal,end-columns+i)
      n.add(m).normalize()
      a.normal.setXYZ(i,n.x,n.y,n.z)
      b.normal.setXYZ(end+i,n.x,n.y,n.z)
    }
  }
}

function garment(spine,outer,tunic,pack,cuffs,limbs){
  const layer=joint(spine)
  layer.userData.part='coat'
  const panels=[],webbing=[],sleeves=[]
  const harness=pack?.children.some(c=>c.userData.part==='strap')
  const cargo=pack&&joint(layer)
  if(cargo){
    cargo.userData.part='pack'
    cargo.matrixAutoUpdate=false
    for(const child of pack.children){
      if(child.userData.part==='strap'){
        child.traverse(o=>{
          if(o.isMesh){
            const ribbon=panel(layer,o)
            ribbon.view.userData.part='strap'
            webbing.push(ribbon)
          }
        })
      }else cargo.add(child.clone(true))
    }
  }
  function collect(o){
    if(o===pack)return
    if(o.isMesh||o.isLineSegments)panels.push(panel(layer,o,o===tunic?32:o.userData.frontRings))
    for(const c of o.children)collect(c)
  }
  collect(outer)
  for(const [i,cuff] of cuffs.entries())cuff.traverse(o=>{
    if(o.isMesh)sleeves.push({...panel(layer,o),lower:i%2,limb:limbs[Math.floor(i/2)]})
  })
  const joins=[]
  for(const {elbow,sleeve} of limbs){
    if(!elbow.userData.fitSleeve||!sleeve)continue
    const top=sleeves.find(p=>p.source===sleeve.top)
    const lower=sleeves.find(p=>p.source===sleeve.lower)
    if(!top||!lower)continue
    for(const part of [top,lower])part.pattern=part.source.geometry.attributes.patternPoint
    joins.push(sleeveJoin(top.view,lower.view))
  }
  const inverse=new T.Matrix4(),bagMatrix=new T.Matrix4()
  const handle=new T.Vector3()
  const grip=new T.Vector3(),start=new T.Vector3(),end=new T.Vector3()
  const rotation=new T.Quaternion(),tilt=new T.Quaternion(),size=new T.Vector3()
  const offset=new T.Vector3(),local=new T.Vector3(),wrist=new T.Vector3()
  const elbowPoint=new T.Vector3(),shoulder=new T.Vector3(),handPoint=new T.Vector3()
  // Once gathered, only the carrying hand moves relative to the spine.
  // Reuse all fitted vertices, especially the individual fleece strands.
  let parked
  function dress(u,hand,sign,withBag){
    // Roll the front halves out past the ribs before drawing the yoke down.
    // Both shoulders share the load. The free sleeve releases first.
    const open=ease(u,.025,.47),drop=ease(u,.24,.67),gather=ease(u,.44,.77)
    const reach=ease(u,.46,.75),carry=ease(u,.65,.95)
    spine.updateWorldMatrix(true,true)
    inverse.copy(spine.matrixWorld).invert()
    if(outer===pack)holdingPoint(hand,sign,grip).applyMatrix4(inverse)
    else fabricGrip(grip,sign).applyMatrix4(hand.matrixWorld).applyMatrix4(inverse)
    if(u===1&&parked?.hand===hand&&parked.withBag===withBag){
      layer.position.subVectors(grip,parked.point)
      return
    }
    parked=u===1?{hand,withBag,point:grip.clone()}:null
    layer.position.set(0,0,0)
    const holdX=mix(0,grip.x,reach),holdY=mix(389-284*drop,grip.y-5,gather)
    const holdZ=mix(-75-108*open,grip.z-16,carry)
    function wrap(point,i,s){
      const {x,y,z}=point
      const angle=Math.atan2(Math.abs(x)*.74,z)
      const turn=angle+(Math.PI-angle)*open*.69
      const band=ease(y,274,394)
      const flare=ease(u,0,.22)
      const distance=Math.hypot(x,z/.74)
      const radius=mix(distance,Math.max(distance,160-51*band),flare)
      const depth=radius*.74
      const high=ease(y,50,380)
      const fold=Math.sin(angle*6+(.009*y))*12
      const wide=.27+.54*(1-high)
      const a=s*radius*Math.sin(turn),b=depth*Math.cos(turn)
      const offsetY=y-389
      point.x=mix(a,holdX+wide*(x*.72+s*z*.28),gather)
      point.y=holdY+offsetY*(1-.21*gather)+fold*gather*.37
      point.z=mix(b-36*open,holdZ+z*.34+fold-19*(1-high),gather)
      // Draw the folded yoke between the thumb and fingers. Keep the
      // remainder of the jacket hanging freely below this pinch.
      const pinch=gather*ease(y,295,366)*(1-ease(Math.abs(x),55,129))
      point.x=mix(point.x,grip.x+.12*x,pinch)
      point.y=mix(point.y,grip.y+.35*(y-360),pinch)
      point.z=mix(point.z,grip.z+.09*z,pinch)
    }
    for(const part of panels){
      let active=true
      for(let o=part.source;o!==outer;o=o.parent)if(!o.visible){active=false;break}
      part.view.visible=active
      if(!active)continue
      if(part.source.userData.fleeceSection){
        // Move the wool roots and their fine fibres as local bundles. All
        // strands of a cross section receive the same translation.
        const count=part.source.userData.fleeceSection
        part.animate(inverse,(v,i,s)=>{
          if(i%count===0) {
            offset.copy(v)
            wrap(offset,i,s)
            offset.sub(v)
          }
          v.add(offset)
        })
      }else part.animate(inverse,wrap)
    }
    for(const {animate,limb,lower,pattern} of sleeves){
      const s=limb.sign
      const lag=s===sign?0:.07
      const release=ease(u+lag,.54,.79)
      const slide=ease(u+lag,.14,.63)
      wrist.setFromMatrixPosition(limb.hand.matrixWorld).applyMatrix4(inverse)
      shoulder.setFromMatrixPosition(limb.arm.matrixWorld).applyMatrix4(inverse)
      elbowPoint.setFromMatrixPosition(limb.elbow.matrixWorld).applyMatrix4(inverse)
      handPoint.set(0,-108,-5).applyMatrix4(limb.hand.matrixWorld).applyMatrix4(inverse)
      const node=lower?limb.elbow:limb.arm
      const elbow=limb.elbow.position
      animate(inverse,(v,i,_,y)=>{
        // A bent elbow has two different local heights. At the joint
        // use the cut's shared length, then fade to the shaped arm.
        if(pattern){
          const seam=pattern.getY(i)
          y=mix(seam+(lower?0:elbow.y),y,ease(Math.abs(seam),0,55))
        }
        const h=lower?1-y/182:y/elbow.y
        const side=lower?7:elbow.x*s
        local.set(s*side*Math.max(0,h-lower),y,lower?8*(h-1):0)
          .applyMatrix4(node.matrixWorld).applyMatrix4(inverse)
        v.sub(local)
        const loose=1-.48*release
        v.multiplyScalar((1+.17*ease(u,0,.16))*loose)
        const slot=Math.min(1,Math.max(0,h*.5))
        // Follow the bent limb in three sections. A straight interpolation
        // between shoulder and wrist cuts through the outside of the elbow.
        const distance=mix(h,2.38+.87*slot,slide)
        if(distance<1)offset.lerpVectors(shoulder,elbowPoint,distance)
        else if(distance<2)offset.lerpVectors(elbowPoint,wrist,distance-1)
        else offset.lerpVectors(wrist,handPoint,(distance-2)*1.73)
        local.lerp(offset,ease(slide,0,.18))
        const anchor=release+(1-release)*ease(slide,.25,.96)*(1-ease(slot,0,.45))
        local.x=mix(local.x,holdX+s*(20+41*slot)+18*Math.sin(6*slot),anchor)
        local.y=mix(local.y,holdY-12-329*slot,anchor)
        local.z=mix(local.z,holdZ+23-22*slot+19*Math.sin(4*slot),anchor)
        v.add(local)
      })
    }
    for(const join of joins)join()
    if(!cargo)return
    cargo.visible=withBag
    for(const band of webbing)band.view.visible=withBag
    if(!withBag)return
    bagMatrix.multiplyMatrices(inverse,pack.matrixWorld)
    bagMatrix.decompose(start,rotation,size)
    // The pack remains rigid as its shoulder loops slide back and go slack.
    const bagY=harness?173:0,bagZ=harness?-142:0
    const swing=ease(u,.42,.79)
    tilt.setFromEuler(new T.Euler(.12*drop,-sign*.24*carry,sign*.14*swing))
    rotation.premultiply(tilt)
    end.set(holdX,holdY-(harness?214:321),holdZ-(harness?139:56))
    offset.set(0,bagY,bagZ).applyMatrix4(bagMatrix)
    if(outer===pack){
      handlePoint(handle,harness,sign).multiply(size).applyQuaternion(rotation)
      swingPack(offset,grip,sign,harness,u,handle)
    }else{
      offset.z-=open*93
      offset.y-=drop*164
      offset.lerp(end,swing)
    }
    offset.sub(local.set(0,bagY,bagZ).multiply(size).applyQuaternion(rotation))
    cargo.matrix.compose(offset,rotation,size)
    cargo.matrixWorldNeedsUpdate=true
    for(const band of webbing){
      band.animate(inverse,(v,i,s)=>{
        if(outer===pack)return foldHarness(v,u,cargo.matrix,end)
        const {x,y,z}=v
        const front=ease(z,-141,-25)
        end.copy(v).applyMatrix4(cargo.matrix)
        wrap(v,i,s)
        v.x+=s*14*open
        v.z+=8*open
        local.set(holdX+.41*x,holdY-359+y*.94,holdZ-18+.15*z)
        v.lerp(local,gather)
        v.lerp(end,1-front)
      })
    }
  }
  function handleAt(target,side){
    handlePoint(target,harness,side)
    if(harness)target.add(pack.children[0].position)
    return target.applyMatrix4(cargo.matrix).add(layer.position)
  }
  return {layer,dress,handleAt}
}

// Treat the pack as the root of the removable layer. The collector skips
// that subtree, so the harness can come off without duplicating the coat.
export function detachablePack(spine,pack,limbs){
  const moving=garment(spine,pack,null,pack,[],limbs)
  moving.layer.userData.part='pack'
  moving.layer.visible=false
  return moving
}

export function dressingMotion(spine,outer,tunic,shirt,pack,cuffs,limbs,hair){
  let moving
  return (u,s,withBag)=>{
    outer.visible=!u
    if(pack)pack.visible=withBag
    for(const cuff of cuffs)cuff.visible=!u
    for(const [i,piece] of shirt.entries()){
      piece.visible=!!u||!!piece.userData.underShell
      const fit=i===0?.81+.19*ease(u,0,.27):i%2?.72+.28*ease(u,.20,.39):.68+.32*ease(u,.32,.525)
      piece.scale.x=piece.scale.z=fit
    }
    hair.release=ease(u,.08,.48)
    if(!u||outer.userData.fittingRoom){
      if(moving)moving.layer.visible=false
      return
    }
    tunic.userData.fitTrim?.()
    moving??=garment(spine,outer,tunic,pack,cuffs,limbs)
    moving.layer.visible=true
    moving.dress(u,limbs.find(limb=>limb.sign===s).hand,s,withBag)
  }
}
