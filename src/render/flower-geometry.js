import * as T from '/three/three.module.js'
import {noise,v} from './garden-craft.js'

const {sin,cos,PI}=Math
export const petals={
  daisy:{count:17,colour:0xfff5dc,length:3.55,width:.53,rise:-.58},
  flax:{count:5,colour:0x90b5fa,length:3.13,width:1.86,rise:.48},
  buttercup:{count:5,colour:0xffc536,length:2.64,width:1.51,rise:1.24}
}
const green=0x78934b
// UVs below are landmarks on the original 8192 px scan in 1/640 units.
// Two rays, a pollen disk, a section of stem and one leaf midrib.
const scanWidth=240,scanHeight=320
export const rayCrop=[scanWidth*12.8,scanHeight*12.8]

export function bouquet(kind,close){
  const pos=[],rgb=[],index=[],samples=[],roots=[]
  // All layers share sockets, independent of how many leaves were cut.
  const stems=noise(36404),random=noise(74653)
  let foot
  function put(p,tint,l,x=0,y=0,strength=0){
    pos.push(p.x,p.y,p.z)
    const c=new T.Color(tint).multiplyScalar(l)
    rgb.push(c.r,c.g,c.b)
    samples.push(x/scanWidth,1-y/scanHeight,strength)
    roots.push(foot.x,foot.z)
    return pos.length/3-1
  }
  function grid(rows,cols,vertex){
    const first=pos.length/3
    for(let i=0;i<=rows;i++)for(let j=0;j<=cols;j++){
      vertex(i/rows,j/cols)
      if(!i||!j)continue
      const b=first+i*(cols+1)+j,a=b-cols-1
      index.push(a-1,a,b-1,b-1,a,b)
    }
  }
  function blade(p,yaw,length,width,rise,curve,tint,leaf,alternate=false){
    const dx=cos(yaw),dz=sin(yaw)
    const roll=.19*sin(3.7*yaw)
    grid(close?10:4,close?6:2,(f,u)=>{
      const side=u*2-1
      const shape=leaf?sin(PI*f):Math.pow(sin(PI*f),.47)*(.57+.86*f)
      const edge=Math.max(.025,shape)
      const lobes=leaf?1-.2*Math.sin(f*PI*5+side)*Math.abs(side):1
      const w=width*edge*side*lobes
      const rib=width*edge*(.24*side*side+roll*side+.07*cos(side*PI*3))
      const notch=leaf?0:Math.pow(f,6)*(.055*cos(PI*side*2.5)+side*side*.095)
      const reach=length*(f-notch)
      const point=v(p.x+dx*reach-dz*w,p.y+f*(rise+curve*f)+rib,p.z+dz*reach+dx*w)
      if(leaf){
        const u=side*edge
        put(point,tint,.66+.44*f+.07*side,139+92*f+2.8*u,290-28*f-3*sin(PI*f)+9*u,2)
      }else{
        const x=alternate?103-86*f+side*edge*4:109-92*f+side*edge*.4
        const y=alternate?55+51*f+side*edge*5.6:23+6*f+side*edge*7.1
        put(point,tint,.55+.5*Math.sqrt(f)+.05*side,x,y,1)
      }
    })
  }
  function stem(a,b,r,top){
    const n=close?9:5
    grid(close?4:1,n,(f,u)=>{
      const point=a.clone().lerp(b,f)
      const radius=r+(top-r)*f
      point.x+=cos(2*PI*u)*radius
      point.z+=sin(2*PI*u)*radius
      put(point,green,.78+.15*f+.14*cos(6*PI*u),49+69*f,149-63*f-2*sin(PI*f)+2*cos(2*PI*u),2)
    })
  }
  function flower(p,angle,tilt){
    const start=pos.length
    const {count,colour,length,width,rise}=petals[kind]
    const size=.8+.37*random(),yaw=random()*PI
    const disk=kind==='daisy'?1.06:.68
    grid(close?6:3,close?18:9,(f,u)=>{
      const dx=cos(2*PI*u)*f,dz=sin(2*PI*u)*f
      put(v(p.x+dx*disk,p.y+1.05-.8*f*f,p.z+dz*disk),0xf5a22c,1.12-.28*f,
        104+dx*27,201+dz*27,-1)
    })
    if(close)for(let j=0;j<39;j++){
      const a=j*2.39996,r=Math.sqrt(j/40)
      const center=v(p.x+cos(a)*r*disk,p.y+1.01-.8*r*r,p.z+sin(a)*r*disk)
      grid(1,5,(h,u)=>{
        const w=disk*(.105-.06*h)
        put(v(center.x+w*cos(PI*2*u),center.y+.18*h,center.z+w*sin(PI*2*u)),0xffb42c,.63+.62*h+.13*sin(a))
      })
    }
    for(let j=0;j<count;j++){
      const a=yaw+2*PI*j/count,offset=disk*.63
      const base=v(p.x+offset*cos(a),p.y+.32,p.z+offset*sin(a))
      blade(base,a,length*size*(1+.06*sin(7*a)),width*size,.43+.37*sin(a),rise,colour,false,j%2===0)
      if(close&&j%2===0)blade(p,a+.25,1.5,.29,-.32,.35,green,true)
    }
    // Rotate the disk, florets, rays and calyx at the same stem joint.
    const axis=v(-sin(angle),0,cos(angle)),local=v()
    for(let i=start;i<pos.length;i+=3){
      local.fromArray(pos,i).sub(p).applyAxisAngle(axis,tilt).add(p).toArray(pos,i)
    }
  }
  for(let i=0;i<5;i++){
    const a=i*2.4,r=i===0?0:5+stems()*8
    foot=v(cos(a)*r,0,sin(a)*r)
    const h=i===0?42:25+stems()*14
    if(kind==='basal'){
      for(let j=0;j<5;j++)blade(foot,a+2.4*j,6+random()*9,.9+random(),7+random()*6,-5,green,true)
      continue
    }
    const elbow=v(foot.x*1.36,h*.62,foot.z*1.36),head=v(foot.x*1.62,h,foot.z*1.62)
    stem(foot,elbow,.43,.31)
    stem(elbow,head,.31,.22)
    for(let k=1;k<=3;k++){
      const joint=foot.clone().lerp(elbow,.32*k)
      blade(joint,a+k*2.7,6+random()*4,1.12,5.7,-2,green,true)
    }
    flower(head,a+.42,.18+.25*(.5+.5*sin(a*1.32)))
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  geo.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
  geo.setAttribute('raySample',new T.Float32BufferAttribute(samples,3))
  geo.setAttribute('stemRoot',new T.Float32BufferAttribute(roots,2))
  geo.setIndex(index)
  geo.computeVertexNormals()
  return geo
}
