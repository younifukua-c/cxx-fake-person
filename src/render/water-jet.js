import * as T from '/three/three.module.js'

// A stream is a stack of sections at equal flight times. Radius decreases
// as the water accelerates. Both the tap and the cup supply local units.
const rings=16,sides=10
const gravity=9.81
export function waterJet(parent,name){
  const geometry=new T.CylinderGeometry(1,1,1,sides,rings,true)
  const pos=geometry.getAttribute('position')
  pos.setUsage(T.DynamicDrawUsage)
  const material=new T.MeshPhysicalMaterial({color:0xa4c8d0,roughness:.095,ior:1.33,
    transparent:true,opacity:.52,depthWrite:false})
  const mesh=new T.Mesh(geometry,material)
  mesh.name=name
  mesh.visible=false
  mesh.frustumCulled=false
  parent.add(mesh)
  const circle=Array.from({length:sides+1},(_,i)=>{
    const a=2*Math.PI*i/sides
    return [Math.sin(a),Math.cos(a)]
  })
  function update(source,height,units,radius,speed,forward,time,front=1,back=0){
    mesh.visible=height>0&&front>back&&speed>0
    if(!mesh.visible)return
    const g=gravity*units,initial=speed*units
    const flight=2*height/(initial+Math.sqrt(initial**2+2*g*height))
    mesh.scale.y=height
    mesh.position.set(source.x,source.y-height/2,source.z)
    for(let i=0;i<=rings;i++){
      const dt=flight*(back+(front-back)*i/rings)
      const fall=(initial+g*dt/2)*dt
      const r=radius*Math.sqrt(initial/(initial+g*dt))
      const age=time-dt
      const drift=dt*forward*units
      // A small variation in release velocity travels with the parcel.
      const offset=dt*units*.013*Math.sin(age*19)
      for(let j=0;j<=sides;j++){
        const [x,z]=circle[j]
        pos.setXYZ(i*(sides+1)+j,x*r+offset,.5-fall/height,z*r+drift)
      }
    }
    pos.needsUpdate=true
    geometry.computeVertexNormals()
  }
  return {mesh,update}
}
