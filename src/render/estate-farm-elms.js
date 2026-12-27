import * as T from '/three/three.module.js'
import {ground,v} from './estate-craft.js'
import {noise} from './garden-craft.js'
import {woodlandU} from './leaf-surface.js'
import {woodlandCrown} from './forest-specimens.js'
import {bladeContacts} from './leaf-contact.js'
import {registerStem} from './climb-surface.js'

// The yard elm leans over its pasture. The younger shelter tree has a
// straighter leader and a low fork on the opposite side. Each bough starts
// at a numbered joint on the spine and passes through a load-bearing elbow.
const forms=[
  {
    spine:[[0,-15,0],[0,23,0],[10,133,5],[2,242,17],[42,364,8],[22,479,-9],[52,610,-4]],
    arms:[
      [3, -63,353,48, -246,497,112], [3, 124,369,58, 244,538,36],
      [4, 107,425,-92, 152,568,-217], [4, -32,491,148, -83,603,241],
      [5, -88,539,-21, -251,653,-35], [5, -40,577,-97, -103,705,-204],
      [5, 94,552,102, 194,676,177], [6, 114,672,-38, 196,742,-84],
      [6, 11,701,26, -49,771,85], [6, 29,702,-69, 12,789,-107]
    ]
  },
  {
    spine:[[0,-15,0],[0,20,0],[-2,115,-14],[-31,210,-12],[-6,324,-35],[-27,488,7],[-11,597,35]],
    arms:[
      [3, -95,337,-5, -215,529,-57], [3, 74,334,42, 243,476,111],
      [4, 18,480,-124, 100,583,-209], [4, -61,429,85, -124,568,201],
      [5, 74,576,16, 215,679,-42], [5, -135,596,58, -213,647,87],
      [5, -82,625,-102, -113,739,-151], [6, 77,676,106, 126,742,130],
      [6, -63,708,71, -56,800,62]
    ]
  }
]

function mesh(points,uv,index){
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(points,3))
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geometry.setIndex(index)
  return geometry
}

// Transport a fluted ring along each centreline. Arc length, not height,
// controls the grain of bark_willow_02 across elbows and the spreading roots.
function branches(){
  const points=[],normals=[],uv=[],index=[]
  function grow(path,radii,sides){
    let axis=v(1,0,0),distance=0
    const grain=points.length*.071%1
    for(const [i,p] of path.entries()){
      const prev=path[i-1]??p,next=path[i+1]??p
      const t=next.clone().sub(prev).normalize()
      if(Math.abs(t.dot(axis))>.99)axis=v(0,0,1)
      const b=t.clone().cross(axis).normalize()
      axis=b.clone().cross(t)
      distance+=p.distanceTo(prev)
      const slope=((radii[i-1]??radii[i])-(radii[i+1]??radii[i]))/next.distanceTo(prev)
      for(let j=0;j<=sides;j++){
        const u=j/sides,angle=u*Math.PI*2
        const n=axis.clone().multiplyScalar(Math.cos(angle)).addScaledVector(b,Math.sin(angle))
        const radius=radii[i]*(1+.071*Math.sin(3*angle+i*.31)+.05*Math.cos(5*angle))
        const k=points.length/3
        points.push(...p.clone().addScaledVector(n,radius))
        normals.push(...n.addScaledVector(t,slope).normalize())
        uv.push(grain+u*Math.min(1,radii[0]/25),distance/158)
        if(i&&j)index.push(k-sides-2,k-sides-1,k-1, k-1,k-sides-1,k)
      }
    }
  }
  function shape(){
    const g=mesh(points,uv,index)
    g.setAttribute('normal',new T.Float32BufferAttribute(normals,3))
    return g
  }
  return {grow,shape}
}

const radial=(p,t,r,h)=>v(p.x+r*Math.sin(t),p.y+h,p.z+r*Math.cos(t))

