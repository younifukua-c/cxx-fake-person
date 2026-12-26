import * as T from '/three/three.module.js'
import {group} from './estate-craft.js'

const sides=[-1,1]
const silver=0xd7e2e7,bright=0xebece5

// Sweep rounded rectangles over a real cavity. Start on the outside and
// turn inwards over the lip so the floor and internal walls face the user.
export function vessel(a,parent,finish,tint,rows){
  const points=[],uv=[],indices=[],steps=10,count=4*(steps+1)
  for(const [row,[width,length,radius,y]] of rows.entries()){
    const r=Math.min(width/2-.001,length/2-.001,radius)
    for(let corner=0;corner<4;corner++){
      const dx=(corner===0||corner===3?1:-1)*(width/2-r)
      const dz=(corner<2?1:-1)*(length/2-r)
      for(let j=0;j<=steps;j++){
        const turn=(corner+j/steps)*Math.PI/2
        const x=dx+Math.cos(turn)*r,z=dz+Math.sin(turn)*r
        const i=points.length/3,next=row*count+(i+1)%count
        points.push(x,y,z)
        uv.push((x+y*.46)/82,(z+y*.71)/82)
        if(row)indices.push(i-count,i,next-count,next-count,i,next)
      }
    }
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(points,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  g.setIndex(indices)
  g.computeVertexNormals()
  a.piece(parent,g,finish,tint,0,0,0,1,1,1)
}

function contour(width,length,r,x=0,z=0){
  const shape=new T.Shape()
  for(let i=0;i<4;i++){
    const dx=(i===0||i===3?1:-1)*(width/2-r),dy=(i<2?1:-1)*(length/2-r)
    shape.absarc(x+dx,-z+dy,r,i*Math.PI/2,(i+1)*Math.PI/2,false)
  }
  shape.closePath()
  return shape
}

export function waterSurface(parent,width,length,radius){
  const surface=new T.Mesh(new T.ShapeGeometry(contour(width,length,radius),8),
    new T.MeshPhongMaterial({color:0x85b9c3,specular:0xe8f9ff,transparent:true,opacity:.61,depthWrite:false}))
  surface.rotation.x=-Math.PI/2
  parent.add(surface)
  return surface
}

// Cut the apertures before extruding. A thin rolled bevel catches the
// window light without putting a solid worktop through the bowls.
export function cutSlab(a,p,finish,tint,w,d,h,openings,bevel){
  const outline=contour(w,d,2.1)
  for(const opening of openings)outline.holes.push(contour(...opening))
  const slab=new T.ExtrudeGeometry(outline,{depth:h-2*bevel,bevelSegments:3,
    curveSegments:6,bevelSize:bevel,bevelThickness:bevel})
  const {uv}=slab.attributes
  for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)/90,uv.getY(i)/90)
  a.piece(p,slab,finish,tint,0,-h+bevel,0,1,1,1,-Math.PI/2)
}

export function drain(a,p,x,y,z,strainer=false){
  const {turn,oval}=a
  turn(p,'nickel',silver,x,y,z,[[0,-1],[5,-1],[5,.1],[4.8,.3],[3.9,.26],[3.5,-.6],[0,-.6]])
  if(!strainer){
    turn(p,'nickel',bright,x,y,z,[[0,-.6],[3.2,-.6],[3.3,.26],[3,.6],[0,.85]])
    return
  }
  for(let i=0;i<12;i++){
    const angle=i*Math.PI/6
    oval(p,'blackiron',0x332f26,x+2.65*Math.sin(angle),y-.58,z+2.65*Math.cos(angle),.35,.05,.72,0,angle)
  }
  turn(p,'nickel',0xb4a390,x,y,z,[[0,-.6],[1,-.6],[1,.45],[0,.6]])
}

export function mixer(a,p,x,z,kitchen=false){
  const {pipe,turn,rod,oval}=a
  const tap=group(p,x,0,z)
  tap.name=kitchen?'Pull-out faucet':'Basin faucet'
  const h=kitchen?41:22,reach=kitchen?27:18,metal=kitchen?'nickel':'brushed'
  const tint=kitchen?silver:0xce995a
  turn(tap,metal,tint,0,0,0,[[0,0],[4,0],[4,.65],[3.7,1],[2.8,1.2],[2.8,7],[2.1,8],[0,8]])
  pipe(tap,metal,tint,0,0,0,1.53,[[0,6,0],[0,h*.61,0],[0,h-4,2],[0,h-1,5],
    [0,h,reach*.6],[0,h-1,reach-3],[0,h-4,reach],[0,h-7,reach]])
  turn(tap,metal,tint,0,h-11,reach,[[0,0],[2.3,0],[2.4,.5],[2.1,4],[1.5,5],[0,5]])
  turn(tap,'blackiron',0x3a3024,0,h-11.1,reach,[[0,0],[1.74,0],[1.74,.25],[0,.25]])
  for(const side of sides){
    const u=side*(kitchen?10:13)
    turn(tap,metal,tint,u,0,0,[[0,0],[3,0],[3,.6],[2,1],[1.4,2],[1.4,5],[2,6],[2,7],[0,7]])
    rod(tap,metal,tint,[u,6,0],[u+side*6,6,1],1.5)
    oval(tap,'enamel',side<0?0x88331f:0x203f67,u,7,0,1.04,.45,1.04)
  }
  return {tap,reach,spout:h-11}
}

export function doubleSink(a,run){
  const sink=group(run,171,91,0)
  sink.name='Kitchen double sink'
  const wells=[[-20,48,22],[26,36,19]]
  cutSlab(a,sink,'nickel',0xa6b0b2,95.4,59.3,2.3,wells.map(([x,w])=>[w,44,6,x,4]),.25)
  for(const [x,w,h] of wells){
    const well=group(sink,x,0,4)
    well.name=x<0?'Washing bowl':'Rinsing bowl'
    vessel(a,well,'nickel',0xb6c0c0,[
      [w+.8,44.8,6,-1],[w,44,6,-.65],[w-.75,43.25,6,-1.4],[w-1.1,42.9,6,-3],
      [w-2,42,7,-h+5],[w-2.6,41.4,7,-h+3],[w-4,40,7,-h+1.8],
      [w-8,36,7,-h+1],[w-13,31,6,-h+.7],[13,13,6.5,-h+.1],[9,9,4.5,-h]])
    drain(a,well,0,-h,0,true)
  }
  const {tap,spout,reach}=mixer(a,sink,1,-24,true)
  tap.rotation.y=-.61
  // A real false drawer covers the space the bowls occupy.
  a.rounded(sink,'wood',0x965230,0,-14,28,95,23,3,1.25)
  a.rounded(sink,'wood',0x733f26,0,-14,29.8,86,15,1.8,.7)
  for(const x of [-46,46])a.beam(sink,'wood',0x784121,x,-14,0,3,24,51)
  return runningWater(tap,spout,reach,21)
}

export function runningWater(tap,spout,reach,bottom){
  const column=new T.Mesh(new T.CylinderGeometry(.84,.68,spout+bottom,12),
    new T.MeshPhongMaterial({color:0xb3dae4,transparent:true,opacity:.62,specular:0xffffff,depthWrite:false}))
  column.position.set(0,(spout-bottom)/2,reach)
  column.visible=false
  column.name='Water stream'
  tap.add(column)
  return column
}
