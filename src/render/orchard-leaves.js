import * as T from '/three/three.module.js'
import {leafSurface} from './leaf-surface.js'
import {bladeContact} from './leaf-contact.js'
import {depth,vertical} from './estate-craft.js'

const {sin,cos}=Math
// The scan supplies the fine teeth. Shape the lamina at six stations from
// stalk to tip, independently of the age or height of the parent tree.
const blade={
  apple:{length:13.4,aspect:.62,width:[.62,1.04,1.08,.99,.86,.44],cup:.16},
  pear:{length:12.3,aspect:.53,width:[.62,1.13,1.09,.93,.67,.38],cup:.11},
  peach:{length:18.3,aspect:.245,width:[.48,.61,.99,1,.59,.28],cup:.25},
  cherry:{length:15.8,aspect:.47,width:[.57,.92,1.01,1.02,.83,.35],cup:.14},
  plum:{length:12.8,aspect:.575,width:[.55,.66,.86,1.09,1.12,.56],cup:.18}
}

const stations=[0,.14,.34,.58,.81,1]
const stalk=[.515,.5,.5],apex=[.49,.546,.548]

// Bend through the rain receiver at (0,.08,.58), with no displacement or
// roll at the twig. Keep both edges inside their original atlas gutters.
function leafForm({width,aspect,cup},cell,roll,bend){
  const pos=[],uv=[],tri=[]
  for(const [row,t] of stations.entries()){
    const arch=sin(t*Math.PI)
    const center=.08*arch/sin(.58*Math.PI)-bend*t*t*(t-.58)/.42
    const x=.17*arch*(t-.58)*roll
    const rib=stalk[cell]*(1-t)+apex[cell]*t
    for(const u of [-.5,-.18,0,.18,.5]){
      const i=pos.length/3
      const side=u*width[row]*(1+.1*u*roll*arch)
      const tilt=side*t*roll*.48
      const fold=cup*(Math.abs(side)+.19*Math.min(1,Math.abs(u)/.18))*arch
      pos.push(x+side,center+aspect*(tilt-fold),t)
      const source=rib+2*Math.abs(u)*((u<0?.007:.993)-rib)
      uv.push((cell+source)/3,.036+.942*t)
      if(t>0&&u>-.5)tri.push(i-6,i-1,i-5,i-5,i-1,i)
    }
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  g.setIndex(tri)
  g.computeVertexNormals()
  return bladeContact(g,.08)
}

export function orchardLitterShape(species){
  const profile=blade[species]
  return profile&&leafForm(profile,1,.81,.16).scale(profile.aspect,1,1)
}

export function orchardFoliage(a){
  const cache=new Map()
  const material=leafSurface(a,'orchard')
  material.name='Orchard leaves'
  a.surfaces.pipLeaf=material
  material.userData.deciduous='orchard'
  return (root,def,r)=>{
    const profile=blade[def.species]
    if(!cache.has(profile))cache.set(profile,[
      leafForm(profile,0,-.76,.10),leafForm(profile,1,.81,.16),leafForm(profile,2,.36,.04)
    ])
    const forms=cache.get(profile),{length,aspect}=profile
    const fruit=def.fruit.map(f=>({x:f.dx,z:f.dz,y:f.dz*depth-f.height*vertical,r:f.size}))
    function shoot(base,mid,tip,yaw,energy){
      const count=6+Math.floor(3*r())
      const axis=tip.clone().sub(base)
      const heading=Math.atan2(axis.x,axis.z)
      const tilt=.22+.34*r()
      const summer=r()>.085
      const phase=yaw+2*r()
      const o=base.clone()
      for(let j=0;j<count;j++){
        const t=(.51+j+.44*r())/count
        if(t<.5)o.lerpVectors(base,mid,2*t)
        else o.lerpVectors(mid,tip,2*t-1)
        const size=length*(.85+.38*r())*(1-.18*t*t)
        const angle=phase+j*2.4
        const turn=heading+sin(angle)*1.68+.32*r()
        const pitch=cos(angle)*tilt+.27*(1-2*t)-.21*energy+.17*r()
        // Keep fingers and the exposed side of fruit visible without
        // cutting a circular hole all the way through the far canopy.
        const run=.56*size*cos(pitch)
        const x=o.x+run*sin(turn),z=o.z+run*cos(turn)
        const y=z*depth-(o.y-.56*size*sin(pitch))*vertical
        if(fruit.some(f=>z>f.z-6&&Math.abs(x-f.x)<f.r+size*.36&&
           Math.hypot(x-f.x,y-f.y)<f.r+size*.34))continue
        const bright=(.70+energy*.25+.26*r())*(.76+.36*o.y/def.height)
        const color=summer?new T.Color(.42+.38*r(),.82,1.24):new T.Color(.93,.9,.71)
        const wear=r()-.085*energy
        a.piece(root,forms[wear<.56?0:wear<.85?1:2],'pipLeaf',color.multiplyScalar(bright),...o,
          size*aspect*(.89+.21*r()),size,size,pitch,turn,.52*sin(angle)+.5*(r()-.5))
      }
    }
    function litter(parent,o,size){
      a.piece(parent,forms[r()<.5?1:2],'pipLeaf',0xffc077,...o,size*aspect,size*.25,size,
        -.03,r()*6.28,.04)
    }
    return {shoot,litter}
  }
}
