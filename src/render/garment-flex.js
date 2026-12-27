import {MathUtils} from '/three/three.module.js'

const {clamp,smoothstep}=MathUtils
const bell=x=>Math.exp(-x*x)

// Rest coordinates keep the grain and creases attached to each panel.
// Store only the last displacements so that fresh tailoring, knee clearance
// or a change of outfit can replace vertices between two motion samples.
function panel(mesh,weights){
  const {geometry}=mesh
  const pos=geometry.attributes.position
  const points=[]
  for(let i=0;i<pos.count;i++){
    const w=weights(pos.getX(i),pos.getY(i),pos.getZ(i))
    if(w)points.push({i,...w})
  }
  let applied=false
  function finish(){
    pos.needsUpdate=true
    geometry.computeVertexNormals()
  }
  function restore(refitting){
    if(!applied)return
    for(const v of points){
      const {i}=v
      if(pos.getX(i)===v.fx&&pos.getY(i)===v.fy&&pos.getZ(i)===v.fz)pos.setXYZ(i,v.x,v.y,v.z)
    }
    applied=false
    if(!refitting)finish()
  }
  function fit(left,right,bend,turn,stride=0){
    if(applied)restore(true)
    for(const v of points){
      const {i}=v
      v.x=pos.getX(i)
      v.y=pos.getY(i)
      v.z=pos.getZ(i)
      const pull=v.side<0?left:right
      const lift=v.skirt*Math.max(0,v.side*stride)
      const wave=v.fold+v.strain*pull+v.compress*bend+v.twist*turn+lift
      pos.setXYZ(i,v.x+v.dx*wave,v.y+v.rise*pull+v.gather+.64*lift,v.z+v.dz*wave)
      v.fx=pos.getX(i)
      v.fy=pos.getY(i)
      v.fz=pos.getZ(i)
    }
    applied=true
    finish()
  }
  return {fit,restore}
}

function bodyWeights(x,y,z){
  if(y>=318)return
  const side=Math.sign(x),ax=Math.abs(x)
  const loose=1-smoothstep(y,210,318)
  const flank=smoothstep(ax,16,94)*loose
  // A shallow hanging fold below the waist and two diagonal lines of
  // tension from the armhole. Keep the placket and collar seated.
  const waist=y+.39*ax+.13*z-135+9*side
  const tuck=bell(waist/25)-.43*bell((waist-32)/20)
  const pleat=Math.cos(.079*x+.007*y+.54*side)*smoothstep(ax,14,51)
  const hem=(1-smoothstep(y,28,152))*loose
  const tension=bell((y-.76*ax-114)/38)-.48*bell((y-.7*ax-67)/24)
  const chest=bell((y-.54*ax-178+.12*z)/29)-.56*bell((y-.67*ax-146+.08*z)/19)
  // Give the advancing thigh extra ease. Never subtract clearance already
  // supplied by a trouser, lap or pocket solver.
  const skirt=hem*smoothstep(ax,9,86)*smoothstep(z,-26,72)
  return {
    side,dx:x/183,dz:z/116,
    fold:flank*(4.4*tuck+2.8*chest+.9)+hem*(2.6+2.4*pleat),
    strain:flank*(5.6*tension+2.8*chest+1.4*tuck),
    compress:flank*(tuck*5.2+2.7*chest)*Math.sign(z),
    twist:side*flank*(3*tension-2.1*tuck),
    rise:flank*(5.3+4.6*tension)+hem*2.3,
    skirt:skirt*7,gather:hem*(1.2*pleat+1.7*Math.sin(.027*x+.012*z))
  }
}

function sleeveWeights(upper){
  return (x,y,z)=>{
    // The cap, elbow seam and wrist band are shared with contact solvers.
    const d=upper?y+184:-y
    if(d<22||d>130)return
    const inside=smoothstep(z,-32,39)
    const bias=d+.27*x-.19*z
    const roll=bell((bias-44)/14)-.52*bell((bias-62)/14)+.53*bell((bias-87)/21)
    const ease=smoothstep(d,22,39)*(1-smoothstep(d,94,130))
    return {side:1,dx:x/58,dz:z/51,fold:ease*(.95+1.45*roll),skirt:0,gather:0,
      strain:ease*(.32+inside)*roll*4.3,compress:0,twist:0,rise:(upper?-1:1)*ease*inside*3}
  }
}

// Both levels of detail use the actual joint angles. A paused or held
// pose has no autonomous rippling, and a lowered arm releases the pull.
export function garmentFlex(coat,spine){
  const body=panel(coat,bodyWeights)
  const sleeves=new Map()
  function restore(refitting=false){
    body.restore(refitting)
    for(const {top,lower} of sleeves.values()){
      top.restore(refitting)
      lower.restore(refitting)
    }
  }
  function fit(limbs,lean){
    let left=0,right=0,stride=0
    for(const {arm,elbow,sign,sleeve,thigh} of limbs){
      stride-=sign*(thigh?.rotation.x??0)
      if(!arm||!elbow)continue
      const lift=clamp(Math.hypot(arm.rotation.x,arm.rotation.z)*.77,0,1)
      if(sign<0)left=lift
      else right=lift
      // Fitted sleeves already flex and blend their normals across the
      // two bone spaces in elbowJoin. Recomputing here would split them.
      if(!sleeve?.top||!sleeve.lower||elbow.userData.fitSleeve)continue
      if(!sleeves.has(sleeve))sleeves.set(sleeve,{
        top:panel(sleeve.top,sleeveWeights(true)),lower:panel(sleeve.lower,sleeveWeights(false))
      })
      const parts=sleeves.get(sleeve),bend=smoothstep(Math.abs(elbow.rotation.x),.06,1.58)
      parts.top.fit(0,bend,0,0)
      parts.lower.fit(0,bend,0,0)
    }
    body.fit(left,right,clamp(lean*1.6,-1,1),clamp(spine.rotation.y*2,-1,1),clamp(stride,-1,1))
  }
  return {restore,fit}
}
