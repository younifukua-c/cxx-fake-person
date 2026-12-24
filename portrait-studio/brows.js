import * as T from '/three/three.module.js'
import {distribution} from './follicles.js'

// Distribute roots by skin area. Each one stays on the same triangle
// through skull blends, unilateral editing and animated brow raises.
function roots(geometry){
 const {rest}=geometry.attributes,triangles=geometry.index.array
 const triangle=new T.Triangle(),p=new T.Vector3(),n=new T.Vector3()
 const {a,b,c}=triangle,points=[]
 let state=8741
 const roll=()=>((state=Math.imul(state,1664525)+1013904223>>>0)/4294967296)
 for(let t=0;t<triangles.length;t+=3){
   const i=triangles[t],j=triangles[t+1],k=triangles[t+2]
   a.fromBufferAttribute(rest,i)
   if(a.y<80||a.y>115||a.z<32)continue
   b.fromBufferAttribute(rest,j);c.fromBufferAttribute(rest,k)
   if(triangle.getNormal(n).z<.22)continue
   const count=Math.floor(triangle.getArea()*2.45+roll())
   for(let r=0;r<count;r++){
     const d=Math.sqrt(roll()),w=d*roll()
     p.copy(a).multiplyScalar(1-d).addScaledVector(b,w).addScaledVector(c,d-w)
     const side=Math.sign(p.x),u=Math.abs(p.x),s=(u-10)/45
     if(s<0||s>1)continue
     const row=p.y-98.2+.009*(u-39)**2-side
     const width=(3.3+1.3*Math.sin(Math.PI*s))*(1-.6*s**3)
     if(Math.abs(row)>width*1.46+3.5||s<.08*roll())continue
     const tuft=.12*Math.sin(1.7*u+side)+.36*(roll()-.5)
     const angle=1.24*Math.exp(-s*6)+.28-.71*s-.12*row+tuft
     points.push({i,j,k,l:1-d,m:w,r:d-w,side,angle,s,row,width,x:p.x,y:p.y,pick:roll(),
       length:(3.3+roll()*4.4)*(.88+.28*s),
       tone:roll(),pale:roll(),opacity:.36+roll()*.26})
   }
 }
 return points
}

export function attachBrows(face){
 const source=face.geometry,points=roots(source)
 const {rest}=source.attributes
 const shadow=new T.BufferAttribute(new Float32Array(rest.count),1)
 source.setAttribute('browMask',shadow)
 const {normal,position}=source.attributes,raise=source.morphAttributes.position[2]
 const geo=new T.BufferGeometry(),vertices=points.length*5
 const xyz=new T.BufferAttribute(new Float32Array(vertices*3),3)
 const facing=new T.BufferAttribute(new Float32Array(vertices*3),3)
 const color=new T.BufferAttribute(new Float32Array(vertices*4),4)
 const lift=new T.BufferAttribute(new Float32Array(vertices*3),3)
 const indices=[]
 const sample=(attr,q,h)=>attr.array[q.i*3+h]*q.l+attr.array[q.j*3+h]*q.m+attr.array[q.k*3+h]*q.r
 for(const [i,q] of points.entries()){
   const height=sample(raise,q,1)
   for(let j=i*5;j<i*5+5;j++){
     lift.setY(j,height)
     if(j%5)indices.push(j-1,j)
   }
 }
 geo.setIndex(indices)
 geo.setAttribute('position',xyz)
 geo.setAttribute('normal',facing)
 geo.setAttribute('color',color)
 geo.morphTargetsRelative=true
 geo.morphAttributes.position=[lift]
 const strands=new T.LineSegments(geo,new T.MeshLambertMaterial({vertexColors:true,transparent:true,depthWrite:false}))
 strands.receiveShadow=true
 strands.name='studio-brows'
 strands.raycast=()=>{}
 strands.frustumCulled=false
 strands.onBeforeRender=()=>{strands.morphTargetInfluences[0]=face.morphTargetInfluences[2]}
 face.add(strands)
 const p=new T.Vector3(),n=p.clone(),across=p.clone(),up=p.clone(),v=p.clone()
 function read(attr,q,out){return out.set(sample(attr,q,0),sample(attr,q,1),sample(attr,q,2))}
 return values=>{
   let i=0
   const area=distribution(values,true),smooth=T.MathUtils.smoothstep
   for(let h=0;h<rest.count;h++){
     const x=rest.getX(h),u=Math.abs(x),y=rest.getY(h)
     if(y<72||y>121||u<6||u>63||rest.getZ(h)<25)continue
     const a=area(x,y)
     const row=y-99+.009*(u-39)**2-Math.sign(x)-3.5*a.Lift
     shadow.setX(h,Math.exp(-.036*row*row)*smooth(u,8,18)*(1-smooth(u,47,60))*a.density*a.shadow)
   }
   shadow.needsUpdate=true
   const fullness=Math.max(0,values.browSize)
   for(const q of points){
     const a=area(q.x,q.y)
     const row=q.row-3.5*a.Lift,edge=Math.abs(row/q.width)
     const coverage=T.MathUtils.clamp((.95-.55*edge*edge)*a.density,0,1)
     const fade=T.MathUtils.clamp(10*(coverage-(q.pick+a.shift)%1),0,1)
     if(!fade){
       for(let j=0;j<5;j++){xyz.setXYZ(i,0,0,0);color.setXYZW(i++,0,0,0,0)}
       continue
     }
     read(position,q,p)
     read(normal,q,n).normalize()
     across.set(q.side,0,0).addScaledVector(n,-q.side*n.x).normalize()
     up.crossVectors(n,across).multiplyScalar(q.side)
     const pale=(q.pale+a.shift)%1<a.grey
     const tint=(pale?.16:.006*a.pigment)*(.65+q.tone)
     const alpha=Math.min(.95,fade*q.opacity*(.78+.67*values.browHair)*(1-.34*edge)*(pale?1.34:1)*Math.max(1,Math.sqrt(a.density)))
     const inner=1-T.MathUtils.smoothstep(q.s,.04,.52)
     const comb=inner*(.67+.23*Math.sin(q.s*57+q.side))+.45*(q.pale-.5)
     const length=q.length*(1-.17*edge)*(1+fullness*(inner*.42+q.tone*.56))*a.length
     for(let j=0;j<=4;j++){
       const t=j*.25,angle=q.angle+.42*a.Lift+.87*a.Comb-.28*t+fullness*(comb-.39*t+.047*row)
       v.copy(p).addScaledVector(across,Math.cos(angle)*length*t)
         .addScaledVector(up,Math.sin(angle)*length*t).addScaledVector(n,.08+.7*t+.48*Math.sin(t*Math.PI))
       xyz.setXYZ(i,v.x,v.y,v.z)
       facing.setXYZ(i,n.x,n.y,n.z)
       color.setXYZW(i++,tint*1.23,tint,tint*.85,alpha*(1-.91*t*t))
     }
   }
   xyz.needsUpdate=facing.needsUpdate=color.needsUpdate=true
   geo.computeBoundingSphere()
 }
}
