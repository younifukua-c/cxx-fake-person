import * as T from '/three/three.module.js'

const {PI,sin,cos}=Math
const {clamp}=T.MathUtils
const vector=p=>new T.Vector3(...p)
const brass=0xe2ac53,rim=0xf7d38b,hide=0x62341f,edge=0xac6736

// A short repeat of the weave, with irregular bleached and abraded threads.
function twill(){
  const n=128,bytes=new Uint8Array(n*n*4)
  let seed=463
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0
    const k=(y*n+x)*4
    const thread=((x+y)%8<4?x:y)%4
    const value=clamp(173+thread*13+(seed>>>26),0,255)
    bytes.set([value,value,value,255],k)
  }
  const cloth=new T.DataTexture(bytes,n,n)
  cloth.wrapT=cloth.wrapS=T.RepeatWrapping
  cloth.generateMipmaps=true
  cloth.minFilter=T.LinearMipmapLinearFilter
  cloth.magFilter=T.LinearFilter
  cloth.needsUpdate=true
  return cloth
}

// Batch the rigid fittings separately from the little swinging flask.
function parts(){
  const positions=[],normals=[],tint=[],uv=[],indices=[]
  const col=new T.Color()
  function add(geometry,color,at,shade){
    const {position:p,normal:n}=geometry.attributes,base=positions.length/3
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
      positions.push(x+at[0],y+at[1],z+at[2])
      normals.push(n.getX(i),n.getY(i),n.getZ(i))
      uv.push((x+z*.64)/15,(y+z*.55)/15)
      col.setHex(color).multiplyScalar(shade?shade(x,y,z):1)
      tint.push(col.r,col.g,col.b)
    }
    for(const index of geometry.index.array)indices.push(base+index)
  }
  function cord(points,r,color){
    const path=new T.CatmullRomCurve3(points.map(vector))
    add(new T.TubeGeometry(path,points.length>40?points.length:points.length*2,r,6,false),color,[0,0,0])
  }
  function rod(a,b,r,color){
    const start=vector(a),end=vector(b)
    const g=new T.CylinderGeometry(r,r,start.distanceTo(end),12)
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),end.clone().sub(start).normalize()))
    add(g,color,start.lerp(end,.5).toArray())
  }
  function stud(x,y,z,r){
    const g=new T.SphereGeometry(r,14,8).scale(1,1,.54)
    add(g,brass,[x,y,z],(a,b)=>.98+.52*b/r)
  }
  function mount(root,options){
    const g=new T.BufferGeometry()
    for(const [name,array,count] of [['position',positions,3],['normal',normals,3],['color',tint,3],['uv',uv,2]])
      g.setAttribute(name,new T.Float32BufferAttribute(array,count))
    g.setIndex(indices)
    const mesh=new T.Mesh(g,new T.MeshStandardMaterial({vertexColors:true,...options}))
    root.add(mesh)
    return mesh
  }
  return {add,cord,rod,stud,mount}
}

// Rounded cloth parcels with compressed ends and shallow diagonal folds near their seams.
function pad(set,at,w,h,d,r,color,wrinkle=0){
  const sx=wrinkle?12:6,sy=wrinkle?12:6
  const g=new T.BoxGeometry(w,h,d,sx,sy,5),p=g.attributes.position
  const q=new T.Vector3(),a=new T.Vector3()
  for(let i=0;i<p.count;i++){
    q.fromBufferAttribute(p,i)
    const x=q.x*2/w,y=q.y*2/h
    a.set(clamp(q.x,r-w/2,w/2-r),clamp(q.y,r-h/2,h/2-r),clamp(q.z,r-d/2,d/2-r))
    const gather=.62*sin(y*15+x*4)+.38*sin(y*23-x*5)
    const puff=(1-x*x)*(1-y*y)+gather*(.12+.7*x*x)
    q.sub(a).setLength(r+wrinkle*puff).add(a)
    p.setXYZ(i,q.x,q.y,q.z)
  }
  g.computeVertexNormals()
  set.add(g,color,at,(x,y,z)=>.90+.23*y/h+.15*z/d+.058*sin(x*1.5+y*.53)+.04*cos(x*.4-y*3))
}

function blanket(cloth,leather,metal){
  const roll=new T.CylinderGeometry(9.25,9.25,66,28,24).rotateZ(-PI/2)
  const p=roll.attributes.position
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
    const band=Math.abs(Math.abs(x)-15)
    const turn=Math.atan2(y,z)
    const r=1+.021*sin(x*1.8+turn*3)+.027*cos(5*turn+x*.2)-.114*Math.exp(-band*band/10)
    p.setXYZ(i,x,y*r-.0013*x*x,z*r)
  }
  roll.computeVertexNormals()
  cloth.add(roll,0xbb6441,[0,27,.4],(x,y)=>.95+y*.03+.06*cos(x*1.7)-.3*Math.exp(-((Math.abs(x)-15)**2)/17))
  for(const side of [-1,1]){
    const spiral=[]
    for(let n=0;n<=54;n++){
      const a=n*.32,r=.38+n*.157
      spiral.push([33.14*side,25.6+r*sin(a),.4+r*cos(a)])
    }
    cloth.cord(spiral,.76,0x73331e)
    cloth.cord(spiral.map(([x,y,z])=>[x,y+.76,z]),.53,0xe29c65)
    const x=side*15
    leather.add(new T.CylinderGeometry(9.16,9.16,4.6,32,1,true).rotateZ(PI/2),hide,[x,26.7,.4])
    for(const dx of [-2.2,2.2]){
      leather.add(new T.TorusGeometry(9.16,.29,5,32).rotateY(PI/2),edge,[x+dx,26.7,.4])
    }
    metal.rod([x-2.7,30,9.3],[x+2.7,30,9.3],.69,brass)
    metal.rod([x-2.7,28,9.9],[x+2.7,28,9.9],.52,rim)
    for(const dx of [-2.7,2.7])metal.rod([x+dx,30,9.3],[x+dx,28,9.9],.46,brass)
  }
}

