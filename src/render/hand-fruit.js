import * as T from '/three/three.module.js'
import {orchardFruit,fruitTrees,fruitRadius} from '../core/orchard.js'
import {fruitInHand} from './orchard-fruit.js'

const flesh={apple:0xffedbf,pear:0xfff1cc,peach:0xffba59,plum:0xef9b59,cherry:0xa81c30}
export const fruitPad=(radius,scale)=>new T.Vector3(13+radius/scale*.86,-51,2)
export const fruitEdge=portion=>portion===1?1:.92-1.32*(1-portion)

// Scoop into one side, keeping the original UVs, stalk and unbitten half.
// Only the bitten fruit owns this geometry. Other spurs share the source.
function biteShape(source,portion){
  const cut=source.clone(),p=cut.attributes.position
  const inside=new Uint8Array(p.count),depth=fruitEdge(portion)
  for(let i=0;i<p.count;i++){
    const y=p.getY(i),z=p.getZ(i)
    const edge=depth+.7*((y-.1)**2+z*z)+.026*Math.cos(25*z)
    if(p.getX(i)<=edge)continue
    p.setX(i,edge)
    inside[i]=1
  }
  const peel=[],pulp=[],index=source.index.array
  for(let i=0;i<index.length;i+=3){
    const a=index[i],b=index[i+1],c=index[i+2]
    const face=inside[a]+inside[b]+inside[c]>=2?pulp:peel
    face.push(a,b,c)
  }
  cut.setIndex(peel.concat(pulp))
  cut.clearGroups()
  cut.addGroup(0,peel.length,0)
  cut.addGroup(peel.length,pulp.length,1)
  cut.computeVertexNormals()
  return cut
}

export function handFruit(parent,item){
  const spur=orchardFruit(item.sourceId)??fruitTrees.find(t=>t.species===item.species)?.fruit[0]??fruitTrees[0].fruit[0]
  const size=item.size??(item.radius?item.radius/fruitRadius(1,item.stage):spur.size)
  const mesh=fruitInHand({...spur,size},item.stage)
  const source=mesh.geometry,peel=mesh.material
  let previous=1,pulp
  function update({portion=1}){
    if(portion===previous)return
    previous=portion
    if(mesh.geometry!==source)mesh.geometry.dispose()
    if(portion<1){
      pulp??=new T.MeshStandardMaterial({color:flesh[spur.species],roughness:.42})
      mesh.geometry=biteShape(source,portion)
      mesh.material=[peel,pulp]
    }else{
      mesh.geometry=source
      mesh.material=peel
    }
  }
  function dispose(){
    mesh.removeFromParent()
    if(mesh.geometry!==source)mesh.geometry.dispose()
    peel.dispose()
    pulp?.dispose()
  }
  parent.add(mesh)
  update(item)
  return {radius:mesh.scale.x,update,dispose}
}
