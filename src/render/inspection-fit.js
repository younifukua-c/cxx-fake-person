import * as T from '/three/three.module.js'

// Inspection has a separate rig instance. Fit the acromion, cap of the
// sleeve and coat separately, preserving the feet and hand joint chains.
export function fitShoulders(limbs,tunic,shirt,pack,amber){
  for(const {sign,arm,elbow} of limbs){
    arm.position.set(122*sign,312,3)
    elbow.position.x=24*sign
  }
  for(const obj of [tunic,shirt]){
    const coat=obj===tunic
    const p=obj.geometry.attributes.position
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),y=p.getY(i),z=p.getZ(i),u=Math.abs(x)
      const shoulder=T.MathUtils.smoothstep(y,241,335)
      const outside=T.MathUtils.smoothstep(u,54,142)
      const hem=1-T.MathUtils.smoothstep(y,-63,95)
      const tuck=T.MathUtils.smoothstep(y,5,96)*(1-T.MathUtils.smoothstep(y,140,294))
      const flank=outside*shoulder
      const drop=(coat?30:12)*flank
      const rise=(coat?33:19)*hem
      const spread=1-(coat?.077:.062)*flank-(coat?.057:.041)*tuck+(coat?0:.075*hem)
      const arc=hem*(.00043*x*x+3.2*Math.sin(.064*x+.024*z))
      // The split shell hangs over two separate thighs. Leave room at the
      // front quarters for their stride without widening the shirt or belt.
      const ease=coat&&amber?hem*T.MathUtils.smoothstep(z,0,46):0
      const depth=z*(1-.083*hem-.061*tuck+.024*shoulder)
      p.setXYZ(i,x*(spread+.075*ease),y-drop+rise+arc,depth+ease*(12+6*outside))
    }
    obj.geometry.computeVertexNormals()
    obj.geometry.computeBoundingSphere()
  }
  if(!amber&&pack)pack.position.set(-78,27,-104)
}

export function sleeveFit(upper,lower,side,cloth){
  const p=cloth.geometry.attributes.position
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
    const top=T.MathUtils.smoothstep(y,-44,34)
    const radius=1-.118*T.MathUtils.smoothstep(-y,58,169)
    const slope=top*(5-.31*(side*x+10))
    p.setXYZ(i,x*radius+.018*y*-side,y+slope,z*(radius+.04))
  }
  cloth.geometry.computeVertexNormals()
  upper.scale.set(.88,1,.94)
  lower.scale.set(.948,1.028,.97)
}
