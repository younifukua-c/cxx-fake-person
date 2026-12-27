import * as T from '/three/three.module.js'
import {skeleton} from '../core/actor-spec.js'
import {form,oval,panel,paint,seam,joint} from './sculpt.js'
import {fieldBoot,soleHeight} from './footwear.js'
import {keeperCollar} from './keeper-collar.js'
import {packHandle} from './pack-handle.js'
import {contactSkin} from './contact-skin.js'
import {nailBed,digitRows} from './nail-bed.js'
import {garmentFlex} from './garment-flex.js'

const leather=paint(0x45271a,1),strap=paint(0x322118,1),brass=paint(0xc89048,2)
const lining=0x392820

function fastener(root,x,y,z){
  oval(root,strap,x,y,z,7,7,3.4)
  oval(root,brass,x,y,z+3,5,5,2.3)
}
function pouch(parent,x,y,z,angle,w,h,c=leather){
  const p=joint(parent,x,y,z);p.rotation.y=angle
  panel(p,c,0,0,0,w,h,12,5)
  panel(p,c,0,h*.32,7,w+2,h*.36,8,4)
  seam(p,lining,2,[[-w*.47,h*.15,14],[0,h*.09,14],[w*.47,h*.15,14]])
  fastener(p,0,h*.22,14)
}
function pack(spine,cut){
  const bag=joint(spine,0,173,-142)
  const canvas=0x51432a,trim=0x372e20
  cut(bag,'pack',[[-130,80,46],[-125,103,68,-7],[-108,113,71,-10],
    [-21,116,76,-10],[15,114,71,-10],[25,120,78,-10],[95,118,72,-8],[114,98,57]],0,.047)
  const blanket=joint(bag,0,140,-9)
  blanket.rotation.z=Math.PI/2
  form(blanket,0x635130,[[-143,44],[-138,52],[-86,50],[0,54],[98,50],[141,53],[146,45]],.045)
  packHandle(bag,true)
  for(const s of [-1,1]){
    for(const r of [13,26,39]){
      const a=joint(blanket,0,146*s,0)
      seam(a,trim,2,Array.from({length:14},(_,i)=>[Math.cos(i*.5)*r,s*2,Math.sin(i*.5)*r]))
    }
    form(blanket,leather,[[s*85-11,54],[s*85+11,54]])
    const flask=joint(bag,s*121,-42,-11)
    form(flask,paint(0x99908a,2),[[-58,20],[-52,24],[33,24],[43,20],[48,11],[62,11]])
    form(flask,trim,[[58,14],[72,14]])
    form(flask,canvas,[[-54,28,30],[-30,29,32],[0,28,30]])
    form(flask,strap,[[-7,30,31],[3,30,31]])
    seam(spine,strap,10,[[s*92,54,-136],[s*125,160,-23],[s*112,258,49],[s*91,327,64],[s*97,362,-4],[s*91,298,-144]])
    panel(spine,brass,s*106,279,70,33,24,4,3).rotation.y=s*.48
  }
}

