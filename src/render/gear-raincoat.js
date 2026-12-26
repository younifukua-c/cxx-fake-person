import * as T from '/three/three.module.js'
import {joint,oval,panel,seam,batchParts} from './sculpt.js'
import {sheet,waxed} from './gear-models.js'
import {ease,settle,stow} from './gear-motion.js'
import {hemMotion,capeWater} from './gear-drape.js'
import {finishSurface} from './estate-surfaces.js'
import {batchFurniture} from './estate-batches.js'
import {fitHood} from './keeper-fit.js'

const {cos,sin,PI}=Math
// Each section follows its own limb, with a short overlap at the elbow.
// Rows carry height, half-width, front depth, lateral and fore/aft offset.
function garment(parent,cloth,rows){
  return sheet(parent,cloth,48,(rows.length-1)*2,(u,j)=>{
    const k=j>>1
    const [y,w,d,x=0,z=0]=j%2?rows[k].map((v,i)=>(v+(rows[k+1][i]??0))*.5):rows[k]
    const a=2*PI*u
    const compression=.019*sin(y*.128+2.3*sin(4*a)+.8*cos(a))*(1-ease(y,180,320))
    const fold=1+.026*cos(a*6+y*.011)+.028*sin(a*9-y*.018)+compression
    return [x+w*sin(a)*fold,y+2*sin(3*a+.015*y),z+d*cos(a)*fold]
  },2,1.2)
}

function hoodPiece(head,cloth,trim){
  // Contours stop at the opening so the forehead, jaw and cheeks remain visible.
  const rows=[[-38,97,89,.62],[-24,107,98,.61],[10,108,106,.79],[73,112,122,.84],
    [121,113,126,.81],[156,108,133,.68],[180,97,134,.51],[198,85,128,.31],
    [210,71,123,0],[221,44,85,0],[226,1,1,0]]
  function skin(u,j){
    const [height,w,d,gap]=rows[j]
    const a=gap+u*(2*PI-2*gap)
    return [w*sin(a)*(1+.025*cos(7*a)),height-8*cos(a),d*cos(a)-3]
  }
  sheet(head,cloth,36,rows.length-1,skin)
  for(const edge of [0,1]){
    seam(head,trim,3.2,rows.slice(0,9).map((_,i)=>skin(edge,i)))
  }
  seam(head,trim,1.5,[[0,202,120],[0,215,82],[0,226,0],[0,202,-128],[0,136,-130],[0,63,-118],[0,-15,-101]])
}

function jacket(body,cloth,trim,bronze,thread,hide){
  garment(body,cloth,[[-89,171,148],[-83,174,150],[-64,163,147],[-29,159,139],[9,146,124],
    [64,139,115],[100,137,118],[123,145,120],[162,139,109],[226,149,115],[278,157,122],
    [319,158,108],[341,154,98],[367,127,88],[378,95,87],[396,89,81],[404,85,80]])
  garment(body,cloth,[[245,163,132],[251,166,134],[259,163,131],[291,162,129],
    [330,167,110],[350,152,101],[372,119,90],[385,90,81]])
  const placket=[[-83,153],[-29,142],[20,125],[87,121],[137,120],[167,115],[235,123],[247,140],[290,139],[337,110],[381,93]]
  seam(body,trim,6,placket.map(([y,z])=>[5,y,z]))
  for(const i of [1,2,3,5,6,8,9,10])oval(body,bronze,5,placket[i][0],placket[i][1]+5,5.8,5.8,3.8)
  for(const sign of [-1,1]){
    const patch=joint(body,sign*91,62,101)
    patch.rotation.y=.55*sign
    patch.rotation.x=-.14
    panel(patch,hide,0,0,0,76,105,4,5)
    panel(patch,hide,0,42,6,82,27,4,3)
    seam(patch,thread,.94,[[-34,30,5],[-34,-40,5],[-28,-48,5],[28,-48,5],[34,-40,5],[34,30,5]])
    seam(patch,thread,.85,[[-38,52,11],[-38,37,11],[-35,31,11],[35,31,11],[38,37,11],[38,52,11]])
    seam(body,thread,1.05,placket.map(([y,z])=>[5+sign*9,y,z+2]))
    oval(patch,bronze,0,40,12,5.5,5.5,3)
    seam(body,trim,2,[[sign*57,395,74],[sign*56,366,101],[sign*68,333,108],[sign*66,301,125]])
    oval(body,bronze,sign*66,300,125,4,9,4)
  }
}

