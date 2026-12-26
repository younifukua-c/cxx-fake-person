import {drift,surface} from './rain-columns.js'

// Intersect the windward rain ray with an ellipsoid, keeping the nearer
// (upper) root. x is the horizontal intercept at the height of the centre.
export function shoulderHit(x,z,rx,ry,rz,slope=drift){
  const a=(slope/rx)**2+1/(ry*ry),b=slope*x/(rx*rx)
  const d=b*b-a*((x/rx)**2+(z/rz)**2-1)
  return d>=0?(b+Math.sqrt(d))/a:-Infinity
}

// The umbrella's centre is the tip at the top of the shaft. Solve the
// curved profile at its actual tilt; a ray outside the hem passes through.
export function canopyHit(x,z,axis,r,slope=drift){
  if(r<=0)return -Infinity
  const normal=axis.y-slope*axis.x
  if(normal<.1)return -Infinity
  const offset=axis.x*x+axis.z*z
  const closed=Math.sqrt(Math.max(0,1-(r/79)**2))
  let h=-offset/normal
  for(let i=0;i<6;i++){
    const d=h*normal+offset
    const t=Math.sqrt(Math.max(0,(x-h*slope)**2+h*h+z*z-d*d))/r
    if(t>1.9)return -Infinity
    const q=Math.min(1,t)
    const depth=21*q*q+11*q**5
    h=-(offset+depth+closed*(Math.hypot(79*q,depth)-depth))/normal
  }
  const d=h*normal+offset
  return (x-h*slope)**2+h*h+z*z-d*d<=r*r?h:-Infinity
}

export function mobileRain(columns,yard){
  const {rays,landings,near,slope=drift}=columns
  const changed=[],value=landings.array
  function reset(){
    for(let i=0;i<changed.length;i+=3)landings.setXY(changed[i],changed[i+1],changed[i+2])
    if(changed.length)landings.needsUpdate=true
    changed.length=0
  }
  function intercept(x,y,z,r,type,solve){
    near(x+slope*y,z,r,k=>{
      const ground=rays.getX(k)
      const delta=solve(ground-x-slope*y,rays.getY(k)-z)
      if(!(y+delta>landings.getX(k)))return
      // Keep one original height for rays that meet both coat and canopy.
      if(value[2*k+1]<surface.coat)changed.push(k,value[2*k],value[2*k+1])
      landings.setXY(k,y+delta,type)
    })
  }
  function person(pos,height){
    if(!(height>0))return
    const x=pos.x-yard.x,y=pos.y-yard.y,z=pos.z-yard.z
    intercept(x,y+height*.91,z,height*.12,surface.coat,
      (u,v)=>shoulderHit(u,v,height*.094,height*.108,height*.094,slope))
    intercept(x,y+height*.724,z,height*.21,surface.coat,
      (u,v)=>shoulderHit(u,v,height*.18,height*.09,height*.154,slope))
  }
  function umbrella(cover,axis){
    if(cover?.w>0)intercept(cover.x-yard.x,cover.y-yard.y,cover.z-yard.z,cover.w+86,
      surface.umbrella,(u,v)=>canopyHit(u,v,axis,cover.w,slope))
  }
  function finish(){
    if(changed.length)landings.needsUpdate=true
  }
  return {person,umbrella,finish,reset}
}
