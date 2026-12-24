import * as T from '/three/three.module.js'
import {stockTop} from './long-prop.js'
import {mesh} from './sculpt.js'

// Worn cotton folded over the wood. Only the loose edges lag behind the palm.
const rows=[[-24,-25],[-22,-12],[-21,-1],[-17,3],[-12,5],[0,6],[12,5],
 [18,4],[21,0],[22,-8],[23,-18],[23,-26],[24,-34],[25,-40],[26,-43],[26,-45],[27,-48],[27,-50],[28,-54]]
export function stockCloth(parent){
 const nx=36,points=rows.length*(nx+1),geo=new T.BufferGeometry()
 const pos=new T.BufferAttribute(new Float32Array(points*3),3)
 const dye=new T.BufferAttribute(new Float32Array(points*3),3)
 const color=new T.Color(),idx=[]
 for(let r=0;r<rows.length;r++)for(let j=0;j<=nx;j++){
   const i=r*(nx+1)+j
   const border=r===14||r===16||j===2||j===34
   color.setHex(border?0x436261:0xe9d9ae).multiplyScalar(.88+.06*Math.cos(j*4.3+r*.8)+.05*Math.sin(r*2.6))
   dye.setXYZ(i,color.r,color.g,color.b)
   if(r&&j)idx.push(i-nx-2,i-1,i,i-nx-2,i,i-nx-1)
 }
 geo.setAttribute('position',pos);geo.setAttribute('color',dye);geo.setIndex(idx)
 const cloth=mesh(parent,geo,new T.MeshStandardMaterial({vertexColors:true,roughness:1,side:T.DoubleSide}))
 cloth.name='wiping-cloth'
 cloth.visible=false
 return motion=>{
   cloth.visible=!!motion
   if(!motion)return
   const {x,pressure,drag}=motion
   for(let r=0;r<rows.length;r++)for(let j=0;j<=nx;j++){
     const [z,h]=rows[r],s=j*2/nx-1
     const loose=Math.max(0,(-h-9)/45),edge=Math.abs(s)**4
     const fold=Math.sin(11*s+z*.05+.4*drag)+.44*Math.sin(17*s-.8)
     const u=x+s*(46+loose*4)*pressure-drag*(9*loose+2*edge)
     const drop=loose*(8*s+4*fold-7)-edge*3
     const y=stockTop(u)+6+(h-6+drop)*pressure+edge*(4.4+2.4*fold)
     const depth=z*pressure+Math.sign(z)*(loose*(6+4*fold)+edge*(4+2*fold))
     pos.setXYZ(r*(nx+1)+j,u,y,depth)
   }
   pos.needsUpdate=true
   geo.computeVertexNormals()
   geo.computeBoundingSphere()
 }
}
