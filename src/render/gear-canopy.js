import * as T from '/three/three.module.js'

const {cos,sin,PI}=Math

// Hold the crown fixed. Each rib pivots down its own radial plane. Compress
// the slack between ribs into alternating pleats as the runner comes down.
function hinge(group,strut){
  const parts=[]
  group.traverse(o=>{
    if(!o.isMesh)return
    const geo=o.geometry,position=geo.attributes.position
    const sample=position.array.slice()
    const polar=new Float32Array(sample.length)
    for(let i=0;i<sample.length;i+=3){
      const x=sample[i],z=sample[i+2],theta=Math.atan2(x,z)
      const r=Math.hypot(x,z),h=110-sample[i+1]
      polar[i]=r
      polar[i+1]=strut?22+r*1.04:110-Math.hypot(r,h)
      polar[i+2]=strut?.126*r:1+Math.min(r/15,1)*(3.7+.026*r+1.25*cos(8*theta))
    }
    position.setUsage(T.DynamicDrawUsage)
    geo.boundingSphere=new T.Sphere(new T.Vector3(0,70,0),104)
    parts.push({geo,position,sample,polar})
  })
  return u=>{
    const spread=sin(u*PI*.5),lift=1-cos(u*PI*.5)
    for(const {geo,position,sample,polar} of parts){
      const dst=position.array
      for(let i=0;i<dst.length;i+=3){
        const r=polar[i],fold=polar[i+2]
        const ratio=spread+(1-spread)*fold/Math.max(1,r)
        dst[i]=sample[i]*ratio
        dst[i+1]=polar[i+1]+(sample[i+1]-polar[i+1])*lift
        dst[i+2]=sample[i+2]*ratio
      }
      position.needsUpdate=true
      geo.computeVertexNormals()
    }
  }
}

export function foldingFrame(bell,braces,runner,strap,cloth){
  const fabric=hinge(bell,false),links=hinge(braces,true)
  let last=-1
  return (u,wet)=>{
    cloth.roughness=.62-.31*wet
    if(u===last)return
    last=u
    fabric(u)
    links(u)
    runner.position.y=-48*cos(u*PI*.5)
    strap.visible=u<.028
  }
}

// Water pins on the ferrules, stretches, then falls along world gravity.
// Instance transforms are local to a single moving canopy.
export function runoff(frame,point){
  const material=new T.MeshStandardMaterial({color:0x88949c,roughness:.09,metalness:.32})
  const beads=new T.InstancedMesh(new T.SphereGeometry(1,6,5),material,24)
  beads.name='edge runoff'
  frame.add(beads)
  beads.frustumCulled=false
  const seeds=Array.from({length:beads.count},(_,i)=>new T.Vector3(...point(i/beads.count,1)))
  const m=new T.Matrix4(),axis=new T.Vector3(),inverse=new T.Quaternion()
  return (t,wet,open)=>{
    beads.visible=open>.997&&wet>.02
    if(!beads.visible)return
    axis.set(0,-1,0).applyQuaternion(inverse.copy(frame.parent.quaternion).invert())
    for(let i=0;i<seeds.length;i++){
      const {x,y,z}=seeds[i]
      const cycle=(t*(.74+.072*(i%5))+i*.61)%1
      const drop=Math.max(0,(cycle-.78)/.22)
      const length=drop*drop*46
      const radius=(.25+.54*cycle)*Math.sqrt(wet)*(1-drop*drop)
      m.makeScale(radius,radius*(1+2*drop),radius)
      m.setPosition(x+axis.x*length,y+axis.y*length-.72,z+axis.z*length)
      beads.setMatrixAt(i,m)
    }
    beads.instanceMatrix.needsUpdate=true
  }
}
