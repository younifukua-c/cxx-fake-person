import * as T from '/three/three.module.js'
import {ease} from './gear-motion.js'

// The stitched hem, pockets and buttons share the same displacement field.
// Pin the waist and allow the free edge to lag a turn. A wet coat hangs
// lower and takes more momentum to set in motion.
export function hemMotion(body){
  const parts=[]
  body.traverse(o=>{
    if(!o.isMesh)return
    const pos=o.geometry.attributes.position
    const vertices=[]
    for(let i=0;i<pos.count;i++){
      const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i)
      const free=1-ease(y,-89,123)
      if(free)vertices.push(i,free,x,y,z)
    }
    if(vertices.length){
      pos.setUsage(T.DynamicDrawUsage)
      parts.push({pos,vertices})
    }
  })
  let sway=0,lag=0,pull=0,lastWet=0,lastSway=0,lastPull=0
  return (dt,gait,weight,wet)=>{
    const spin=(gait?.turn??0)*-18
    const stride=(gait?.velocity??0)*Math.sin(gait?.travel??0)
    const drag=Math.max(-1,Math.min(1,(gait?.accel??0)*4+(gait?.velocity??0)*.55))
    const tail=Math.max(-19,Math.min(19,spin+stride*12))*weight*(1-.41*wet)
    const step=Math.min(.12,dt)
    const next=1-Math.exp(-step*(11-3*wet))
    lag+=(tail-lag)*next
    sway+=(lag-sway)*next
    pull+=(-drag*15*weight-pull)*next
    if(!weight)pull=sway=lag=0
    if(Math.abs(sway-lastSway)+Math.abs(pull-lastPull)+10*Math.abs(wet-lastWet)<.01)return
    lastWet=wet
    lastSway=sway
    lastPull=pull
    for(const {pos,vertices} of parts){
      for(let j=0;j<vertices.length;j+=5){
        const i=vertices[j],w=vertices[j+1],x=vertices[j+2],y=vertices[j+3],z=vertices[j+4]
        pos.setXYZ(i,x+w*sway,y-w*(10*wet+x*.002*sway),z+w*(pull-.002*sway*x))
      }
      pos.needsUpdate=true
    }
  }
}

// A fixed set of small beads accumulates on the exposed shoulder cape.
// One batch, no allocation or random sampling during movement.
export function capeWater(body){
  const beads=new T.InstancedMesh(new T.SphereGeometry(1,6,5),
    new T.MeshStandardMaterial({color:0xd2bc82,metalness:.35,roughness:.095}),32)
  body.add(beads)
  beads.name='oilskin beads'
  beads.frustumCulled=false
  const transform=new T.Matrix4()
  return (time,wet)=>{
    beads.visible=wet>.12
    if(!beads.visible)return
    for(let i=0;i<beads.count;i++){
      const theta=6.283185*i*.618
      const age=(time*(.28+.06*(i%4))+i*.39)%1
      const radius=(.63+1.28*age)*wet
      const slide=Math.max(0,age-.68)*2.9
      transform.makeScale(radius,radius*(1+slide*1.7),radius)
      transform.setPosition(Math.sin(theta)*(136+28*slide),365-53*slide,Math.cos(theta)*(106+19*slide))
      beads.setMatrixAt(i,transform)
    }
    beads.instanceMatrix.needsUpdate=true
  }
}
