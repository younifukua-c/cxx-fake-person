import * as T from '/three/three.module.js'
import {fruitTrees} from '../core/orchard.js'
import {depth,ground,v} from './estate-craft.js'
import {fruitCrop} from './orchard-fruit.js'
import {noise} from './garden-craft.js'
import {dressCrown} from './orchard-canopy.js'
import {orchardFoliage} from './orchard-leaves.js'
import {limbs,orchardBark} from './orchard-bark.js'
import {registerStem} from './climb-surface.js'

const {sin,cos,PI}=Math

export const offset=(o,t,r,h)=>v(o.x+r*sin(t),o.y+h,o.z+r*cos(t))

export function geometry(xyz,uv,index){
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geo.setIndex(index)
  geo.computeVertexNormals()
  return geo
}

export function orchardCrown(a,grove,apple,soil){
  const {piece,shade,surfaces}=a
  const leaves=orchardFoliage(a)
  const cap=new T.CircleGeometry(1,32).rotateX(-PI/2)
  const hang=fruitCrop(a,apple)
  function tree(def,i){
    const {x,y,species,arms}=def
    const root=ground(grove,x,y),stump=ground(grove,x,y)
    root.name=def.label
    stump.name=def.label+' stump'
    const r=noise(3542+i*89),trunk=limbs(species,def.id),cut=limbs(species,def.id)
    const spine=def.trunk.map(p=>v(...p))
    const angle=r()*2*PI
    const wide=species==='cherry'?1.1:species==='peach'?.86:1
    const bark='orchard-'+species
    surfaces[bark]??=orchardBark(species)
    const foliage=leaves(root,def,noise(4751+i*31))
    // Match the buttress roots of the standing trunk to its cut stump.
    const girth=[25,18.5,15.4,13.5,11,9,7,5,1.3].map(w=>w*wide)
    registerStem(def.id,spine,girth,def.height)
    trunk.grow(spine,girth,24)
    const shoulder=spine[1].clone().lerp(spine[2],20/(spine[2].y-12))
    cut.grow([...spine.slice(0,2),shoulder],[girth[0],girth[1],16.5*wide],24)
    for(let j=0;j<7;j++){
      const t=angle+j*PI*2/7+.24*r()
      const toe=36+29*r(),bend=r()*.45-.23
      const foot=offset(v(),t,12*wide,8+r()*9)
      const flare=[foot,offset(v(),t+bend,22,4),offset(v(),t,33,.5),offset(v(),t-bend,toe,-6)]
      const widths=[8.5*wide,6.5,2.8,.5]
      for(const wood of [trunk,cut])wood.grow(flare,widths,9)
    }
    for(const {path} of def.supports)trunk.grow(path.map(p=>v(...p)),[11,10,9.7,9,8.3,5,2.7],12)
    for(const [j,arm] of arms.entries()){
      trunk.grow(arm.path.map(p=>v(...p)),[7-j*.4,5.5-j*.22,3.3,2.2],9,true)
      for(const {base,anchor} of arm.spurs){
        const mid=v(...base).lerp(v(...anchor),.44)
        mid.y+=2.3
        trunk.grow([v(...base),mid,v(...anchor)],[1.5,1,.43],6,true)
      }
    }
    dressCrown(def,trunk,spine,foliage,r)
    for(const [group,wood] of [[root,trunk],[stump,cut]]){
      piece(group,wood.mesh(),bark,0xffffff,0,0,0,1,1,1)
    }
    piece(stump,cap,'wood',0xffdca2,shoulder.x,32,shoulder.z,16.5*wide,1,16.5*wide)
    shade(grove,x,y/depth,117,97,soil+.65)
    for(let j=0;j<32;j++){
      const b=offset(v(x,soil+.63,y/depth),r()*2*PI,29+r()*(def.spread-30),0)
      foliage.litter(grove,b,9+r()*6)
    }
    return hang(root,stump,def)
  }
  const crops=fruitTrees.map(tree)
  let last,lastDay,harvest,cuts,hidden
  return (life,day=life?.plan?.day??1,hiddenFruitId=null)=>{
    const h=life?.orchard?.revision,c=life?.timber?.revision
    if(last===life&&lastDay===day&&harvest===h&&cuts===c&&hidden===hiddenFruitId)return
    last=life;lastDay=day;harvest=h;cuts=c;hidden=hiddenFruitId
    for(const refresh of crops)refresh(life,day,hidden)
  }
}
