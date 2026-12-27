import * as T from '/three/three.module.js'
import {surface} from './estate-surfaces.js'
import {tailoring,radius,scanPreview} from './inspection-tailoring.js'

const {lerp}=T.MathUtils
const span=radius*Math.PI
const waist=32

// The upper two rows follow the lower edge of the belt in the moving
// thigh's local space. Ease back into the original leg before the pocket.
// The inward arc closes along the inseam rather than bulging over the lap.
function joinRise(shirt,row,leg,sign){
  const waist=shirt.geometry.attributes.position
  const geo=leg.geometry,p=geo.attributes.position
  const start=p.count-3*32,rest=p.array.slice(start*3)
  const transform=new T.Matrix4(),last=new T.Matrix4(),pt=new T.Vector3()
  let version=-1
  return ()=>{
    leg.updateWorldMatrix(true,false)
    transform.copy(leg.matrixWorld).invert().multiply(shirt.matrixWorld)
    if(version===waist.version&&last.equals(transform))return
    version=waist.version
    last.copy(transform)
    for(let j=0;j<3;j++)for(let i=0;i<32;i++){
      const k=(i*sign+36)%32
      const inner=Math.abs(Math.cos(Math.min(k,16)*Math.PI/16))**5
      const col=(64+sign*2*Math.min(k,16))%64
      pt.fromBufferAttribute(waist,row+col)
      if(k>16){
        const t=(k-16)/16
        pt.x=0
        pt.z=lerp(waist.getZ(row+32),waist.getZ(row),t)
      }
      if(j===2){
        pt.multiplyScalar(.95)
        pt.y+=13
      }else if(j===0){
        // Darts either side of the fly, continuous into the inner seam.
        pt.z*=.96-.28*inner
        pt.y-=42+23*inner
      }
      pt.applyMatrix4(transform)
      if(j===0){
        const influence=.37+.63*inner
        pt.x=lerp(rest[3*i],pt.x,influence)
        pt.y=lerp(rest[3*i+1],pt.y,influence)
        pt.z=lerp(rest[3*i+2],pt.z,influence)
      }
      p.setXYZ(start+j*32+i,pt.x,pt.y,pt.z)
    }
    p.needsUpdate=true
    geo.computeVertexNormals()
    geo.computeBoundingSphere()
    leg.userData.fitTrim?.()
  }
}

// Everything here stays with the tucked shirt, even while the owner
// hands the outer layer to the keeper. Do not parent hardware to a lapel.
export function beltFront({grid,cord,stitch},twill,halfWidth=span){
  const leather=surface('saddle',{tint:0xe2baad,rough:.92,normal:1.35,leaves:true})
  leather.name='hide'
  leather.onBeforeCompile=shader=>scanPreview(shader,'.135,.064,.036')
  leather.vertexColors=twill.vertexColors=true
  const metal=new T.MeshStandardMaterial({name:'brass',color:0xc8a268,roughness:.37,metalness:.55,side:T.DoubleSide})
  const dark=new T.MeshStandardMaterial({name:'eyelets',color:0x20130c,roughness:.97,side:T.DoubleSide})
  const thread=new T.MeshStandardMaterial({name:'thread',color:0x9c7450,roughness:.84,side:T.DoubleSide})
  // Swept cross-sections give the leather a rolled, dark cut edge.
  function strap(left,right,lift){
    const section=[[-15,0,.46],[-14,2,.63],[-12,3,.95],[0,3.5,1],[12,3,.95],[14,2,.72],[15,0,.49]]
    grid(leather,Math.ceil((right-left)/8),section.length-1,(u,v)=>{
      const [y,h,c]=section[Math.round(v*(section.length-1))]
      const x=lerp(left,right,u)
      return [x,waist+y,lift+h,c*(.96+.04*Math.sin(x*.37))]
    })
  }
  grid(twill,Math.ceil(halfWidth/4.2),4,(u,v)=>[lerp(-halfWidth,halfWidth,u),waist-21+14*v,1.5+.5*Math.sin(v*Math.PI),.92-.38*v])
  strap(-halfWidth,halfWidth,3.2)
  strap(-29,Math.min(halfWidth,74),6.8)
  for(const side of [-1,1]){
    if(halfWidth<99)continue
    stitch(thread,99,t=>[lerp(-27,72,t),waist+side*11,10.1])
    // Belt loops are cut from the same twill as the trouser waist.
    grid(twill,4,8,(u,v)=>[side*(87+12*u),waist-21+42*v,2.8+6*Math.sin(Math.PI*v)**.46,.69+.28*Math.sin(Math.PI*u)])
  }
  grid(leather,6,10,(u,v)=>[28+10*u,waist-16+32*v,6+7*Math.sin(Math.PI*v)**.4,.74+.26*Math.sin(Math.PI*u)])
  for(const x of [-5,11,49,65]){
    if(x+2>halfWidth)continue
    grid(dark,16,2,(u,v)=>[x+1.6*v*Math.cos(u*Math.PI*2),waist+1.38*v*Math.sin(u*Math.PI*2),10.6+.4*v])
  }
  const outline=[[-21,-10],[-19,-15],[-14,-17],[14,-17],[20,-15],[22,-10],[22,10],
    [20,15],[14,17],[-14,17],[-19,15],[-21,10],[-21,-10]]
  cord(metal,outline.map(([x,y])=>[x,y+waist,13.2]),2.65,72,12)
  cord(metal,[[-23,waist,12],[-19,waist,16],[-9,waist,15],[-5,waist,10]],1.85,12,10)
}

export function hikingBelt(shirt,twill,legs){
  const cut=tailoring(shirt,64)
  // The last hidden shirt ring is the common seam for both trouser legs.
  const geo=shirt.geometry
  const p=geo.attributes.position
  const start=Array.from({length:p.count/64},(_,j)=>j*64).findLast(i=>p.getY(i)<waist-5)
  geo.setIndex(Array.from(geo.index.array).filter((_,k,all)=>{
    const i=k-k%3
    return Math.min(all[i],all[i+1],all[i+2])>=start
  }))
  beltFront(cut,twill)
  cut.finish('waist')
  const fit=shirt.userData.fitTrim
  const bindings=legs.map(({leg,sign})=>joinRise(shirt,start,leg,sign))
  shirt.userData.fitTrim=()=>{
    fit()
    shirt.updateWorldMatrix(true,false)
    for(const bind of bindings)bind()
  }
}
