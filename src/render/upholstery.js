import * as T from '/three/three.module.js'
import {mesh} from './sculpt.js'

// Form soft leather over a rounded frame. Ribbing is strongest near a
// seam or button. The top of the seat stays at the existing sit contact.
const leather=new WeakMap()
export function upholstered(root,hide,x,y,z,w,h,d,r,part){
  if(!leather.has(hide)){
    const mat=hide.clone()
    mat.vertexColors=true
    leather.set(hide,mat)
  }
  const half=new T.Vector3(w,h,d).multiplyScalar(.5)
  const radius=Math.min(r,half.x-.5,half.y-.5,half.z-.5)
  const core=half.clone().addScalar(-radius)
  const lo=core.clone().negate()
  const div=a=>Math.max(8,Math.ceil(a/3.6))
  const g=new T.BoxGeometry(w,h,d,div(w),div(h),div(d))
  const {position:p,uv,normal}=g.attributes
  const colors=new T.BufferAttribute(new Float32Array(p.count*3),3)
  const pos=new T.Vector3(),dir=new T.Vector3()
  for(let i=0;i<p.count;i++){
    const face=normal.getX(i)?0:normal.getY(i)?1:2
    pos.fromBufferAttribute(p,i)
    dir.copy(pos)
    pos.clamp(lo,core)
    dir.sub(pos).normalize()
    pos.addScaledVector(dir,radius)
    const a=pos.x,b=pos.y,c=pos.z
    const u=face===0?c:a,v=face===1?c:b
    const bulge=(1-(a/half.x)**2)*(1-(b/half.y)**2)
    const worn=Math.max(dir.y,0)
    const hollow=part==='cushion'?worn*(1-(a/half.x)**2)*(1-(c/half.z)**2):0
    const tuft=part==='tuft'&&c>0?Math.exp(-((Math.abs(a)-.22*w)**2+(Math.abs(b)-13)**2)/37):0
    const seam=1-Math.max(Math.abs(dir.x),Math.abs(dir.y),Math.abs(dir.z))
    const fold=Math.sin(u*.49+v*.12+.46*Math.sin(v*.63))*Math.cos(v*.38-u*.16)
    const give=seam*fold*1.7+.75*bulge*Math.abs(dir.z)-2.1*tuft-.7*hollow
    pos.addScaledVector(dir,give)
    p.setXYZ(i,pos.x,pos.y,pos.z)
    uv.setXY(i,u/73+x*.01+.4,v/73+.17*y)
    const stretch=Math.sin(.18*a+.22*c+Math.cos(.43*b))
    const dye=.93+.107*Math.sin(a*.067+c*.12)+.075*Math.cos(b*.17+c*.19)+.056*stretch
    const wear=.27*worn+.82*seam+.25*hollow
    const shade=dye-.56*tuft+.24*fold*(seam+tuft)-.17*Math.max(-b/half.y,0)
    colors.setXYZ(i,shade+wear*1.4,shade+wear,shade+wear*.72)
  }
  g.setAttribute('color',colors)
  g.computeVertexNormals()
  return mesh(root,g,leather.get(hide),x,y,z)
}