function sleeves(root,cloth,trim,s,thread,bronze){
  const arm=joint(root),elbow=joint(root)
  garment(arm,cloth,[[-204,54,61,21*s],[-185,64,71,21*s],[-166,64,70,18*s],
    [-148,60,67,18*s],[-103,60,65,13*s],[-36,66,72,7*s],[-4,70,78],[26,63,69],
    [43,42,53,-9*s],[50,1,1,-16*s]])
  garment(elbow,cloth,[[-178,37,44,7*s,7],[-164,41,48,7*s,7],[-145,49,53,6*s,7],
    [-128,46,53,5*s,6],[-70,53,55,3*s,3],[-34,62,67],[-11,64,68],[8,61,66],[25,47,54],[43,1,1]])
  garment(elbow,trim,[[-177,39,45,7*s,7],[-169,43,50,7*s,7],[-157,45,52,7*s,7]])
  for(const y of [-172,-160])seam(elbow,thread,1.1,Array.from({length:25},(_,i)=>{
    const a=PI*i/12,r=y===-172?43:46
    return [7*s+sin(a)*r,y,7+cos(a)*(r+6)]
  }))
  panel(elbow,trim,7*s,-162,60,37,17,4,3)
  oval(elbow,bronze,16*s,-162,65,4.5,4.5,3)
  return {arm,elbow,s}
}

function fit(part,offset,orientation,amount){
  part.position.lerp(offset,amount)
  part.quaternion.slerp(orientation,amount)
}

export function oilskin({scene,surfaces}){
  const root=joint(scene),shell=joint(root),body=joint(shell),hood=joint(shell)
  root.name='waxed raincoat'
  const trim=new T.MeshStandardMaterial({color:0x84562e,roughness:.57,side:T.DoubleSide})
  const bronze=new T.MeshStandardMaterial({color:0xdcb574,roughness:.38,metalness:.6})
  const thread=new T.MeshStandardMaterial({color:0xeab773,roughness:.84})
  const hide=finishSurface('hide',0x925433)
  const cloth=waxed(surfaces,0xd39e4e),dry=cloth.color.clone()
  jacket(body,cloth,trim,bronze,thread,hide)
  hoodPiece(hood,cloth,trim)
  const arms=[-1,1].map(s=>sleeves(shell,cloth,trim,s,thread,bronze))
  const tag=seam(shell,trim,5,[[-47,407,-66],[-19,525,-93],[16,526,-93],[47,407,-66]])
  batchParts(root)
  batchFurniture([{root:body}])
  const drape=hemMotion(body),beads=capeWater(body)
  const turn=new T.Quaternion(),offset=new T.Vector3()
  function dress(rig,state,wet,time,p,busy=[]){
    const {hanging,draw}=state
    const carry=rig?state.carry:0
    const wear=ease(draw,0,.78)
    const rolled=carry*(1-wear)
    const size=rig?.root.parent.scale.x??.205
    const lift=4*wear*(1-wear)
    tag.visible=hanging&&carry<.08
    if(rig){
      stow(rig,root,0,(1-wear)*26+238*lift,-174*(1-wear))
      settle(root,state)
    }else{
      root.position.copy(state.anchor.position)
      root.quaternion.copy(state.anchor.quaternion)
    }
    shell.position.set(0,-52*(1-carry)-8*rolled,0)
    shell.scale.set(.205*(1-carry)+size*carry,.197*(1-carry)+size*(carry-.73*rolled),
      (hanging?.085:.060)*(1-carry)+size*(carry-.57*rolled))
    body.rotation.x=rolled*.08
    const hoodLift=ease(draw,.54,.99)
    hood.position.set(0,414-83*rolled,-97*carry*(1-hoodLift))
    hood.rotation.set(-.53*carry*(1-hoodLift),0,0)
    if(rig)fit(hood,rig.head.position,rig.head.quaternion,hoodLift)
    fitHood(hood,rig?.head,hoodLift)
    for(const [i,{arm,elbow,s}] of arms.entries()){
      arm.position.set(s*(127-54*rolled),326,0)
      arm.rotation.set(0,0,s*.12)
      elbow.position.set(s*(169-83*rolled),144,0)
      elbow.rotation.set(0,0,-s*.12)
      if(!rig)continue
      const limb=rig.limbs[i]
      const lift=ease(draw,.08+.10*i,.72+.10*i)
      if(!busy[i]&&!p.active&&!p.holding&&!p.transfer&&!p.cupMotion&&draw>0&&draw<1){
        const slip=sin(PI*lift)
        limb.arm.rotation.z+=s*slip*.45
        limb.arm.rotation.x+=slip*.39
        limb.elbow.rotation.x-=slip*.52
      }
      fit(arm,limb.arm.position,limb.arm.quaternion,lift)
      offset.copy(limb.elbow.position).applyQuaternion(limb.arm.quaternion).add(limb.arm.position)
      turn.multiplyQuaternions(limb.arm.quaternion,limb.elbow.quaternion)
      fit(elbow,offset,turn,lift)
    }
    drape(state.dt,p?.gait,carry*wear,wet)
    beads(time,wet)
    cloth.roughness=.61-.29*wet
    cloth.color.copy(dry).multiplyScalar(1-.23*wet)
  }
  return {root,dress}
}
