import {v} from './estate-craft.js'

const {PI,sin,cos}=Math
const advance=(p,turn,run,rise)=>v(p.x+sin(turn)*run,p.y+rise,p.z+cos(turn)*run)
const along=(a,b,t)=>a.clone().lerp(b,t)

// Each line describes a permanent scaffold fork. The selected trees have
// different pruning histories. Angles are azimuths, the other two quantities
// are fractions of the mature radius and height. Keep the peach centre open.
const scaffolds={
  fuji:[[4,237,.71,.78],[5,338,.65,.86],[5,95,.76,.73],[6,163,.59,.92],[7,289,.25,1]],
  golden:[[4,61,.70,.87],[5,209,.73,.86],[5,325,.61,.76],[6,135,.54,.83],[7,25,.31,1]],
  bartlett:[[4,280,.70,.69],[5,53,.68,.72],[6,179,.62,.82],[7,332,.50,.9],[7,103,.16,1]],
  peach:[[3,34,.73,.91],[4,116,.81,.83],[4,197,.63,1],[4,305,.75,.89]],
  cherry:[[4,213,.73,.72],[4,11,.78,.79],[5,122,.67,.88],[6,297,.63,.94],
    [6,169,.35,1],[7,49,.34,.89]],
  plum:[[4,255,.72,.81],[4,155,.63,.95],[5,59,.69,.88],[6,347,.44,1]]
}

// Shoots follow the direction of their parent. At the canopy edge this
// year's growth turns upward. Older fruit-bearing laterals sag at their tips.
export function dressCrown(tree,wood,spine,foliage,r){
  const {species,id,spread,height}=tree
  const peach=species==='peach'
  const upright=species==='pear'||species==='cherry'
  const top=height-12
  function spray(p,theta,energy){
    const count=energy>.77?5:4
    for(let i=0;i<count;i++){
      const turn=theta+i*2.4+.5*r()
      const n=16+energy*13+r()*16
      const dy=(i===0?.76:r()-.49)+(upright?.2:0)
      const tip=advance(p,turn,n,Math.min(top-p.y,n*dy))
      const mid=advance(along(p,tip,.49),turn+PI/2,5*r()-2,.6-r()*5)
      wood.grow([p,mid,tip],[.86,.52,.16],4)
      foliage.shoot(p,mid,tip,turn,energy)
    }
  }
  function lateral(base,yaw,run,rise,energy){
    const tip=advance(base,yaw,run,Math.min(top-base.y,rise))
    const fork=advance(along(base,tip,.58),yaw+PI/2,run*(.28*r()-.14),-run*.08)
    const elbow=advance(along(base,fork,.42),yaw-.75,6,4)
    wood.grow([base,elbow,fork,tip],[2.7,2.2,1.3,.56],6)
    spray(tip,yaw,energy)
    const side=yaw+(r()<.5?-1:1)*(.7+r()*.6)
    const second=advance(fork,side,run*.38,Math.min(top-fork.y,7+r()*25))
    wood.grow([fork,second],[1.3,.36],5)
    spray(second,side,energy*.85)
  }
  for(const [start,bearing,reach,rise] of scaffolds[id]){
    const origin=spine[start],yaw=bearing*PI/180
    const path=[origin]
    const length=spread*reach
    const side=r()<.5?-1:1
    const end=height*rise-46
    for(let i=1;i<=6;i++){
      const t=i/6
      const angle=yaw+side*(1-t)*.48+.16*sin(i*2+bearing)
      const dy=(end-origin.y)*t
      const run=length*(t+(peach?.26:upright?-.09:.13)*sin(t*PI))
      path.push(advance(origin,angle,run,dy+7*sin(i*2.4+yaw)))
    }
    const baseWidth=9.7-(start-3)*1.08
    wood.grow(path,[1,.88,.71,.55,.39,.25,.12].map(w=>w*baseWidth),10)
    for(let i=2;i<=6;i++){
      const base=path[i]
      const turn=yaw+(i%2?-1:1)*(.58+r()*.91)
      const run=(i===6?.61:1)*(.17+.14*r())*spread
      const dy=i===6?height*rise-24-base.y:(upright?.64:.37)*run+r()*23
      lateral(base,turn,run,dy,.67+i*.055)
      if(i===3||i===5||i===6){
        lateral(base,yaw*2-turn,run*.74,dy*.83,.8)
      }
    }
  }
  for(const arm of tree.arms){
    const path=arm.path.map(q=>v(...q))
    for(let i=0;i<3;i++){
      const base=i===0?along(path[1],path[2],.57):path[i+1]
      const yaw=arm.angle+(i%2?-1:1)*(.30+r()*.94)
      lateral(base,yaw,23+r()*36,8+r()*27,.51+r()*.27)
    }
    // Leaves at the base of the fruit stem, with a clear line to its calyx.
    for(const {base,anchor} of arm.spurs){
      const p=along(v(...base),v(...anchor),.81)
      spray(p,arm.angle,.44)
    }
  }
  for(const {path,yaw} of tree.supports){
    const start=v(...path.at(-1))
    lateral(start,yaw+.51,29,33,.59)
    lateral(start,yaw-.75,24,21,.46)
  }
}
