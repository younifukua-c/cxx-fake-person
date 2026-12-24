import * as T from '/three/three.module.js'
import {closet,originals} from './clothes.js'
import {fabricShader} from './textiles.js'
import {shirtCollar} from './shirt-collar.js'
import {tailorShell} from './coat-cut.js'
import {form,joint,mesh,topology,seam} from '/src/render/sculpt.js'

// Raised folds and collar rolls share the jacket's transform so removing the
// garment cannot leave a floating lapel behind in the game preview.
function neckwear(outer){
 const fleece=outer.children.filter(o=>o.geometry?.attributes.color)
 const group=joint(outer)
 const base=new T.MeshStandardMaterial({roughness:.78,side:T.DoubleSide})
 const zip={value:0}
 base.onBeforeCompile=shader=>{
   shader.uniforms.raisedZip=zip
   shader.vertexShader='varying vec3 knit;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nknit=position;')
   shader.fragmentShader='uniform float raisedZip;varying vec3 knit;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
      float rib=atan(knit.x,knit.z)*99.;
      float detail=1.-smoothstep(.6,3.,fwidth(rib));
      diffuseColor.rgb*=.91+.12*detail*cos(rib)+.095*fract(sin(dot(floor(knit*2.),vec3(23.,11.,14.)))*7134.);
      float track=raisedZip*smoothstep(40.,70.,knit.z);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.015),track*(1.-smoothstep(5.,6.8,abs(knit.x))));
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.51,.53,.50)*(.87+.13*sin(knit.y*1.53)),track*(1.-smoothstep(1.2,2.4,abs(knit.x))));
      diffuseColor.rgb*=1.-.37*(1.-smoothstep(.45,1.7,abs(knit.y-367.)));
      #include <color_fragment>
   `)
 }
 // A ribbed collar settles lower over the breastbone and folds back into
 // the garment. Leave the back high enough to surround the nape.
 const roll=form(group,base,[[303,51,55,7,0,-14],[328,63,66,8,0,-11],
   [343,63,64,7,0,-10],[360,60,61,6,0,-11],[366,58,59,6,0,-12],
   [368,55,56,6,0,-12],[364,50,51,6,0,-13],[344,47,49,6,0,-13]],.012,96)
 const hood=form(group,base,[[279,62,82,4,0,4],[300,83,95,6,0,7],
   [321,94,93,2,0,6],[337,94,92,0,0,5],[350,96,92,-1,0,4],[366,87,88,-3,0,-3],
   [382,83,79,-1,0,-13],[388,72,69,0,0,-16],[373,56,49,7,0,-12]],.025,96)
 roll.userData.frontRings=hood.userData.frontRings=96
 const lapels=joint(group)
 for(const s of [-1,1]){
   const path=[[9,267,105],[91,323,86],[71,332,76],[95,335,72],[62,385,21],[31,359,71]]
   const points=path.flatMap(([x,y,z])=>[x*s,y,z])
   const geo=topology(points,[0,1,2,0,2,5,5,2,3,5,3,4])
   mesh(lapels,geo,base)
   seam(lapels,base,2.1,path.concat([path[0]]).map(([x,y,z])=>[x*s,y,z]))
 }
 return (id,dye)=>{
   const fur=['ranger','denim','timber','marsh'].includes(id)
   for(const o of fleece)o.visible=fur
   group.visible=!fur
   hood.visible=['rescue','alpine','storm','polar'].includes(id)
   zip.value=+(hood.visible||id==='forest'||id==='track')
   lapels.visible=id==='mariner'||id==='city'
   roll.visible=!hood.visible&&!['hearth','plum'].includes(id)
   roll.scale.y=['racer','forest','campus','track'].includes(id)?.976:1
   base.color.copy(dye).multiplyScalar(id==='nordic'?.91:.72)
   base.roughness=['racer','storm'].includes(id)?.48:.86
 }
}

function bindSlot(items,slot){
 const uniforms={dye:{value:new T.Color()},cut:{value:0}}
 const swaps=items.map(([o,zone,front])=>{
   const stock=o.material
   const mat=stock.clone()
   mat.onBeforeCompile=stock.onBeforeCompile
   const pattern=o.geometry.attributes.position.clone()
   if(zone===3&&!front){
     // The sleeves are turned about a sloping centreline. Recenter each
     // ring in material space before any resizing or elbow articulation.
     const around=o.userData.ringSize
     if(around)for(let base=0;base<pattern.count;base+=around){
       for(let i=0;i<around;i++){
         const a=i*2*Math.PI/around
         pattern.setX(base+i,39*Math.sin(a))
         pattern.setZ(base+i,39*Math.cos(a))
       }
     }
   }
   o.geometry.setAttribute('patternPoint',pattern)
   fabricShader(mat,zone,front,uniforms)
   return {o,stock,mat}
 })
 const ids=Object.keys(closet[slot])
 return id=>{
   const dye=uniforms.dye.value.set(closet[slot][id][2])
   uniforms.cut.value=ids.indexOf(id)
   for(const {o,stock,mat} of swaps){
     if(mat.isMeshPhongMaterial){
       const shiny=['racer','black','oxblood','alpine','storm','sienna','polar'].includes(id)
       mat.shininess=shiny?slot==='jacket'?24:36:12
       mat.specular.setHex(shiny?slot==='jacket'?0x302927:0x484141:0x141414)
     }
     o.material=id===originals[slot]?stock:mat
   }
   return dye
 }
}

export function dressPreview(spine,pelvis,neck){
 const outer=spine.children.find(o=>o.userData.part==='coat')
 const jacket=[],lining=[],trousers=[],boots=[]
 const shirt=spine.children.find(o=>o.userData.part==='shirt')
 const tunic=outer.children[0].children[0]
 const role=o=>o.userData.part
 const ancestors=o=>{
   const path=[]
   for(let p=o;p&&p!==pelvis;p=p.parent)path.push(p)
   return path
 }
 pelvis.traverse(o=>{
   if(o.userData.styleBoot)boots.push(o.userData.styleBoot)
   if(!o.isMesh||!o.material.map)return
   const path=ancestors(o)
   if(path.includes(neck)||path.some(p=>['hand','pack'].includes(role(p))))return
   if(o.geometry.attributes.tailoring){
     if(path.some(p=>role(p)==='leg'))trousers.push([o,4,false])
     else if(path.some(p=>role(p)==='coat'))jacket.push([o,o===tunic?1:2,o===tunic])
   }else if(o.material===shirt.material)lining.push([o,3,o===shirt])
 })
 const cut=neckwear(outer)
 const collar=shirtCollar(outer)
 const options={jacket,lining,trousers}
 if(boots.length!==2)throw Error('缺少左右靴绑定')
 const set={boots:id=>boots.forEach(apply=>apply(id,closet.boots[id][2]))}
 for(const [id,items] of Object.entries(options)){
   if(!items.length)throw Error('缺少服装绑定 · '+id)
   set[id]=bindSlot(items,id)
 }
 tailorShell(tunic.geometry)
 let previous={}
 return parts=>{
   for(const [slot,apply] of Object.entries(set)){
     if(previous[slot]===parts[slot])continue
     const dye=apply(parts[slot])
     if(slot==='jacket'){cut(parts.jacket,dye);collar(parts.jacket)}
   }
   previous=parts
 }
}
