import * as T from '/three/three.module.js'
import {joint,mesh,oval,batchParts} from './sculpt.js'

// Kettle space. The inner wall is at 16, and the lip starts at height 21.
function stockSurface(pot){
  const surface=new T.RingGeometry(.001,16.04,96,30).rotateX(-Math.PI/2)
  const points=surface.getAttribute('position'),colors=[]
  const brown=new T.Color(0x492006),gold=new T.Color(0x94421a),color=new T.Color()
  for(let i=0;i<points.count;i++){
    const x=points.getX(i),z=points.getZ(i),r=Math.hypot(x,z)/16
    const swell=Math.sin(1.1*x+Math.cos(z*.8))+Math.cos(z*1.7-x*.4)
    const oil=Math.sin(x*.7+z*.5+swell)*.5+.5
    points.setY(i,.066*swell+.16*r**14)
    color.copy(brown).lerp(gold,.22+.78*oil**4).multiplyScalar(1-.67*r**6)
    colors.push(color.r,color.g,color.b)
  }
  surface.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  surface.computeVertexNormals()
  return mesh(pot,surface,new T.MeshStandardMaterial({vertexColors:true,roughness:.32}))
}

function vegetables(root){
  const carrot=0xa5370b,turnip=0xbb8b4e,herb=0x394c16
  // Uneven cuts sit partly below the broth. Each patch floats as a group.
  for(const [x,z,c,angle,size] of [
    [-8,-6,turnip,.4,1.6],[-5,-8,carrot,-.5,2.1],[3,1,turnip,1.3,1.7],
    [9,-4,carrot,.2,1.5],[7,7,turnip,-.8,1.3],[-2,9,carrot,.9,1.9],
    [-11,3,carrot,1.2,1.3],[0,6,turnip,.1,1.2],[3,-11,turnip,-1,1.5]
  ]){
    const slice=oval(root,c,x,-.22,z,size,.68,size*.63)
    slice.rotation.set(.32,angle,.21)
  }
  for(const [x,z,angle] of [[-6,1,.6],[10,1,3],[4,-6,-1.4],[-4,10,2.5],[-9,-9,1]]){
    for(let j=-1;j<=1;j++){
      const a=angle+j*1.08
      const leaf=oval(root,herb,x+Math.cos(a),.09,z+Math.sin(a),1.28,.18,.46)
      leaf.rotation.set(.15,-a,.14)
    }
  }
  batchParts(root)
}

export function simmeringStock(root){
  const pot=joint(root,0,19.4,0)
  const liquid=stockSurface(pot),pieces=joint(pot)
  vegetables(pieces)
  const foam=new T.InstancedMesh(new T.SphereGeometry(1,8,6),
    new T.MeshStandardMaterial({color:0x9f5d28,roughness:.22}),32)
  const m=new T.Matrix4()
  pot.add(foam)
  return (cooking,t=0)=>{
    pot.visible=!!cooking
    if(!cooking)return
    liquid.rotation.y=.12*Math.sin(.88*t)
    pieces.rotation.y=.08*Math.cos(1.15*t)
    pieces.position.y=.11*Math.sin(3*t)
    for(let i=0;i<foam.count;i++){
      const angle=i*2.39,rad=14.6-4*Math.sin(i*7)**2
      const phase=(t*(.97+i%6*.13)+i*.61)%1
      const r=(.22+i%5*.078)*Math.sin(Math.PI*phase)
      m.makeScale(r,r*.72,r).setPosition(rad*Math.cos(angle),.08,rad*Math.sin(angle))
      foam.setMatrixAt(i,m)
    }
    foam.instanceMatrix.needsUpdate=true
  }
}
