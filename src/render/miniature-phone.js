import * as T from '/three/three.module.js'
import {fingerSection,handsetGrip} from '/studio/phone-grip.js'

// Map the miniature's low-poly rings to the wrist coordinates used by
// the inspection hand. Both views use the same contact and touch solver.
function bindPhone({hand,sign},parts,device,hook){
  const xyz=[],index=[],weights=[],sections=[]
  const p=new T.Vector3(),section=new T.Vector3()
  function add(node,digit,bind){
    const {position}=node.geometry.attributes
    const offset=xyz.length/3
    sections.push({node,offset,rest:position.array.slice()})
    for(const i of node.geometry.index.array)index.push(offset+i)
    for(let i=0;i<position.count;i++){
      p.fromBufferAttribute(position,i)
      bind(p,i,position)
      xyz.push(p.x,p.y,p.z)
      for(let k=0;k<5;k++)weights.push(k===digit?1:0)
    }
  }
  add(parts.palm,-1,p=>{p.x*=.86;p.z*=1.14})
  add(parts.thenar,0,p=>{
    const length=22-p.y*1.16
    const join=1-T.MathUtils.smoothstep(length,18,42)
    p.set(sign*(-20.5-(length-52)*.26+join*4)+p.x*.71,-length,34.5+(length-59)*.073+p.z*.75-join*10)
  })
  for(const [j,{pad,length,columns}] of parts.digits.entries()){
    add(pad,Math.min(j+1,4),(p,i,pos)=>{
      const radial=p.x-pos.getX(i-i%columns)
      fingerSection(j,-p.y/length,section)
      p.set(radial*.96+sign*section.x,section.y,section.z+p.z-(j>3?15:0))
    })
  }
  const target=new T.Float32BufferAttribute(xyz,3)
  const grip=handsetGrip(target,{index,weights},device,sign,hook)
  const toLocal=new T.Matrix4()
  const origin=new T.Vector3()
  // The scan has a continuous web. The miniature's fingers have separate
  // pivots, so seat the base rings in the matching knuckles of the palm.
  const web=new T.Vector3(),point=new T.Vector3()
  function joinRoots(){
    const ring=parts.palm.geometry.attributes.position.count/7
    for(const [digit,{offset,rest}] of sections.slice(2).entries()){
      const {columns}=parts.digits[digit]
      const angle=Math.acos(T.MathUtils.clamp((1.5-digit)*.48,-1,1))
      const a=Math.round(angle*ring/(2*Math.PI))
      web.fromBufferAttribute(target,a).lerp(point.fromBufferAttribute(target,(ring-a)%ring),.5)
      if(digit===4)web.lerp(point.fromBufferAttribute(target,ring/2),.85)
      const rows=rest.length/(3*columns)
      for(let row=rows-3;row<rows;row++){
        const first=offset+row*columns
        origin.fromBufferAttribute(target,first).lerp(point.fromBufferAttribute(target,first+columns/2),.5)
        const shift=point.copy(web).sub(origin).multiplyScalar([.12,.55,.86][row+3-rows])
        for(let k=first;k<first+columns;k++){
          p.fromBufferAttribute(target,k).add(shift)
          target.setXYZ(k,p.x,p.y,p.z)
        }
      }
    }
  }
  return (amount,touch)=>{
    grip(1,hand.quaternion,touch)
    joinRoots()
    for(const {node,offset,rest} of sections){
      const geo=node.geometry,pos=geo.attributes.position
      if(node.parent===hand)toLocal.identity()
      else{
        node.parent.updateMatrix()
        toLocal.copy(node.parent.matrix).invert()
      }
      for(let i=0;i<pos.count;i++){
        p.fromBufferAttribute(target,offset+i).applyMatrix4(toLocal)
        origin.fromArray(rest,3*i).lerp(p,amount)
        pos.setXYZ(i,origin.x,origin.y,origin.z)
      }
      pos.needsUpdate=true
      geo.computeVertexNormals()
      geo.computeBoundingSphere()
      node.userData.fitNail?.()
    }
  }
}

export function miniaturePhone({limbs},hands){
  const states=limbs.map((limb,i)=>{
    const state={limb,parts:hands[i],amount:0}
    limb.hand.userData.holdPhone=(device,amount,touch)=>{
      state.device=device;state.amount=amount;state.touch=touch
    }
    return state
  })
  return {
    prepare(effect){
      for(const state of states){
        state.amount=0
        state.hook=!!effect.crookedThumb
      }
    },
    finish(){
      for(const state of states){
        const {limb,parts,device,amount,touch,hook}=state
        if(!amount&&!state.fit)continue
        if(!state.fit||state.previousHook!==hook){
          state.fit?.(0)
          state.fit=bindPhone(limb,parts,device,hook)
          state.previousHook=hook
        }
        state.fit(amount,touch)
        if(!amount)state.fit=null
      }
    }
  }
}