export function dress(spine,pelvis,id,{cut,amber}){
  const traveler=id==='gu',keeper=id==='zhou',mother=id==='mom'
  const coat=joint(spine)
  coat.scale.x=traveler?1.06:mother?.91:keeper?.958:.99
  const hem=traveler?-92:mother?-145:keeper?11:-55
  const flare=mother?174:keeper?123:140
  const depth=mother?142:keeper?94:120
  const tunic=cut(coat,'body',[
    [hem,flare-3,depth-1],[hem+8,flare,depth],[hem+15,flare-3,depth-3],
    [35,keeper?122:135,keeper?93:109],[58,120,96],[74,127,103,-2,0,4,6],
    [89,121,96,-2,0,6,-7],[110,keeper?117:126,96,-4,0,-6,8],[162,keeper?112:121,89,-4],[215,keeper?123:129,94],
    [268,134,98],[312,140,86,-6],[335,136,77,-4],[350,115,72,-2],[364,86,67],
    [375,74,63,-5],[393,65,59,-11],[396,49,51,-10]
  ],0,.029)
  tunic.name='body'
  // The nape widens into the trapezius, while the front stays inside
  // the collar when the head looks over a shoulder.
  const throat=traveler?0x965737:mother?0xb97957:keeper?0xb5704b:0x9d6044
  const dailyKeeper=keeper&&tunic.material.userData.dailyTailoring
  if(dailyKeeper)keeperCollar(coat,tunic.material)
  const neck=dailyKeeper?[[344,57,47,-10],[376,46,41,-6],[397,37,36,-1],
    [419,33,34,5],[443,35,36,12],[461,38,36,16]]:
    [[344,59,48,-10],[376,48,44,-8],[397,40,40,-3],[419,37,40,1],[449,42,43,4],[462,45,44,5]]
  form(spine,throat,neck,.018)
  if(amber){
    const harness=joint(spine)
    harness.userData.part='pack'
    harness.userData.harness=true
    pack(harness,cut)
  }
  if(traveler&&!amber){
    const bag=joint(spine,112,18,-94)
    bag.userData.part='pack'
    bag.rotation.y=2.54
    pouch(bag,0,0,0,0,114,121)
    packHandle(bag,false)
  }
  if(keeper){
    form(pelvis,leather,[[25,126,97],[27,131,101],[60,131,101],[64,126,97]],.014)
    for(const s of [-1,1]){
      panel(pelvis,strap,s*74,44,84,14,43,8).rotation.y=s*.42
      fastener(pelvis,s*74,49,91)
      pouch(pelvis,134*s,5,-9,s*1.46,64,s>0?69:100)
    }
    panel(pelvis,brass,0,43,100,50,35,6)
    panel(pelvis,strap,0,43,107,39,25,4)
    panel(pelvis,brass,10,43,111,26,5,2,1)
  }
  if(keeper)return
  // The front folds over the upper thighs. The side seams spread around
  // the hips, while the back stays with the pelvis.
  const pos=tunic.geometry.attributes.position
  const rest=pos.array.slice()
  let cloth
  const longSkirt=T.MathUtils.smoothstep(-hem,85,145)
  const local=new T.Matrix4(),v=new T.Vector3()
  const legs=[0,1].map(()=>({into:new T.Matrix4(),out:new T.Matrix4()}))
  return (limbs,lean)=>{
    cloth??=garmentFlex(tunic,spine)
    cloth.restore(true)
    spine.updateMatrix();coat.updateMatrix()
    local.multiplyMatrices(spine.matrix,coat.matrix)
    for(const [i,{thigh}] of limbs.entries()){
      thigh.updateMatrix()
      legs[i].into.copy(thigh.matrix).invert().multiply(local)
      legs[i].out.copy(legs[i].into).invert()
    }
    for(let i=0;i<pos.count;i++){
      const x=rest[i*3],y=rest[i*3+1],z=rest[i*3+2]
      if(y>=162)continue
      // Let the centre panel span both thighs. Walking shifts fabric
      // forward, but only a deep bend should gather it up onto the lap.
      const side=T.MathUtils.smoothstep(x,-58,58)
      const left=limbs[0].thigh.rotation,right=limbs[1].thigh.rotation
      const pitch=T.MathUtils.lerp(left.x,right.x,side)
      const spread=T.MathUtils.lerp(left.z,right.z,side)
      // Cloth hanging below the belt follows the pelvis. Only the upper
      // panel travels with the chest when the wearer leans over the counter.
      const gravity=lean*longSkirt*(1-T.MathUtils.smoothstep(y,-105,94))
      const bend=Math.max(-.76,Math.min(1.95,lean-gravity-pitch))
      const lift=T.MathUtils.smoothstep(bend,.47,1.44)
      const swing=bend*(1-longSkirt*.46*(1-lift))
      const pivot=35+lift*82
      const reach=Math.max(0,pivot-y)
      const front=Math.min(1,Math.max(0,(Math.sign(bend)*z+15)/83))
      const follow=front*front*(3-2*front)
      const loosen=1+lift*Math.max(0,1-y/145)*.095*(1-follow)
      const sweep=reach*follow*(1-.66*lift)
      v.set(x*loosen+spread*sweep,
        y+follow*reach-sweep*Math.cos(swing),z+sweep*Math.sin(swing))
      if(gravity){
        const c=Math.cos(gravity),s=Math.sin(gravity)
        v.set(v.x,c*v.y+s*v.z,c*v.z-s*v.y)
      }
      // Work in the moving trouser leg's own section, including the
      // side swing. Do not let the hem cut back through a lifted thigh.
      for(const {into,out} of legs){
        v.applyMatrix4(into)
        if(v.y<50&&v.y>-270){
          const taper=T.MathUtils.smoothstep(-v.y,40,219)
          const radius=Math.hypot(v.x/(72-11*taper),v.z/(87-24*taper))
          if(radius<1&&radius>0){
            const ratio=1+(1/radius-1)*(1-T.MathUtils.smoothstep(v.y,24,50))
            v.x*=ratio;v.z*=ratio
          }
        }
        v.applyMatrix4(out)
      }
      pos.setXYZ(i,v.x,v.y,v.z)
    }
    cloth.fit(limbs,lean)
    tunic.userData.fitTrim?.()
  }
}

