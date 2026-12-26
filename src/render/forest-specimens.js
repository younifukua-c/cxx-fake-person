import * as T from '/three/three.module.js'
import {forestGirth} from '../core/country-space.js'
import {noise,v} from './garden-craft.js'
import {surface} from './estate-surfaces.js'
import {woodlandLeaf,woodlandU} from './leaf-surface.js'
import {bladeContacts} from './leaf-contact.js'

// Each specimen is two indexed meshes. The wood follows the branch axes.
// A deciduous blade folds around its own midrib and pivots at the petiole.
const cache=new WeakMap()
const height=600
const {sin,cos,PI}=Math
const radial=(p,a,r,h)=>v(p.x+r*sin(a),p.y+h,p.z+r*cos(a))

function part(){
  const positions=[],uv=[],colors=[],faces=[],seams=[]
  function add(p,u,t,c){
    positions.push(...p)
    uv.push(u,t)
    colors.push(c.r,c.g,c.b)
    return positions.length/3-1
  }
  function join(k,n){
    faces.push(k-n-1,k-n,k-1,k-1,k-n,k)
  }
  function finish(mat){
    const geo=new T.BufferGeometry()
    geo.setAttribute('position',new T.Float32BufferAttribute(positions,3))
    geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
    geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
    geo.setIndex(faces)
    geo.computeVertexNormals()
    // Duplicate the UV boundary, but keep the same surface normal on
    // either side of the bark. Do this once per shared tree mesh.
    const normal=geo.attributes.normal,a=v(),b=v()
    for(const [start,end] of seams){
      a.fromBufferAttribute(normal,start).add(b.fromBufferAttribute(normal,end)).normalize()
      normal.setXYZ(start,a.x,a.y,a.z)
      normal.setXYZ(end,a.x,a.y,a.z)
    }
    return [geo,mat]
  }
  return {add,join,faces,seams,finish}
}

// Continue the grain through each elbow. Irregular roots flare below the
// contact point, so the same mesh seats into the moving hillside grid.
function limb(wood,path,radii,color,n=5){
  let u=v(1,0,0),length=0
  for(const [i,p] of path.entries()){
    const prev=path[i-1]??p,next=path[i+1]??p
    const tangent=next.clone().sub(prev).normalize()
    if(Math.abs(tangent.dot(u))>.98)u=v(0,0,1)
    const w=u.clone().cross(tangent).normalize()
    u=tangent.cross(w)
    length+=p.distanceTo(prev)
    for(let j=0;j<=n;j++){
      const a=2*PI*j/n,r=radii[i]*(1+.05*sin(a*3+i*.36)+.03*cos(a*5))
      const q=p.clone().addScaledVector(u,r*sin(a)).addScaledVector(w,r*cos(a))
      const k=wood.add(q,j/n*Math.min(1,radii[0]/21),length/176,color)
      if(i&&j)wood.join(k,n+1)
      if(j===n)wood.seams.push([k-n,k])
    }
  }
}

const umber=new T.Color(1.02,.87,.74)
function roots(wood,r,rand){
  for(let i=0;i<7;i++){
    // Reuse the original single sample so changing the root shape
    // never changes the branch positions or the seed of a single leaf.
    const spread=rand(),a=i*2.4+.29*(spread-.5),bend=.17*sin(i*3.8+spread)
    const point=(angle,d,y)=>radial(v(),angle,r*d,r*y)
    const reach=1.8+spread*1.62,girth=r*(.72+.32*spread)
    const shoulder=point(a,1.22,.23)
    const toe=point(a+bend,1.43+.51*spread,.062)
    limb(wood,[point(a-bend,.64,1.77),point(a,.93,.73),shoulder,toe,
      point(a+bend*1.36,reach*.89,-.045),point(a+bend*.75,reach,-.52)],
      [.31,.39,.34,.205,.104,.032].map(f=>f*girth),umber,8)
    if(spread>.53){
      const side=a+(i%2?1:-1)*.31
      limb(wood,[shoulder,point(side,1.78,.035),point(side+.1,2.49,-.33)],
        [girth*.18,girth*.114,girth*.035],umber,5)
    }
  }
}

const stride=9

