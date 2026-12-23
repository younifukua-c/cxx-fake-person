import * as T from '/three/three.module.js'

// From proximal knuckle to nail. Each sample pairs a cross section of
// the open finger (distance down the hand, dorsal and radial offsets)
// with its new centre in handset coordinates (across, up, toward glass).
const paths=[
 [[45,6,26,-26,5,-27],[56,5,23,-19,10,-23],[84,-1,24,9,17,-17.4],
  [94,-6,24,19,19,-14],[104,-10,23,28,18.6,-9],[113,-13,23,32.4,17.5,.7]],
 [[45,9,8,-17,-9,-26],[57,7,7.5,-10,-5,-22.2],[86,5.5,7.5,19,1,-16.7],
  [95,1.5,7,27,2,-13],[105,-5,7,33,2,-5],[114,-10,6,31.6,1,4],[119,-11,6,27.4,.5,8]],
 [[45,8,-8,-10,-22,-24],[55,6,-6,-4,-18.5,-21.5],[80,4.5,-11,20,-13.7,-16.4],
  [90,-2,-13,29,-13.2,-11],[101,-9,-15,33.5,-14.5,-1],[110,-13,-15,26,-16.3,8.8]],
 [[43,0,-24,-6,-35,-25],[53,3,-21,3,-31,-20],[72,-2,-26,21,-28,-15],
  [79,-7,-28,27,-27.6,-11],[87,-13,-29,32,-29.5,-6],[94,-16,-28,32.4,-31,1]]
].map(samples=>{
 const centres=samples.map(s=>new T.Vector3(...s.slice(3)))
 const axis=centres[2].clone().sub(centres[1]).normalize()
 return {samples,centres,axis,curve:new T.CatmullRomCurve3(centres,false,'catmullrom',.48)}
})
const {smoothstep,lerp,clamp}=T.MathUtils

// The coarse hand uses rings rather than skin weights. Sample the same
// neutral ray as the scan so its joint centres follow the same bend.
export function fingerSection(digit,t,out){
 const {samples}=paths[Math.min(3,digit)]
 const length=lerp(47,samples.at(-1)[0],t)
 let j=1
 while(j<samples.length-1&&samples[j][0]<length)j++
 const a=samples[j-1],b=samples[j],u=(length-a[0])/(b[0]-a[0])
 return out.set(lerp(a[1],b[1],u),-length,lerp(a[2],b[2],u))
}

// The thumb opposes the fingers. Carry each section around the rim in
// its own tangent frame, including the nail, instead of shearing the pad.
const curveFor=points=>new T.CatmullRomCurve3(points.map(a=>new T.Vector3(...a)),false,'catmullrom',.48)
// A separate authored pose for the anomaly. Never infer anatomy from
// handedness, clipping, camera angle or a failed model load.
const hooked=curveFor([
 [-40,-18,-20],[-41,-12,-13],[-41,-6,-7],[-40,0,-1],[-37,5,4],[-31,9,8],[-23,12,10]
])
const natural=curveFor([
 [-43,-13,-22],[-42,-8,-16],[-41,-3,-10],[-39,2,-4],[-36,7,1.5],[-32,12,5.5],[-28,17,8.5]
])
// Keep the thenar pad broad as the tip travels around the edge. The
// lower and upper contacts lie on the same strip of glass.
const touchLow=curveFor([
 [-43,-19,-16],[-43,-17,-9],[-42,-15,-1],[-38,-13,7],[-30,-11,12],[-22,-9,10],[-14,-7,7]
])
const touchHigh=curveFor([
 [-43,-14,-16],[-43,-10,-8],[-41,-6,0],[-38,-1,7],[-30,4,12],[-22,9,10],[-14,14,7]
])
function oppose(p,x,length,z,w,hook,contact){
 const opposition=contact||(hook?hooked:natural)
 const weight=w*smoothstep(length,hook?31:19,hook?51:54)
 if(!weight)return
 const u=clamp((length-36)/39,0,1)
 const direction=opposition.getTangent(u)
 // Roll the nail bed outward as the last joint presses the rim.
 const roll=smoothstep(u,.04,.87)
 const radial=contact?new T.Vector3(-.75+.56*roll,.42+.09*roll,-.22+1.1*roll):
   hook?new T.Vector3(-.68,.57-.32*roll,-.36+1.12*roll):
   new T.Vector3(-.84,.41-.46*roll,-.32+1.01*roll)
 const across=radial.clone().cross(direction).normalize()
 radial.crossVectors(direction,across)
 const dx=x+20.5+(length-52)*.26
 const dz=z-34.5-(length-59)*.073
 const target=opposition.getPoint(u).addScaledVector(direction,Math.max(0,length-75))
 target.addScaledVector(across,dx*(hook?1.04:1.23)).addScaledVector(radial,dz*1.24)
 p.lerp(target,weight)
}

