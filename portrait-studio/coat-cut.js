import * as T from '/three/three.module.js'

const {lerp,smoothstep}=T.MathUtils
// Same 32 meridians as the fitted pocket and the opening front panels.
const columns=32
// Neutral levels, half-width, front depth and back depth. Keep the last
// five rings of the original neck opening and its character-specific UVs.
const shell=[
 [-58,134,107,112],[-50,135,108,113],[-43,134,107,112],
 [44,126,101,103],[62,124,99,101],[78,123,98,100],[94,122,97,99],
 [111,121,96,98],[161,121,97,98],[215,125,100,101],
 [266,130,97,103],[306,137,85,98],[323,130,76,88]
]

// Refine the neutral mesh only once, before capturing body-slider offsets.
// The first five rows stay contiguous for hipPocket. UVs, atlas projection
// and seam coordinates are all carried over on the same vertical intervals.
export function tailorShell(geometry){
 const {position}=geometry.attributes
 const count=position.count/columns
 if(count!==18)throw Error('外套裁片截面与基础网格不符')
 const levels=[]
 for(let j=0;j<count;j++){
   const n=j<4||j>=13?1:j>=7&&j<=10?5:2
   for(let k=0;k<n;k++)levels.push(j+k/n)
 }
 const size=columns*levels.length
 const points=new T.Float32BufferAttribute(new Float32Array(size*3),3)
 const indices=[]
 for(let i=0;i<columns;i++){
   const a=i*2*Math.PI/columns,s=Math.sin(a),c=Math.cos(a)
   const path=Array.from({length:count},(_,j)=>{
     const p=new T.Vector3().fromBufferAttribute(position,j*columns+i)
     if(j<shell.length){
       const [height,radius,front,back]=shell[j]
       const w=j>=11?.51:.85
       p.x=lerp(p.x,radius*s,w)
       p.z=lerp(p.z,.5*(front-back+c*(front+back)),w)
       if(j<11)p.y=lerp(p.y,height+.00029*p.x*p.x,.78)
     }
     return p
   })
   const curve=new T.CatmullRomCurve3(path)
   for(const [row,t] of levels.entries()){
     const p=curve.getPoint(t/(count-1))
     const start=row*columns,k=start+i,l=start+(i+1)%columns
     points.setXYZ(k,p.x,p.y,p.z)
     if(row)indices.push(k-columns,l-columns,k,l-columns,l,k)
     if(i&&i<columns-1){
       if(!row)indices.push(0,l,k)
       if(row===levels.length-1)indices.push(start,k,l)
     }
   }
 }
 for(const [name,attr] of Object.entries(geometry.attributes)){
   if(name==='normal')continue
   if(attr===position){geometry.setAttribute(name,points);continue}
   const stride=columns*attr.itemSize
   const data=new attr.array.constructor(levels.length*stride)
   for(const [row,t] of levels.entries()){
     const low=Math.floor(t)*stride,high=Math.ceil(t)*stride
     for(let k=0;k<stride;k++)data[row*stride+k]=lerp(attr.array[low+k],attr.array[high+k],t%1)
   }
   geometry.setAttribute(name,new T.BufferAttribute(data,attr.itemSize,attr.normalized))
 }
 geometry.setIndex(indices)
 // A flat pattern is cut before the waist is gathered. Sampling the old
 // noisy radii here left a zigzag in every welt, check and pinstripe.
 const pattern=geometry.attributes.patternPoint
 for(let i=0;i<size;i++){
   const a=(i%columns)*2*Math.PI/columns,y=points.getY(i)
   const r=lerp(128,Math.hypot(points.getX(i),points.getZ(i)),smoothstep(y,292,372))
   pattern.setXYZ(i,r*Math.sin(a),y,r*Math.cos(a))
 }
 geometry.deleteAttribute('normal')
 geometry.computeVertexNormals()
 geometry.computeBoundingSphere()
}

// Sleeve sections follow the shoulder–elbow line. Both ends overlap the
// elbow pivot when it bends. Keep the original small diagonal folds.
// [height, lateral centre, lateral radius, front-to-back radius]
const upper=[
 [-184,23,38,39],[-174,22,38,40],[-164,21,39,41],[-154,19,38,40],
 [-145,18,39,41],[-132,16,40,43],[-117,15,41,45],[-76,10,44,48],
 [-45,6,46,49],[-20,2,45,48],[2,-3,42,44],[16,-9,36,36],
 [25,-17,27,26],[29,-23,16,15]
]
const forearm=[
 [-180,5,31,34],[-166,6,33,36],[-146,5,34,37],[-111,5,35,39],
 [-54,1,38,42],[-43,0,39,43],[-32,0,39,42],[-22,0,38,40],
 [-11,0,38,40],[0,0,38,40]
]
const trim={racer:1,track:.8,campus:.65,denim:.5,nordic:.4,sailor:.5,hearth:.35}
const padded=new Set(['polar','alpine','forest','rescue'])
export function easeFor(jacket){
 const snug=trim[jacket]??0
 return {snug,loft:padded.has(jacket)?.10:0}
}