export function legClothes(limb,{cut,bootColor},close=false,tucked=false){
  const {thigh,shin,boot,sign:s}=limb
  cut(thigh,'thigh',[[-317,34,44],[-299,51,59],[-278,55,65],[-263,60,61,0,0,-5,6],
    [-243,56,60,1,0,9,-6],[-215,55,57],[-154,60,71],[-112,64,74],[-67,66,80],[-21,67,82],[39,58,70],[61,42,53]],s,.051)
  cut(shin,'calf',[[-219,39,45],[-187,48,52],[-172,57,52,2,0,3,3],[-156,51,49,-4,0,5,-7],
    [-126,53,53,-6],[-87,50,58,-6],[-57,52,53,-2,0,-5,9],[-46,58,57,0,0,4,3],[-25,53,51],[7,53,57],[25,44,47]],s,.062)
  return fieldBoot(boot,s,close,tucked,bootColor)
}

// 鞋楦沿脚尖方向的前掌和后跟支点，到踝关节的水平距离。
const forefootLever=108,heelLever=46
const rollStart=4,maxRoll=.65

// 步态给出脚踝目标，表现层再按鞋底实测高度贴地，不改步点或握点。
export function miniatureLeg(limb,outfit){
  const {thigh,shin,boot}=limb
  // 依次抵消腿的俯仰和侧倾，再让脚尖转向，避免转弯时把鞋底一侧翘起。
  boot.rotation.order='XZY'
  const shoe=joint(boot)
  const outsole=legClothes({...limb,boot:shoe},outfit)
  const sole=outsole.geometry.attributes.position
  const matrix=new T.Matrix4()
  function clearance(){
    thigh.updateMatrix();shin.updateMatrix();boot.updateMatrix()
    matrix.copy(thigh.parent.matrix).multiply(thigh.matrix).multiply(shin.matrix).multiply(boot.matrix)
    return soleHeight(sole,matrix)
  }
  return lift=>{
    const compression=1-T.MathUtils.smoothstep(lift,0,18)
    let bottom=clearance()
    // 伸直的腿够不到平脚落点时，以后脚前掌或前脚鞋跟为支点。
    // 沿跨步方向收踝，横向跨步只收腿，避免突然抬高脚尖。
    if(bottom>rollStart&&compression>0){
      const lean=thigh.rotation.x+shin.rotation.x*.5,side=thigh.rotation.z
      const reach=Math.max(.001,Math.hypot(lean,side))
      const forward=lean/reach
      const pivot=Math.abs(forward)*(forward>0?forefootLever:heelLever)
      const ankle=skeleton.ankleHeight
      const drop=Math.max(1,thigh.parent.matrix.elements[13]-matrix.elements[13])
      const lever=pivot+ankle*Math.tan(reach)
      const roll=Math.min(maxRoll,(bottom-rollStart)/lever)*compression
      const shift=ankle*Math.sin(roll)+pivot*(1-Math.cos(roll))
      const swing=Math.min(reach,shift/drop)
      thigh.rotation.x-=forward*swing
      thigh.rotation.z-=side/reach*swing
      boot.rotation.x+=forward*(swing+roll)
      boot.rotation.z=-thigh.rotation.z
      bottom=clearance()
    }
    shoe.userData.fitShaft(boot)
    const m=matrix.elements
    const correction=T.MathUtils.clamp(Math.max(-bottom,-bottom*compression),-12,12)
    shoe.position.set(m[1],m[5],m[9]).multiplyScalar(correction)
  }
}

// A relaxed running hand closes at the middle and distal knuckles as
// well as the base. The original mesh stays intact for every prop grip.
function looseFist({pad,length,columns},sign){
  const geo=pad.geometry,bent=geo.clone()
  const pos=bent.attributes.position,ring=columns
  const knuckle=length*.47,tip=length*.8
  const mid=1.14,end=1.83
  function point(d,x,z){
    const a=Math.min(d,knuckle),b=Math.max(0,Math.min(d,tip)-a),c=Math.max(0,d-tip)
    const angle=mid*T.MathUtils.smoothstep(d,knuckle-6,knuckle+5)+
      (end-mid)*T.MathUtils.smoothstep(d,tip-5,tip+4)
    return new T.Vector3(x*Math.cos(angle)-sign*(b*Math.sin(mid)+c*Math.sin(end)),
      -a-b*Math.cos(mid)-c*Math.cos(end)-sign*x*Math.sin(angle),z)
  }
  // Use each section's own pre-bend centre so neither hand shears.
  for(let i=0;i<pos.count;i+=ring){
    const centre=pos.getX(i)
    for(let j=i;j<i+ring;j++){
      const v=point(-pos.getY(j),pos.getX(j)-centre,pos.getZ(j))
      pos.setXYZ(j,v.x,v.y,v.z)
    }
  }
  bent.computeVertexNormals()
  geo.morphAttributes.position=[pos]
  geo.morphAttributes.normal=[bent.attributes.normal]
  pad.updateMorphTargets()
  return weight=>{
    pad.morphTargetInfluences[0]=weight
    pad.userData.fitNail()
  }
}