// Half-width against distance from the stalk. The scan still defines the
// veins, fine edges and petiole. These outlines only remove tissue in the
// sinuses between the oak lobes and around the five points of a maple.
const margins={
  oak:[[0,.09],[.11,.1],[.22,.29],[.27,.26],[.29,.18],[.315,.175],[.39,.39],
    [.45,.36],[.48,.405],[.495,.28],[.52,.225],[.54,.23],[.625,.46],[.655,.405],
    [.68,.42],[.71,.255],[.74,.205],[.76,.22],[.8,.31],[.85,.175],[.865,.205],[1,.065]],
  maple:[[0,.08],[.1,.085],[.19,.29],[.218,.255],[.27,.365],[.32,.224],[.35,.217],
    [.402,.33],[.44,.314],[.522,.45],[.528,.36],[.6,.35],[.614,.208],
    [.64,.162],[.66,.158],[.732,.236],[.75,.151],[.81,.159],[.975,.051],[1,.06]],
  birch:[[0,.08],[.1,.176],[.2,.286],[.35,.39],[.52,.444],[.65,.4],[.78,.29],[.94,.058],[1,.055]],
  elm:[[0,.064],[.135,.18],[.22,.315],[.34,.401],[.56,.439],[.69,.386],[.8,.302],[.955,.06],[1,.06]]
}

function margin(kind,t,slot,side){
  const knots=margins[kind]
  const phase=(slot-1)*.013+side*.014
  const h=t+phase*sin(PI*t)
  const i=knots.findIndex(([y])=>y>=h)
  const [a,left]=knots[i-1],[b,right]=knots[i]
  let width=left+(right-left)*(h-a)/(b-a)
  if(kind==='elm'||kind==='birch'){
    // Each primary tooth carries a smaller forward-pointing one.
    const tooth=(h*(kind==='elm'?18:13)+2*phase+1)%1
    width-=sin(h*PI)*(.032*(1-tooth)+.019*(1-(2*tooth)%1))
  }
  return width
}

// A compact, mipmapped alpha stencil avoids creating extra geometry,
// separate lobe draws or duplicate diffuse/normal maps. Three reads green
// for alpha in both the beauty and shadow passes. Keep the atlas UVs.
export function woodlandCrown(a,kind){
  const mat=woodlandLeaf(a)
  const size=128,height=384,pixels=new Uint8Array(size*3*height*2)
  for(let y=0;y<height;y++){
    const t=T.MathUtils.clamp(((y+.5)/height-.042)/.94,.0001,.9999)
    for(let slot=0;slot<3;slot++){
      const center=woodlandU(slot,t,0)*3
      const begin=Math.round((center-margin(kind,t,slot,-1))*size)
      const end=Math.round((center+margin(kind,t,slot,1))*size)
      pixels.fill(255,2*(y*size*3+begin),2*(y*size*3+end))
    }
  }
  const edge=new T.DataTexture(pixels,size*3,height,T.RGFormat)
  edge.generateMipmaps=true
  edge.minFilter=T.LinearMipmapLinearFilter
  edge.magFilter=T.LinearFilter
  edge.needsUpdate=true
  mat.alphaMap=edge
  mat.vertexColors=true
  mat.userData.windKind=kind==='elm'?'pipLeaf':'outerFir'
  mat.userData.deciduous=kind==='elm'?'elm':'crown'
  return mat
}

const outline={
  oak:{aspect:.383,base:.65,shoulder:.56,tip:.86,fold:.25},
  maple:{aspect:.585,base:1.03,shoulder:.44,tip:.77,fold:.18},
  birch:{aspect:.352,base:1.14,shoulder:.415,tip:.59,fold:.285}
}

// Nine vertices retain both a curved centre line and a crease across it.
// Keep the original draws per leaf so that the wood and its attachments
// do not move on existing trees. All three channels share the same UV.
function blade(leaves,p,a,r,tint,rand,kind){
  const side=v(cos(a),0,-sin(a)),dir=v(sin(a),rand()*.98-.49,cos(a)).normalize()
  const up=dir.clone().cross(side)
  const birch=kind==='birch'
  const broad=!birch&&rand()<.58
  const shade=rand(),slot=shade<.32?0:shade<.68?1:2
  const c=tint.clone().multiplyScalar(.74+.44*shade)
  const {aspect,base,shoulder,tip,fold}=outline[kind]
  const length=r*(birch?.61:.75),w=length*aspect*(broad?1.05:.94)
  const tilt=.32*sin(a*2.23),curl=.09+.13*shade
  for(const t of [0,.5,1]){
    const u=t===.5?shoulder:t
    const axis=p.clone().addScaledVector(dir,u*length)
      .addScaledVector(up,length*(.09*sin(PI*u)-curl*u*u))
    const width=w*(t===0?base:t===1?tip:1)
    for(let s=-1;s<=1;s++){
      const lift=width*(s*(tilt+.23*t)-s*s*(.06+fold*sin(t*PI)))
      const stagger=birch?s*tilt*.21*(1-t):s*s*(.5-t)*.105
      const q=axis.clone().addScaledVector(side,s*width).addScaledVector(up,lift)
        .addScaledVector(dir,stagger*length)
      const k=leaves.add(q,woodlandU(slot,t,s),.042+.94*t,c)
      if(t&&s>-1)leaves.faces.push(k-4,k-1,k-3,k-1,k,k-3)
    }
  }
}