// A rounded clearance envelope lets the pads roll around the long
// edges. Include the camera island and side keys, even at a grazing angle.
function clearDevice(p){
 if(Math.abs(p.y)>59||Math.abs(p.x)>36)return
 const back=p.z<=0
 const x=Math.abs(p.x),z=Math.abs(p.z)
 const margin=back?4.12+1.95*smoothstep(p.y,23,29):4.61
 const side=27.81+.56*smoothstep(p.y,11,16)*(1-smoothstep(p.y,28,32))
 if(x>=side||z>=margin)return
 if(x<=24){p.z=back?-margin:margin;return}
 const ex=(x-24)/(side-24),ez=Math.max(0,z-.65)/(margin-.65)
 const scale=1/Math.max(ex,ez)
 p.x=Math.sign(p.x)*(24+(x-24)*scale)
 if(ez>0)p.z=(back?-1:1)*(.65+(z-.65)*scale)
}

function wrap({samples,curve,centres,axis},length,x,z,out,tangent){
 let j=1
 while(j<samples.length-1&&samples[j][0]<length)j++
 const a=samples[j-1],b=samples[j],f=(length-a[0])/(b[0]-a[0])
 const t=clamp((j-1+f)/(samples.length-1),0,1)
 // MCP to PIP is one rigid segment. Soften only the joint at either
 // end. A spline through the shaft bows the whole finger backwards.
 if(j===2){
   out.lerpVectors(centres[1],centres[2],f)
   tangent.copy(axis)
 }else{
   curve.getPoint(t,out)
   curve.getTangent(t,tangent)
   if(j===1||j===3){
     const tip=j===1?1:2
     tangent.lerp(axis,1-smoothstep(Math.abs(length-samples[tip][0]),0,4)).normalize()
   }
 }
 // Rotate the nail bed around the bezel together with its fingertip.
 const thick=(x-lerp(a[1],b[1],f))*1.02
 const along=length-clamp(length,samples[0][0],samples.at(-1)[0])
 out.addScaledVector(tangent,along)
 // Use a frame perpendicular to the phalanx. Adding the lateral offset
 // in world Y used to shear the whole pad when the fingertip curled down.
 const flat=Math.hypot(tangent.x,tangent.z)
 const side=(z-lerp(a[2],b[2],f))*1.01
 out.x+=(thick*tangent.z-side*tangent.y*tangent.x)/flat
 out.z-=(thick*tangent.x+side*tangent.y*tangent.z)/flat
 out.y+=side*flat
}

// A triangle can cut a corner even with all its vertices outside. On
// fitting, move the affected pad onto a separating plane of the case.
function clearTriangles(points,index){
 const box=new T.Box3(new T.Vector3(-28.12,-55.1,-3.95),new T.Vector3(28.12,55.1,4.45))
 const tri=new T.Triangle(),mid=new T.Vector3(),normal=new T.Vector3()
 for(let pass=0;pass<6;pass++){
   let changed=false
   for(let j=0;j<index.length;j+=3){
     tri.set(points[index[j]],points[index[j+1]],points[index[j+2]])
     if(!box.intersectsTriangle(tri))continue
     tri.getMidpoint(mid)
     normal.set(Math.sign(mid.x)*Math.max(0,Math.abs(mid.x)-21),0,mid.z*1.6).normalize()
     if(!normal.lengthSq())normal.z=-1
     const limit=Math.abs(normal.x)*28.12+Math.abs(normal.z)*(normal.z<0?3.95:4.45)+.15
     for(let k=0;k<3;k++){
       const p=points[index[j+k]]
       p.addScaledVector(normal,Math.max(0,limit-normal.dot(p)))
     }
     changed=true
   }
   if(!changed)break
 }
}

// Relax the transition from the palm to the web and the four knuckles
// on the welded surface, once per fit. Leave the pads and nails intact.
function relax(points,index,strength){
 const links=new Map()
 for(let i=0;i<index.length;i+=3){
   for(let j=0;j<3;j++){
     const p=points[index[i+j]]
     if(!strength.get(p))continue
     if(!links.has(p))links.set(p,{neighbors:new Set(),mean:new T.Vector3()})
     links.get(p).neighbors.add(points[index[i+(j+1)%3]]).add(points[index[i+(j+2)%3]])
   }
 }
 for(let pass=0;pass<8;pass++){
   for(const {neighbors,mean} of links.values()){
     mean.set(0,0,0)
     for(const other of neighbors)mean.add(other)
     mean.divideScalar(neighbors.size)
   }
   for(const [p,{mean}] of links)p.lerp(mean,strength.get(p))
 }
}