export function sleeves(limb,id,{cut}){
  const {arm,elbow,hand,sign:s,fingers}=limb
  const rolled=id==='zhou'
  const upper=joint(arm)
  upper.scale.x=upper.scale.z=id==='gu'?1.04:id==='mom'?.86:rolled?.88:.94
  const top=cut(upper,'arm',[[-192,40,44,0,20*s],[-180,49,54,0,20*s],[-168,50,55,0,19*s,4,4],[-154,47,52,0,18*s,5,-2],
    [-146,49,54,0,18*s,6,6],[-133,45,53,0,14*s,-4,-6],[-118,44,47,0,13*s],[-74,47,56,0,8*s],
    [-38,51,60,0,4*s],[-15,52,59,0,0],[7,49,53,0,-5*s],[22,40,42,0,-17*s],[30,27,33,0,-24*s],[33,15,18,0,-31*s]],s,.044)
  const skin=paint(id==='gu'?0xb87351:0xd58b60)
  let lower
  const daily=hand.parent===elbow
  if(rolled&&daily){
    // Separate the bony wrist from the flexor mass under the rolled cuff.
    lower=cut(elbow,'sleeve',[[-193,15,20,9,7*s],[-183,17,22,8,7*s,2,2*s],
      [-172,16,21,8,6*s],[-150,19,24,8,5*s],[-119,24,29,7,4*s],
      [-91,30,34,5,3*s,3,-2*s],[-64,34,39,3,2*s],[-43,35,39,1,s],
      [-17,32,36,-1],[4,31,35,-2],[19,27,29],[32,14,14]],s,.008)
  }else if(rolled){
    lower=cut(elbow,'sleeve',[[-193,20,25,9,7*s],[-171,22,27,7,6*s],[-105,30,35,3,5*s],[-57,35,42,2],[-17,35,42],
      [4,33,39],[19,28,28],[32,14,14]],s,.01)
  }else{
    lower=cut(elbow,'sleeve',[[-180,33,38,4,5*s],[-166,39,42,4,6*s],[-146,42,43,4,5*s,4,-3],
      [-111,37,43,0,5*s],[-54,42,47],[-41,45,50,0,0,-3,3],[-22,43,45,0,0,6,-6],
      [0,45,46],[26,36,42],[35,20,22]],s,.049)
    form(elbow,skin,[[-194,18,22,8,7*s],[-185,22,28,7,6*s],[-158,23,29,7,5*s]])
  }
  if(daily&&!rolled)lower.scale.x=lower.scale.z=id==='gu'?.97:id==='mom'?.84:.91
  if(daily&&!rolled)limb.sleeve={top,lower}
  const palm=form(hand,skin,[[-55,10,26],[-47,15,30],[-36,18,32],[-20,19,29],[-8,19,25],[6,18,22],[19,17,20]])
  const digits=[]
  const nail=id==='gu'?0xb77965:rolled?0xd3957c:id==='dad'?0xbf806d:0xc58a76
  for(let i=0;i<5;i++){
    const finger=joint(hand,0,-42,21-i*14)
    const length=[46,52,49,40,36][i]
    const columns=rolled?10:16
    const pad=form(finger,skin,digitRows(length,i,s,rolled),0,columns)
    const plate=nailBed(pad,s,length,i,nail,columns)
    digits.push({pad,plate,length,columns})
    fingers.push(finger)
  }
  const thumb=joint(hand,-s*9,-12,18)
  thumb.rotation.z=-s*.34;thumb.rotation.x=-.47
  const thumbRows=[[-46,2.5],[-44.5,5.5],[-41,8.1],[-37,8.55],[-31,8.25],[-25,8.9],
    [-22,9.1],[-18,11.6],[-8,12.6],[0,13],[8,7]]
  const thenar=form(thumb,skin,thumbRows,0,rolled?12:20)
  nailBed(thenar,s,46,-1,nail,rolled?12:20)
  const parts={palm,digits,thumb,thenar,top,lower,cuff:elbow.children.filter(node=>node.isMesh)}
  if(!daily)return parts
  contactSkin(id,parts)
  const curl=digits.map(digit=>looseFist(digit,s))
  let folded=false
  limb.relaxHand=weight=>{
    if(!weight&&!folded)return
    folded=weight>0
    palm.scale.set(1+.14*weight,1+.09*weight,1+.095*weight)
    thumb.rotation.z=-s*(.34+.33*weight)
    thumb.rotation.x=-.47+.7*weight
    for(const [i,apply] of curl.entries())apply(weight*(.88+.03*i))
  }
  return parts
}
