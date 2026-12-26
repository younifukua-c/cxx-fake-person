import * as T from '/three/three.module.js'
import {noise} from './garden-craft.js'

// A folded lobed blade, with the base of the central vein at the petiole.
// Its tips stand off the wall instead of sharing a billboard plane.
export function blade(){
  const edge=[[0,0],[-.24,-.08],[-.39,-.19],[-.39,.09],[-.28,.19],
    [-.51,.31],[-.7,.57],[-.32,.53],[-.21,.42],[-.18,.69],[0,1]]
  const ring=edge.concat(edge.slice(1,-1).reverse().map(([x,y])=>[-x,y]))
  const points=[0,.31,.11],uv=[.5,.36],index=[]
  for(const [i,[x,y]] of ring.entries()){
    points.push(x,y,.025*Math.cos(i*2.6)-.17*y*y+.08*Math.abs(x))
    uv.push(.5+x*.69,.17+y*.79)
    index.push(0,1+(i+1)%ring.length,i+1)
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(points,3))
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geometry.setIndex(index)
  geometry.computeVertexNormals()
  return geometry
}

// The plants stay on the removable façade. Each shoot has its own length,
// branch angle and mature-to-young colour gradient. There is no game RNG.
export function wallIvy(a,root,bays,lintel){
  const rng=noise(27816),leaf=blade(),{sin,cos,PI}=Math
  const mat=new T.MeshStandardMaterial({name:'Boston ivy',map:a.tile('leaf'),
    roughness:.53,side:T.DoubleSide})
  a.surfaces.creeper=mat
  const palette=[0x8c9d82,0xd5b171,0x95b2a4,0xabb683,0x749690,0xb69b50].map(c=>new T.Color(c))
  function frond(x,y,z,reach,theta,width){
    const n=Math.ceil(reach/3.1),drift=(rng()-.5)*.065
    let last=[x,y,z]
    for(let i=0;i<n;i++){
      const t=i/n,side=i%2?1:-1
      theta+=.28*(rng()-.5)+drift
      x+=3.1*sin(theta)
      y+=3.1*cos(theta)
      if(y>lintel+17||y< -13||x<4||bays.some(([cx,b])=>y>65&&y<lintel+8&&Math.abs(cx-x)<b*.5+7))break
      if(i%4===3||i===n-1){
        a.rod(root,'wood',0x443729,last,[x,y,z],.87-.53*t)
        last=[x,y,z]
      }
      for(let j=0;j<2;j++){
        const w=width*(.36+.78*rng())*(1-.48*t)
        const u=x+side*w*cos(theta)*(.16+j*.56),v=y-side*w*sin(theta)*.5
        if(v< -12||v>lintel+19||bays.some(([cx,b])=>v>65&&v<lintel+6&&Math.abs(cx-u)<b*.5+3))continue
        const angle=PI+side*(.41+1.05*rng())-.37*theta
        const tint=palette[Math.floor(rng()*palette.length)].clone()
        tint.multiplyScalar((.63+1.45*rng())*(.75+t*.73)*(j?.91:1.18))
        a.piece(root,leaf,'creeper',tint,u,v,z+rng()*4+j*1.2,w*.91,w,w,
          -.27+rng()*.65,(rng()-.5)*1.6,angle)
      }
    }
  }
  const [first,,last]=bays
  const posts=[first[0]-first[1]/2-59,first[0]+first[1]/2+64,
    last[0]-last[1]/2-71,last[0]+last[1]/2+65]
  for(const [j,x] of posts.entries()){
    const yTop=[192,212,163,99][j]
    let last=[x,0,35]
    for(let y=12;y<yTop;y+=14){
      const z=y<48?37:27
      const next=[x+7*sin(y*.063+j),y,z]
      a.rod(root,'wood',0x4a3921,last,next,2.5-y*.009)
      for(const s of [-1,1]){
        const reach=17+rng()*(y>yTop-47?31:56)
        frond(...next,reach,s*(.47+rng()*1.21),7.6+rng()*4.8)
      }
      last=next
    }
    if(j<2)for(let i=0;i<4;i++)
      frond(x,204-i*4,31,44+rng()*74,(j?-1:1)*1.5,8.7)
  }
  for(let i=0;i<18;i++){
    const x=posts[1]+rng()*151-33
    frond(x,5,38,22+55*rng(),rng()*2.8-1.4,9+rng()*4)
  }
  // Ground cover trails along the base of the windows. Stop short of the
  // path, the adjoining privy and the downpipes.
  for(const [start,end] of [[38,298],[513,821]])for(let x=start;x<end;x+=6+rng()*14){
    const reach=12+11*Math.cos(x*.058)+rng()*12
    frond(x,-7,38,reach+8,(rng()-.5)*1.95,11)
    frond(x+4,-7,48,reach,(rng()-.5)*1.28,9)
  }
}