function fitGrip(pos,mesh,device,sign,hook,contact){
 const {weights,index,base=pos.count}=mesh
 const rest=pos.array.slice(),target=rest.slice(),wrist=[]
 const strength=new Map()
 const points=[],welds=new Map(),end=new T.Vector3(),tangent=new T.Vector3()
 const local=device.quaternion.clone().invert()
 // The forearm enters the grip from below. The metacarpals spread
 // across the case before the three joints of each finger flex. Transport
 // the palm as a whole, so the little finger doesn't fold at the web.
 const along=new T.Vector3(.725,.56,.38).normalize()
 const backAxis=new T.Vector3(.34,.174,-.93)
 const radial=along.clone().cross(backAxis).normalize()
 backAxis.crossVectors(radial,along)
 const palm=new T.Matrix4().makeBasis(backAxis,along,radial).setPosition(-48,-42,-43)
 const basePoint=new T.Vector3()
 for(let i=0;i<base;i++){
   const x=sign*pos.getX(i),z=pos.getZ(i),length=-pos.getY(i)
   if(length<22)wrist.push(i)
   const key=x+','+length+','+z
   if(welds.has(key)){points.push(welds.get(key));continue}
   const p=new T.Vector3().fromBufferAttribute(pos,i).sub(device.position).applyQuaternion(local)
   points.push(p);welds.set(key,p)
   const back=smoothstep(x,-8,10)
   const web=weights[5*i]*(hook?0:1)
   strength.set(p,smoothstep(length,-4,24)*(.21+.48*back+.37*web)*(1-smoothstep(length,47,web>.4?67:77)))
   if(length<1)continue
   p.x*=sign
   basePoint.set(x,length,z).applyMatrix4(palm)
   p.lerp(basePoint,smoothstep(length,1,49))
   const thumb=weights[5*i]*(1-smoothstep(x,-9,3))
   if(thumb>.01){
     p.x-=thumb*(hook?6:1.4)*smoothstep(length,15,35)
     p.y-=thumb*3*smoothstep(length,12,34)
     oppose(p,x,length,z,thumb,hook,contact)
   }else{
     // Settle the knuckles toward the case before curling the fingers.
     const seat=smoothstep(length,9,57)*(1-smoothstep(length,60,77))*(1-smoothstep(z,23,34))
     p.z+=6.2*seat
     for(let j=0;j<4;j++){
       const weight=weights[5*i+j+1]*smoothstep(length,44,paths[j].samples[1][0]+3)
       if(weight<=0)continue
       wrap(paths[j],length,x,z,end,tangent)
       p.lerp(end,weight)
     }
     if(p.x>-28&&p.x<28&&p.z<1)p.z=Math.min(p.z,-3.6)
   }
   clearDevice(p)
   p.x*=sign
 }
 relax(points,mesh.kept||index,strength)
 if(mesh.fit){
   while(points.length<pos.count)points.push(new T.Vector3())
   mesh.fit(points,sign,true)
 }
 clearTriangles(points,index)
 for(const p of mesh.fit?new Set(points):welds.values())p.applyQuaternion(device.quaternion).add(device.position)
 points.forEach((p,i)=>p.toArray(target,i*3))
 return {rest,target,wrist}
}

export function handsetGrip(pos,mesh,device,sign,hook=false){
 const {rest,target,wrist}=fitGrip(pos,mesh,device,sign,hook)
 const q=new T.Quaternion(),local=new T.Quaternion()
 const lift=new T.Vector3(0,0,1).applyQuaternion(device.quaternion)
 const outward=new T.Vector3(-sign,0,0).applyQuaternion(device.quaternion)
 let low,high
 const p=new T.Vector3()
 return (amount,rotation,touch)=>{
   if(touch?.reach&&!low){
     // Fit once from the open hand, never from the previous bent frame.
     const open=new T.BufferAttribute(rest,3)
     low=fitGrip(open,mesh,device,sign,false,touchLow).target
     high=fitGrip(open,mesh,device,sign,false,touchHigh).target
   }
   for(let i=0;i<rest.length;i++)pos.array[i]=lerp(rest[i],target[i],amount)
   if(touch?.reach){
     const {reach,swipe,press}=touch
     const clearance=6*(1-press)*reach+28*reach*(1-reach)
     const around=22*reach*(1-reach)
     for(let i=0;i<pos.count;i++){
       const k=3*i
       if(low[k]===target[k]&&high[k]===target[k]&&low[k+1]===target[k+1]&&high[k+1]===target[k+1]
         &&low[k+2]===target[k+2]&&high[k+2]===target[k+2])continue
       const pad=(mesh.weights[5*i]||0)*smoothstep(-rest[k+1],29,60)
       for(let j=k;j<k+3;j++)pos.array[j]+=amount*reach*(lerp(low[j],high[j],swipe)-target[j])
       pos.array[k]+=pad*(clearance*lift.x+around*outward.x)
       pos.array[k+1]+=pad*(clearance*lift.y+around*outward.y)
       pos.array[k+2]+=pad*(clearance*lift.z+around*outward.z)
     }
   }
   // Keep the forearm end inside the cuff while the palm rotates.
   if(amount){
     local.copy(rotation).invert()
     for(const i of wrist){
       p.fromBufferAttribute(pos,i)
       q.identity().slerp(local,amount*smoothstep(p.y,-22,25))
       p.applyQuaternion(q).toArray(pos.array,3*i)
     }
   }
   pos.needsUpdate=true
 }
}