// Rain, loss, depth and colour passes all pivot at the same petiole.
function attachBlades(geo){
  const pos=geo.attributes.position
  const bases=new T.BufferAttribute(new Float32Array(pos.count*4),4)
  const root=v(),tip=v()
  for(let k=0;k<pos.count;k+=stride){
    root.fromBufferAttribute(pos,k+1)
    tip.fromBufferAttribute(pos,k+stride-2)
    const span=root.distanceTo(tip)
    for(let i=k;i<k+stride;i++)bases.setXYZW(i,root.x,root.y,root.z,span)
  }
  geo.setAttribute('leafBase',bases)
  bladeContacts(geo,stride,1,stride-2)
}

function broadleaf(kind,wood,leaves,spine,r,rand){
  const oak=kind==='oak',birch=kind==='birch'
  const spread=oak?224:birch?118:179
  const tint=oak?new T.Color(.47,.72,.86):birch?new T.Color(.83,.98,.82):new T.Color(.57,.85,.72)
  const arms=birch?10:13
  for(let i=0;i<arms;i++){
    const t=i/(arms-1),a=i*2.4+rand()*.5
    const base=spine[(oak?2:3)+Math.floor(t*(oak?4:3))]
    const radius=spread*(.77+.37*rand())*(1-.7*t**3)
    const rise=birch?95+rand()*49:64+rand()*83
    const bend=radial(base,a+.23,radius*.5,rise*.64)
    const end=radial(base,a,radius,rise)
    limb(wood,[base,bend,end],[.54*r,.27*r,.06*r],umber)
    for(let j=0;j<5;j++){
      const angle=a+(j===4?0:(j%2?1:-1)*(.94+rand()*.93))
      const start=bend.clone().lerp(end,j*.25)
      const q=radial(start,angle,46+rand()*52,rand()*68-(birch?42:18))
      limb(wood,[start,q],[3.2,.6],umber,3)
      const color=tint.clone().multiplyScalar(.6+.52*t+rand()*.37)
      if(rand()<.22)color.multiply(new T.Color(1.12,1.05,.88))
      for(let k=0;k<14;k++){
        const from=start.clone().lerp(q,k/13)
        blade(leaves,from,angle+k*2.4,27+rand()*25,color,rand,kind)
      }
    }
  }
}

// The same four needle sprays as the garden pines. Cedar keeps a low
// skirt and shorter side branches. Pine opens up below its high crown.
function evergreen(kind,wood,leaves,spine,r,rand){
  const cedar=kind==='cedar',count=cedar?89:66
  const green=cedar?new T.Color(1.07,1.11,.68):new T.Color(.88,1.08,.96)
  for(let i=0;i<count;i++){
    const t=(i+rand()*.8)/count,a=i*2.4+rand()*.56
    const level=1+(cedar?.42+t*5.52:1.94+t*4)
    const n=Math.floor(level),base=spine[n].clone().lerp(spine[n+1],level-n)
    const radius=(19+(cedar?128:177)*(1-t**(cedar?1:1.75)))*(.72+.53*rand())
    const tilt=.46*t-(cedar?.29:.21)+rand()*.36
    const tint=green.clone().multiplyScalar(.52+.72*t+rand()*.21)
    if(i%3===0)limb(wood,[base,radial(base,a,radius*.69,radius*(tilt*.69-.17))],[r*.27,.62],umber,4)
    for(let j=0;j<=3;j++){
      const f=j/3
      const p=radial(base,a,f*radius,radius*(f*tilt-.21*sin(f*2.8)))
      for(let s=-1;s<=1;s++){
        const q=radial(p,a+PI/2,s*radius*(.045+.46*sin(f*2.77)),s*s*radius*.127*sin(f*2.9))
        const k=leaves.add(q,((i%2)+.5+.5*s)*.5,((i>>1&1)+f)*.5,tint)
        if(s>-1&&j)leaves.join(k,3)
      }
    }
  }
}

