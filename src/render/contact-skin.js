import * as T from '/three/three.module.js'

// In rig units, before the grip solver bends the pads. Keeping the shade
// on the original vertices lets it travel with the fingers and wrist.
// Retain the original double-sided pads. In a reverse grip the local
// seam winding flips while the pad curls around the far edge of a prop.
const skin=new T.MeshStandardMaterial({vertexColors:true,roughness:.61,side:T.DoubleSide})
const nails=new Map()
const neckTones={gu:0xa86f56,dad:0xae735a,mom:0xb77e64}
function tone(node,base,grade){
  const geom=node.geometry,p=geom.attributes.position
  const rgb=new Float32Array(3*p.count)
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
    const [light,warm]=grade(x,y,z)
    const value=light*(1+.021*Math.sin(.54*x+.33*y)*Math.cos(.26*z-.25*y))
    rgb[3*i]=base.r*value*(1+warm*.11)
    rgb[3*i+1]=base.g*value*(1-warm*.09)
    rgb[3*i+2]=base.b*value*(1-warm*.03)
  }
  geom.setAttribute('color',new T.BufferAttribute(rgb,3))
  node.material=skin
}

export function contactSkin(id,{cuff,palm,thenar,lower,digits}){
  if(!neckTones[id])return
  const base=new T.Color(neckTones[id])
  for(const part of cuff)if(part!==lower&&!part.geometry.attributes.tailoring)
    tone(part,base,(x,y)=>[1-.43*T.MathUtils.smoothstep(y,-193,-168),.12])
  tone(palm,base,(x,y,z)=>[.89+.11*T.MathUtils.smoothstep(y,-55,-22),.19+.35*Math.abs(z)/33])
  tone(thenar,base,(x,y)=>[.78+.24*T.MathUtils.smoothstep(-y,2,29),.5])
  // Fingernails share the sculpt library's sphere with eyes and props.
  // Keep their tint on the material, never on that shared geometry.
  if(!nails.has(id))nails.set(id,new T.MeshStandardMaterial({
    color:base.clone().lerp(new T.Color(0xf0b69f),.35),roughness:.44
  }))
  for(const {pad,plate,length} of digits){
    tone(pad,base,(_,y)=>{
      const u=-y/length
      const joint=Math.exp(-((u-.55)**2)*140)
      return [.88+.16*T.MathUtils.smoothstep(u,-.06,.41)-.06*joint,.28+.42*joint+.32*u]
    })
    plate.material=nails.get(id)
  }
}