export function tailorSleeve(mesh,sign,lower){
 const {position:p,patternPoint}=mesh.geometry.attributes
 const rows=lower?forearm:upper
 if(p.count!==columns*rows.length)throw Error('袖管截面与基础网格不符')
 for(let i=0;i<p.count;i++){
   const a=i%columns*2*Math.PI/columns
   const [y,offset,w,d]=rows[Math.floor(i/columns)]
   const x=sign*offset+w*Math.sin(a)
   const slope=lower?0:smoothstep(y,-42,27)*.24*(sign*x+12)
   const centerZ=lower?4*(1-smoothstep(y,-135,-45)):0
   // One pattern from cuff to shoulder, regardless of the two bone meshes.
   patternPoint.setXYZ(i,39*Math.sin(a),y+(lower?0:184),39*Math.cos(a))
   p.setXYZ(i,lerp(x,p.getX(i),.14),lerp(y-slope,p.getY(i),.24),lerp(centerZ+d*Math.cos(a),p.getZ(i),.14))
 }
}

// A single bent section across two rigid bones. The outside rows remain
// fitted to the wearer's arms. Both halves meet at the same moving ring,
// including when the phone gesture turns the forearm after the idle pose.
export function elbowJoin(top,cuff,elbow,fullness){
 const a=top.geometry.attributes.position,b=cuff.geometry.attributes.position
 const anchor=5*columns,end=b.count-columns,base=end-anchor
 function frame(mesh,stop){
   const m=new T.Matrix4()
   for(let node=mesh;node!==stop;node=node.parent){
     node.updateMatrix()
     m.premultiply(node.matrix)
   }
   return m
 }
 const upperFrame=frame(top,elbow.parent),lowerFrame=frame(cuff,elbow)
 const toUpper=upperFrame.clone().invert(),toLower=new T.Matrix4()
 const forearm=new T.Matrix4()
 const start=new T.Vector3(),finish=new T.Vector3(),point=new T.Vector3()
 const shift=new T.Vector3(),local=new T.Vector3(),pivot=elbow.position
 const normalA=new T.Matrix3(),normalB=new T.Matrix3()
 const invA=new T.Matrix3().getNormalMatrix(toUpper),invB=new T.Matrix3()
 const mid=new T.Quaternion(),rest=new T.Quaternion()
 const from=[],to=[],folds=[]
 const origin=new T.Vector3(),tip=new T.Vector3()
 for(let i=0;i<columns;i++){
   from.push(point.fromBufferAttribute(a,anchor+i).applyMatrix4(upperFrame).clone())
   to.push(point.fromBufferAttribute(b,base+i).applyMatrix4(lowerFrame).multiply(elbow.scale).clone())
   origin.add(from[i]);tip.add(to[i])
 }
 origin.divideScalar(columns);tip.divideScalar(columns)
 for(let i=0;i<columns;i++){from[i].sub(origin);to[i].sub(tip)}
 // Cut diagonally across the join. The two halves share the same
 // displacement at row five, including their inside/outside bias.
 for(let row=1;row<10;row++){
   const t=row/10,ease=Math.sin(Math.PI*t)**2
   const band=[]
   for(let i=0;i<columns;i++){
     const {x,z}=from[i],inside=smoothstep(z,-32,38)
     const u=t+.12*x/42+.05*z/42
     const ripple=.64*Math.sin(12.6*u)+.36*Math.sin(20*u+.5)
     band.push({rest:ease*(.013+.036*ripple),bend:ease*((.028+.089*ripple)*inside-.018*(1-inside))})
   }
   folds.push(band)
 }
 function join(){
   elbow.updateMatrix()
   forearm.multiplyMatrices(elbow.matrix,lowerFrame)
   toLower.copy(forearm).invert()
   finish.copy(tip).applyQuaternion(elbow.quaternion)
   start.subVectors(origin,pivot)
   const bend=smoothstep(Math.abs(elbow.rotation.x),.08,1.58)
   for(let row=1;row<10;row++){
     const t=row/10
     mid.slerpQuaternions(rest,elbow.quaternion,t)
     shift.copy(pivot).addScaledVector(start,(1-t)**2).addScaledVector(finish,t*t)
     const radius=1+(.68*fullness-.038)*4*t*(1-t)
     for(let i=0;i<columns;i++){
       const fold=folds[row-1][i]
       point.lerpVectors(from[i],to[i],t).multiplyScalar(radius+fold.rest+bend*fold.bend).applyQuaternion(mid).add(shift)
       if(row<=5){
         local.copy(point).applyMatrix4(toUpper)
         a.setXYZ(anchor-row*columns+i,local.x,local.y,local.z)
       }
       if(row>=5){
         local.copy(point).applyMatrix4(toLower)
         b.setXYZ(end-(row-5)*columns+i,local.x,local.y,local.z)
       }
     }
   }
   a.needsUpdate=b.needsUpdate=true
   top.geometry.computeVertexNormals();cuff.geometry.computeVertexNormals()
   // Derive seam normals from the neighbouring rows, ignoring the two
   // interior end caps retained for the moving, removed garment.
   const na=top.geometry.attributes.normal,nb=cuff.geometry.attributes.normal
   normalA.getNormalMatrix(upperFrame);normalB.getNormalMatrix(forearm)
   invB.getNormalMatrix(toLower)
   for(let i=0;i<columns;i++){
     start.fromBufferAttribute(na,columns+i).applyNormalMatrix(normalA)
     finish.fromBufferAttribute(nb,end-columns+i).applyNormalMatrix(normalB)
     point.addVectors(start,finish).normalize()
     shift.copy(point).applyNormalMatrix(invA)
     na.setXYZ(i,shift.x,shift.y,shift.z)
     point.applyNormalMatrix(invB)
     nb.setXYZ(end+i,point.x,point.y,point.z)
   }
 }
 elbow.userData.fitSleeve=join
 return join
}