function specimen(kind,materials,seed){
  const wood=part(),leaves=part(),rand=noise(seed)
  const r=forestGirth[kind]*height
  const birch=kind==='birch',needle=kind==='pine'||kind==='cedar'
  const color=birch?new T.Color(3.8,4.13,4.56):umber
  const spine=[-16,13,113,222,329,429,525,600].map((h,i)=>{
    const lean=i<2?0:(needle?1:4)*i
    return v((rand()-.5)*lean,h,(rand()-.5)*lean*1.48)
  })
  roots(wood,r,rand)
  limb(wood,[spine[0],v(0,0,0),spine[1],v(0,46,0),...spine.slice(2)],
    [1.56,1.32,1.17,1.035,1,.93,.78,.61,.4,.071].map(n=>r*n),color,16)
  if(needle)evergreen(kind,wood,leaves,spine,r,rand)
  else broadleaf(kind,wood,leaves,spine,r,rand)
  const parts=[wood.finish(materials.bark),leaves.finish(needle?materials.fir:materials.leaf)]
  const top=Math.max(...parts.map(([geo])=>new T.Box3().setFromBufferAttribute(geo.attributes.position).max.y))
  for(const [geo] of parts)geo.scale(1,height/top,1)
  if(!needle)attachBlades(parts[1][0])
  return {height,radius:r,parts}
}

function stump(materials){
  const wood=part(),cut=part(),r=18
  roots(wood,r,noise(263))
  const top=a=>36+2.1*sin(a)+.61*sin(7*a)
  const color=new T.Color(2.75,2.19,1.52)
  const center=cut.add(v(0,36,0),.5,.5,color)
  for(let i=0;i<=24;i++){
    const a=i*PI/12,edge=r*(1+.05*sin(3*a)+.035*cos(5*a))
    for(const [j,[y,w]] of [[-14,1.73],[11,1.16],[top(a),1]].entries()){
      const k=wood.add(radial(v(),a,edge*w,y),i/24,y/130,umber)
      if(i&&j)wood.faces.push(k-4,k-1,k-3,k-1,k,k-3)
    }
    for(let j=1;j<=14;j++){
      const f=[.18,.2,.34,.36,.46,.48,.62,.65,.74,.76,.87,.89,.93,1][j-1]
      const p=radial(v(),a,edge*f,36+(top(a)-36)*f)
      const tint=j===14?umber:color.clone().multiplyScalar(j%2?.72:1.1)
      const k=cut.add(p,.5+p.x/42,.5+p.z/42,tint)
      if(i&&j===1)cut.faces.push(center,k-14,k)
      if(i&&j>1)cut.faces.push(k-15,k-14,k-1,k-1,k-14,k)
    }
  }
  return {height:36,radius:r,parts:[wood.finish(materials.stump),cut.finish(materials.heart)]}
}

export function forestSpecimens(a){
  if(cache.has(a))return cache.get(a)
  function material(source,windKind){
    const mat=source.clone()
    if(windKind)mat.userData.windKind=windKind
    mat.vertexColors=true
    return mat
  }
  const s=a.surfaces
  const materials={bark:material(s.bark,'outerStem'),
    fir:material(s.fir,'outerFir'),stump:material(s.bark),heart:material(s.wood)}
  const conifers={...materials,bark:material(surface('white-pine',{rough:.97,normal:1.05}),'outerStem')}
  // The oak scan covers twice as much height as width. Preserve the bark
  // scale along the trunk even though the two runtime tiers are square.
  const oak=material(surface('oak-bark',{rough:.96,normal:1.04}),'outerStem')
  for(const map of [oak.map,oak.normalMap,oak.roughnessMap])map.repeat.y=.5
  const trees={stump:stump(materials)}
  for(const [i,kind] of Object.keys(forestGirth).entries()){
    const parts=kind==='pine'||kind==='cedar'?conifers:
      {...materials,bark:kind==='oak'?oak:materials.bark,leaf:woodlandCrown(a,kind)}
    trees[kind]=specimen(kind,parts,2781+i*127)
  }
  cache.set(a,trees)
  return trees
}
