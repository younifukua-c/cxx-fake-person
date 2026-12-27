import {BufferAttribute,MathUtils,Vector3} from '/three/three.module.js'

// Continue the body atlas up the exposed arm. Both overlapping surfaces
// use the same swatch around the wrist, without a UV wrap through the palm.
function skinPoint(uv,i,y,x,z,mix=1){
  const u=.709+.025*x+.012*z+.00032*y
  const v=.597-.012*x+.007*z+.00085*y
  uv.setXY(i,MathUtils.lerp(uv.getX(i),u,mix),MathUtils.lerp(uv.getY(i),v,mix))
}

function sleeveNormal(x,z){
  return new Vector3(x,-.12,.78*z).normalize()
}

// The opaque wrist ends below the rolled cuff. Round its last sections
// towards the same elliptical cross-section used by the scan.
export function forearmSkin(lower,limb,mesh){
  const {hand,sign}=limb
  const g=lower.geometry,{position,normal}=g.attributes
  function attribute(name,size){
    const attr=new BufferAttribute(new Float32Array(position.count*size),size)
    g.setAttribute(name,attr)
    return attr
  }
  const uv=attribute('uv',2),back=attribute('dorsum',1)
  // Only the hand has tendon displacement and palm or fingertip ridges.
  attribute('tendon',1)
  attribute('palmRest',4)
  attribute('padRest',4)
  g.deleteAttribute('tailoring')
  lower.material=mesh.material
  // form() lays out complete rings. Only the first ring is horizontal by
  // construction. Oblique sections must not collapse to a single UV.
  let columns=1
  while(columns<position.count&&position.getY(columns)===position.getY(0))columns++
  let cx=0,cz=0
  for(let i=0;i<position.count;i++){
    if(i%columns===0){
      cx=cz=0
      for(let j=i;j<i+columns;j++){cx+=position.getX(j);cz+=position.getZ(j)}
      cx/=columns;cz/=columns
    }
    const y=position.getY(i)-hand.position.y
    const x=position.getX(i)-cx,z=position.getZ(i)-cz
    const angle=Math.atan2(sign*x,.78*z)
    const s=Math.sin(angle),c=Math.cos(angle)
    skinPoint(uv,i,y,s,c)
    back.setX(i,MathUtils.smoothstep(s,-.65,.2))
    if(y>42)continue
    const keep=.24+.76*MathUtils.smoothstep(y,-7,17)
    position.setXYZ(i,cx+keep*x,position.getY(i),cz+keep*z)
    const n=sleeveNormal(sign*s,c)
    normal.setXYZ(i,n.x,n.y,n.z)
  }
  position.needsUpdate=normal.needsUpdate=true
}

export function exposedWrist(mesh){
  const {uv,palmRest}=mesh.geometry.attributes
  for(let i=0;i<palmRest.count;i++){
    const y=-palmRest.getY(i)
    if(y<=0)continue
    const angle=Math.atan2((palmRest.getX(i)+y*.134)/21,(palmRest.getZ(i)+y*.254)/23)
    skinPoint(uv,i,y,Math.sin(angle),Math.cos(angle),MathUtils.smoothstep(y,0,14))
  }
  uv.needsUpdate=true
  return (rest,n,{angle,y,sign})=>{
    const s=sign*Math.sin(angle),c=Math.cos(angle)
    const bend=MathUtils.smoothstep(y,0,18)
    const hide=MathUtils.smoothstep(y,20,35)
    // The forearm's centre sits slightly inward from the wrist joint.
    // Ease into that offset before the two silhouettes cross.
    rest.lerp(new Vector3(s*(17.1-2.1*hide)-.64*sign,y,c*(22.1-4.1*hide)-.65),bend)
    n.lerp(sleeveNormal(s,c),bend).normalize()
  }
}
