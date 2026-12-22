import * as T from '/three/three.module.js'
import {groups,slots,noAccessories} from './ornaments.js'
import {group,palette,piercing} from './jewelry.js'
import {eyewear} from './eyewear.js'
import {tailor} from './jewel-fit.js'

// Pick a vertex on the neutral skin once. Use that same vertex after each
// facial edit, never a nearest-neighbour search on the new pose.
const anchors={
 ear:[86,31,-22,.94],cuff:[96,65,-44,1.86],nose:[17,38,96,.6],brow:[48,99,78,.34],
 bridge:[0,81,91],temple:[76,80,12]
}
function landmark(pos,[x,y,z],s){
 let best=Infinity,index=0
 for(let i=0;i<pos.count;i++){
   const d=(pos.getX(i)-s*x)**2+(pos.getY(i)-y)**2+(pos.getZ(i)-z)**2
   if(d<best){best=d;index=i}
 }
 return ()=>new T.Vector3().fromBufferAttribute(pos,index)
}
export function buildPiece(node,kind,id,materials,edits){
 if(kind==='specs')eyewear(node,id,materials,edits)
 else piercing(node,kind,id,materials)
}

export function attachAccessories(face){
 const pos=face.geometry.attributes.position
 const carrier=group(face)
 carrier.name='studio-accessories'
 const nodes={}
 for(const k of Object.keys(groups))for(const slot of slots(k,'both')){
   const s=slot.endsWith('_right')?-1:1
   const node=group(carrier)
   node.name=slot
   if(k==='specs'){
     const bridge=landmark(pos,anchors.bridge,1),temple=landmark(pos,anchors.temple,1)
     const rest=temple()
     nodes[slot]={node,k,place:edits=>{
       node.position.copy(bridge());node.position.z+=10
       node.position.y+=edits.level*.066
       node.position.x=0
       node.scale.x=1+(temple().x-rest.x)/83
     }}
   }else{
     const attach=landmark(pos,anchors[k],s)
     nodes[slot]={node,k,place:(edits,id)=>{
       node.position.copy(attach())
       tailor(node,k,id,s,edits,anchors[k][3])
     }}
   }
 }
 let last=noAccessories,materials,drops=[]
 let lastFrame='',stockFrame
 function dispose(node){
   node.traverse(o=>o.geometry?.dispose())
   node.clear()
 }
 function apply(parts,fitting){
   const changeColor=['metal','stone','lens'].some(k=>last[k]!==parts[k])
   if(changeColor&&materials){Object.values(materials).forEach(m=>m.dispose());materials=null}
   drops=[]
   for(const [slot,{node,k,place}] of Object.entries(nodes)){
     const id=parts[slot]
     const edits=fitting[slot],frame=k==='specs'?JSON.stringify(edits):''
     const replaced=id!==last[slot]||changeColor
     if(replaced||frame&&frame!==lastFrame){
       // Reuse the unedited frame (including the original transparent lens
       // buffers) on reset. Only the current design stays in memory.
       if(frame&&stockFrame){
         node.remove(stockFrame)
         if(replaced){dispose(stockFrame);stockFrame=null}
       }
       dispose(node)
       if(id!=='none'){
         if(frame&&!Object.values(edits).some(Boolean)){
           if(stockFrame)node.add(stockFrame)
           else{
             stockFrame=group(node)
             buildPiece(stockFrame,k,id,materials??=palette(parts),edits)
           }
         }else buildPiece(node,k,id,materials??=palette(parts),edits)
       }
       if(frame)lastFrame=frame
     }
     node.visible=id!=='none'
     if(!node.visible)continue
     place(edits,id)
     node.traverse(o=>{
       if(o.userData.drop){o.scale.y=1+edits.drop*.0048;drops.push(o)}
     })
   }
   last=parts
 }
 function pose(t){
   for(const d of drops)d.rotation.z=.046*Math.sin(2.16*t+(d.parent.scale.x>0?0:1))
 }
 return {apply,pose}
}