function shoulderStraps(leather,metal){
  for(const side of [-1,1]){
    const x=15*side
    leather.cord([[x,18,-8],[x*1.42,7,-16],[x*1.56,-13,-15],[x*1.24,-25,-9]],3.15,hide)
    // A flat strap follows the fold of the flap instead of floating over it.
    const path=[[26,9.5],[21.7,10.3],[21.45,13],[20,16.9],[17.5,19.4],[14,20.4],[8,20.95],[3,20.55],[-3,20],[-7,20.7]]
    for(let i=1;i<path.length;i++){
      const [y,z]=path[i-1],[b,c]=path[i]
      const g=new T.BoxGeometry(4.85,Math.hypot(b-y,c-z)+.35,1.04).rotateX(Math.atan2(z-c,y-b))
      leather.add(g,hide,[x,(y+b)/2,(z+c)/2])
    }
    for(const dx of [-2.1,2.1])leather.cord(path.map(([y,z])=>[x+dx,y,z+.52]),.31,edge)
    for(const dx of [-3.3,3.3])metal.rod([x+dx,1,21.5],[x+dx,8,21.5],.75,brass)
    for(const y of [1,8])metal.rod([x-3.7,y,21.5],[x+3.7,y,21.5],.8,rim)
    metal.rod([x,4,21.6],[x,8,22],.58,brass)
    metal.stud(x,-4,21,1.08)
  }
}

function fieldBag(cloth,leather,metal){
  pad(cloth,[0,-6,0],51,55,29,8,0x928649,1.44)
  pad(leather,[0,-30,0],51.4,9,29.5,4.45,hide)
  pad(cloth,[-25,-13,1.5],14,29,22,6,0x998346,.75)
  pad(cloth,[-25,0,1.6],15,8,23,3.8,0xc4a361,.45)
  leather.cord([[-32,2,8],[-29.5,-2,12.8],[-25,-3,13.5],[-21,-3,13]],.75,hide)
  metal.stud(-26,-5,13,1.5)
  pad(cloth,[0,-17,14.45],39,24,15,6,0xa48342,1.18)
  pad(cloth,[0,-11,20],40,9,7,3.4,0xc4a360,.64)
  leather.cord([[-19,-12,22],[-15,-14,23.3],[0,-15,23.4],[15,-14,23.3],[19,-12,22]],.85,hide)
  pad(leather,[0,-16,24],5.9,10,2,.95,hide)
  metal.stud(0,-18,25,1.75)
  pad(cloth,[0,9,12],51,24,15,7,0xb39b52,1.14)
  leather.cord([[-25,9,15],[-23,2,17],[-18,0,18],[0,-1.7,17.3],[18,0,18],[23,2,17],[25,9,15]],1.16,hide)
  cloth.cord([[-22,5,18],[-17,1.6,19],[0,.1,19.3],[17,1.6,19],[22,5,18]],.43,0xe2bd7e)
  const patch=new T.BoxGeometry(8.7,8.7,1.4).rotateZ(PI/4)
  leather.add(patch,0x743819,[0,10,20.95])
  metal.stud(0,10,21.6,1.82)
}

function flask(root){
  const bottle=parts()
  bottle.add(new T.TorusGeometry(3,.7,6,16),brass,[0,-2,0])
  bottle.rod([0,-8,0],[0,-4,0],3.28,0xa97841)
  bottle.rod([0,-5,0],[0,-3.4,0],3.68,0xe7b355)
  pad(bottle,[0,-16,0],15.5,21,12,5.9,0x658988)
  pad(bottle,[0,-17,0],16.6,4.5,13,2,hide)
  bottle.stud(0,-17,6.6,1.4)
  bottle.rod([-3.4,-26,0],[3.4,-26,0],1.1,0x9c784a)
  const swing=bottle.mount(root,{metalness:.22,roughness:.4})
  swing.position.set(29,5,5)
  swing.rotation.y=.57
  return swing
}

export function makePack(parent){
  const root=new T.Group()
  root.name='CanvasRucksack'
  parent.add(root)
  const cloth=parts(),leather=parts(),metal=parts()
  blanket(cloth,leather,metal)
  fieldBag(cloth,leather,metal)
  shoulderStraps(leather,metal)
  leather.cord([[21,11,4],[26,8,6],[29,5,5],[27,3,5],[24,4,5]],1.36,hide)
  const map=twill()
  cloth.mount(root,{map,bumpMap:map,bumpScale:.17,roughness:.91})
  leather.mount(root,{roughness:.58})
  metal.mount(root,{roughness:.34,metalness:.43})
  const canteen=flask(root)
  root.rotation.set(.26,-.40,.018,'YXZ')
  root.scale.setScalar(1.11)
  return (focus,time)=>{
    canteen.rotation.z=.20+focus*(.048*sin(time*3.9)+.10)+.24*focus*(1-focus)
    canteen.rotation.y=.57+focus*.09*cos(time*3.9)
  }
}