// Keep the bark of each shoot in the tree's existing wood batch. Leaf
// alpha, shading and seasonal loss never apply to the twigs themselves.
function shoot(seed){
  const rng=noise(seed),points=[],uv=[],index=[],colors=[],bases=[],twigs=[]
  const twig=(p,q)=>twigs.push([p,q])
  function leaf(p,angle,tilt){
    const l=.214+rng()*.107,w=l*(.284+rng()*.08)
    const side=v(Math.cos(angle),0,-Math.sin(angle))
    const axis=v(Math.sin(angle),tilt,Math.cos(angle)).normalize()
    const up=axis.clone().cross(side)
    const slot=Math.floor(3*rng()),tint=.69+rng()*.42
    const span=l*Math.hypot(1,.11)
    // Unequal basal lobes meet a short stalk. Alternate the lower half
    // along the shoot. The central tip and storm pivot stay on the axis.
    const handed=Math.sin(angle)<0?-1:1
    for(const t of [0,.5,1])for(let s=-1;s<=1;s++){
      const u=(t===.5?.43:t)+s*handed*.113*(1-t)
      const width=w*(t===1?.59:1.05)*(1-s*handed*.15*(1-t))
      const rise=.13*Math.sin(t*Math.PI)-.11*t*t-s*s*.064+s*.08*(t-.6)
      points.push(...p.clone().addScaledVector(axis,l*u).addScaledVector(side,width*s).addScaledVector(up,l*rise))
      uv.push(woodlandU(slot,t,s),.042+.94*t)
      colors.push(tint,tint,tint)
      bases.push(p.x,p.y,p.z,span)
      const i=points.length/3-1
      if(t&&s>-1)index.push(i-4,i-1,i-3,i-1,i,i-3)
    }
  }
  const stem=v(.04,.24,.86)
  twig(v(),stem)
  for(let i=0;i<4;i++){
    const angle=i===3?0:(i%2?-1:1)*(.82+rng()*.55)
    const start=stem.clone().multiplyScalar(.17+i*.135)
    const end=i===3?stem:radial(start,angle,.48-i*.042,rng()*.49-.2)
    if(i!==3)twig(start,end)
    for(let j=0;j<6;j++){
      const base=start.clone().lerp(end,.14+j*.17)
      leaf(base,angle+(j===5?0:(j%2?1:-1)*(.62+rng())),rng()*.91-.64)
    }
  }
  const g=mesh(points,uv,index)
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  g.setAttribute('leafBase',new T.Float32BufferAttribute(bases,4))
  bladeContacts(g,9,1,7)
  g.computeVertexNormals()
  return {g,twigs}
}

function crown(a,tree,form,sprays,seed){
  const rng=noise(seed),wood=branches()
  const spine=form.spine.map(p=>v(...p))
  const girth=[54,37,29,26,21,16,9]
  registerStem('elm'+forms.indexOf(form),spine,girth,825)
  wood.grow(spine,girth,15)
  for(let i=0;i<9;i++){
    const angle=i*2.4,reach=67+rng()*65
    wood.grow([spine[1],radial(v(),angle,35,12),radial(v(),angle+.08,reach*.73,1),
      radial(v(),angle-.11,reach,-9)],[17,14,6,1.2],7)
  }
  for(const [joint,x,y,z,u,h,w] of form.arms){
    const start=spine[joint],elbow=v(x,y,z),end=v(u,h,w)
    const kink=elbow.clone().lerp(end,.6).add(v(16*rng()-8,-18,21*rng()-11))
    const thick=24-joint*2.4
    wood.grow([start,elbow,kink,end],[thick,thick*.78,thick*.54,3],9)
    const yaw=Math.atan2(u-x,w-z)
    for(let j=0;j<5;j++){
      const side=j%2?-1:1
      const turn=yaw+side*(j===4?.21:.81+.83*rng())
      const p=j<2?elbow.clone().lerp(kink,.47*j+.25):kink.clone().lerp(end,.5*(j-2))
      const mid=radial(p,turn,48,28+rng()*29)
      const q=radial(mid,turn+.32*side,28+rng()*37,rng()*47-14)
      wood.grow([p,mid,q],[5.2,3.3,1.1],6)
      for(let i=0;i<5;i++){
        const angle=turn+i*2.4+rng()*.54
        const base=i===0?p.clone().lerp(mid,.47):mid.clone().lerp(q,(i-1)/3)
        const tilt=i===4?-.83:rng()*1.28-.62
        const size=69+rng()*35
        const tint=rng()<.14?new T.Color(.78,.91,.78):new T.Color(.47,.77,.82)
        tint.multiplyScalar(.48+.58*(base.y/840)+rng()*.31)
        const {g,twigs}=sprays[i%2]
        const pose=a.piece(tree,g,'elmLeaf',tint,...base,size,size,size,tilt,angle,rng()*.95-.48)
        for(const path of twigs)wood.grow(path.map(o=>o.clone().applyMatrix4(pose)),[size*.008,size*.003],3)
      }
    }
  }
  a.piece(tree,wood.shape(),'bark',0xfff1db,0,0,0,1,1,1)
}

export function farmElms(a,yard,trees){
  const sprays=[shoot(283),shoot(19937)]
  const leaves=a.surfaces.elmLeaf=woodlandCrown(a,'elm')
  leaves.name='Elm foliage'
  return trees.map(({x,y,scale=1,yaw=0},i)=>{
    const tree=ground(yard,x,y)
    tree.name='Farm elm '+(i+1)
    tree.scale.setScalar(scale)
    tree.rotation.y=yaw
    crown(a,tree,forms[i%2],sprays,6731+i*329)
    return tree
  })
}
