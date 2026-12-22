import * as T from '/three/three.module.js'

// Root the brow hairs and short beard on the same animated surface as the
// face. All variation is local to the groom, independent of the story.
export function visitorGroom(surface){
  const {attributes,morphAttributes}=surface.geometry
  const p=attributes.position,n=attributes.normal
  const points=[],colors=[],deltas=morphAttributes.position.map(()=>[])
  const a=new T.Vector3(),normal=new T.Vector3(),side=new T.Vector3(),up=new T.Vector3()
  let r=37
  const roll=()=>((r=Math.imul(r,1664525)+1013904223>>>0)/4294967296)
  const shade=new T.Color()
  const emit=(index,v)=>{
    points.push(v.x,v.y,v.z)
    colors.push(shade.r,shade.g,shade.b)
    morphAttributes.position.forEach((d,k)=>deltas[k].push(d.getX(index),d.getY(index),d.getZ(index)))
  }
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i),u=Math.abs(x),s=Math.sign(x)
    if(z<40||n.getZ(i)<.18)continue
    const brow=u>10&&u<59&&Math.abs(y-99.3+.009*(u-39)**2-s)<1.6+3.7*Math.sin((u-9)/51*Math.PI)+roll()
    const moustache=u<29&&u>.3&&y>15.7-.009*u*u&&y<23+roll()*3-.014*u*u
    const whiskers=y<Math.min(22,-17+u*.52)+9*roll()&&y>-44&&u<48+roll()*17
      &&Math.hypot(u*.7,y-6)>14+4*roll()
    if(!(brow||moustache||whiskers))continue
    normal.fromBufferAttribute(n,i)
    side.set(s,0,0).addScaledVector(normal,-s*normal.x).normalize()
    up.crossVectors(normal,side).multiplyScalar(s)
    const count=brow?6:moustache?4:y<-23?4:1
    for(let h=0;h<count;h++){
      const gray=roll()<(brow?.012:.019)
      shade.setHex(gray?0xb4a69a:0x221712).multiplyScalar(.32+roll())
      a.fromBufferAttribute(p,i).addScaledVector(normal,.14).addScaledVector(side,(roll()-.5)*3).addScaledVector(up,(roll()-.5)*2)
      const length=(brow?4.4:moustache?4.8:y<-20?4:1.62)*(.6+roll()*.82)
      const dx=brow?.65+.34*roll():moustache?.22+.52*roll():roll()-.48
      const dy=brow?.43-(u-18)*.018+.48*(roll()-.5):-.79
      emit(i,a)
      a.addScaledVector(side,dx*length*.49).addScaledVector(up,dy*length*.45).addScaledVector(normal,brow?.95:.63)
      emit(i,a);emit(i,a)
      a.addScaledVector(side,dx*length*.51).addScaledVector(up,(dy-.24)*length*.52).addScaledVector(normal,brow?-.36:.14)
      emit(i,a)
    }
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(points,3))
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  geo.morphTargetsRelative=true
  geo.morphAttributes.position=deltas.map(v=>new T.Float32BufferAttribute(v,3))
  const strands=new T.LineSegments(geo,new T.LineBasicMaterial({vertexColors:true,transparent:true,opacity:.32,depthWrite:false}))
  strands.morphTargetInfluences=surface.morphTargetInfluences
  strands.raycast=()=>{}
  surface.add(strands)
}
