import * as T from '/three/three.module.js'

// Height, half-width, projection towards the cook, radius of the return.
// The flue stays against the tile. The skirt reaches over both front jets.
const profile=[
  [169,50,27,5],[172,49.5,27,5],[176,49,26,5],[183,48,25,5],[187,47,24,5],
  [192,45,20,5],[198,41,9,5],[205,35.5,-7,4.8],[212,31,-24,4.5],
  [220,27.4,-42,4],[226,26.1,-51,3.8],[233,26,-52,3.8],[257,26,-52,3.8],[259,25.6,-52.5,4]
]
const straps=[-.842,-.376,.376,.842]
const back=-116

function skin(){
  const positions=[],uv=[],faces=[],colours=[]
  // Each quarter round is followed by one straight run. Sample across the
  // face so a seam can shade the sheet locally without a separate decal.
  const sections=profile.map(([y,x,z,r])=>new T.Vector4(x,y,z,r))
  const rows=[]
  for(let i=0;i<sections.length-1;i++){
    const a=sections[i],b=sections[i+1]
    // A straight flue finishes in a short taper. Sampling that taper with
    // the tall flue's tangent folds the very top of the sheet back on itself.
    if(a.y>=233){rows.push(a);continue}
    const entry=sections[Math.max(0,i-1)],exit=sections[Math.min(i+2,sections.length-1)]
    for(let k=0;k<3;k++){
      const t=k/3
      const h=t*t*(3-2*t)
      const point=a.clone().lerp(b,h)
      point.addScaledVector(b.clone().sub(entry),.5*t*(1-t)*(1-t))
      point.addScaledVector(exit.clone().sub(a),-.5*t*t*(1-t))
      rows.push(point)
    }
  }
  rows.push(sections.at(-1))
  let run=0,cols
  for(const [i,{x:w,y,z:front,w:r}] of rows.entries()){
    const width=w-r,depth=front-back-2*r
    if(i)run+=Math.hypot(y-rows[i-1].y,front-rows[i-1].z)
    const start=positions.length/3
    function vertex(x,z){
      positions.push(x,y,z)
      // One milled plate within the scan, excluding welded joins.
      uv.push(.51+(x+.42*z)/690,.58+run/1300)
      const groove=Math.min(...straps.map(s=>Math.abs(s*w-x)))
      const seam=z>front-2&&y>=187&&y<231?Math.exp(-groove*.55):0
      const trim=Math.min(Math.abs(y-187),Math.abs(y-232),Math.abs(y-257))
      const contact=1-.54*seam-.47*Math.exp(-trim*.47)
      colours.push(contact,contact*(1-.18*seam),contact*(1-.25*seam))
    }
    for(let side=0;side<4;side++){
      const cx=side===0||side===3?width:-width,cz=side<2?front-r:back+r
      for(let j=0;j<=8;j++){
        const t=(side+j/8)*Math.PI/2
        vertex(cx+r*Math.cos(t),cz+r*Math.sin(t))
      }
      if(!side)for(let j=1;j<48;j++)vertex(width*(1-j/24),front)
      if(side===1||side===3)for(let j=1;j<8;j++)vertex(side===1?-w:w,cz+depth*j/8*(side===1?-1:1))
    }
    cols=positions.length/3-start
    if(i)for(let j=0;j<cols;j++){
      const a=start+j,b=start+(j+1)%cols
      faces.push(a-cols,a,b,b,b-cols,a-cols)
    }
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geometry.setAttribute('color',new T.Float32BufferAttribute(colours,3))
  geometry.setIndex(faces)
  geometry.computeVertexNormals()
  return geometry
}

// Fold the four stiffening straps and their rounded edges into one draw.
function bindings(a,p){
  const points=[],uv=[],faces=[]
  const fold=[[-1.56,-.32],[-1.49,.42],[-1.24,.78],[-.96,.88],[-.78,.6],[0,.72],[.78,.6],[.96,.88],[1.24,.78],[1.49,.42],[1.56,-.32]]
  for(const side of straps){
    const knots=profile.slice(3,12).map(([y,w,z])=>new T.Vector3(w*side,y,z))
    const curve=new T.CatmullRomCurve3(knots)
    const samples=curve.getSpacedPoints(48)
    for(const [i,point] of samples.entries()){
      const tangent=curve.getTangentAt(i/48)
      const normal=new T.Vector3(0,-tangent.z,tangent.y).normalize()
      for(const [j,[u,d]] of fold.entries()){
        const v=point.clone().addScaledVector(normal,d)
        const n=points.length/3,b=n-fold.length
        points.push(v.x+u,v.y,v.z)
        uv.push(u/15+.5,i/48)
        if(i&&j)faces.push(b-1,b,n,n,n-1,b-1)
      }
      if(i%12===6){
        const v=point.clone().addScaledVector(normal,.62)
        a.oval(p,'nickel',0xffcf8d,v.x,v.y,v.z,.72,.72,.72)
      }
    }
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(points,3))
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geometry.setIndex(faces)
  geometry.computeVertexNormals()
  return geometry
}

export function sheetMetal(a,p){
  a.piece(p,skin(),'satin',0x9d5733,0,0,0,1,1,1)
  a.piece(p,bindings(a,p),'nickel',0xa27649,0,0,0,1,1,1)
}
