import * as T from '/three/three.module.js'
import {form,oval,panel,paint,seam,joint} from './sculpt.js'

const leather=paint(0x45271a,1),strap=paint(0x322118,1),brass=paint(0xc89048,2)
const lining=0x392820,welt=0x251a16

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
  coat.scale.x=traveler?1.13:mother?.95:1.02
  const hem=traveler?-92:mother?-145:keeper?11:-55
  const flare=mother?174:keeper?123:140
  const depth=mother?142:keeper?94:120
  const tunic=cut(coat,'body',[
    [hem,flare-3,depth-1],[hem+8,flare,depth],[hem+15,flare-3,depth-3],
    [35,keeper?122:135,keeper?93:109],[58,120,96],[74,127,103,-2,0,4,6],
    [89,122,98,-2,0,6,-7],[110,129,101,-4,0,-6,8],[162,123,93,-4],[215,130,101],
    [268,138,104],[312,147,90,-6],[335,144,81,-4],[350,119,74,-2],[364,86,67],
    [375,74,63,-5],[393,65,59,-11],[396,49,51,-10]
  ],0,.029)
  // The nape widens into the trapezius, while the front stays inside
  // the collar when the head looks over a shoulder.
  const throat=traveler?0x965737:mother?0xb97957:keeper?0xb5704b:0x9d6044
  form(spine,throat,[[344,59,48,-10],[376,48,44,-8],[397,40,40,-3],
    [419,37,40,1],[449,42,43,4],[462,45,44,5]],.018)
  if(amber){
    const harness=joint(spine)
    harness.userData.part='pack'
    pack(harness,cut)
  }
  if(traveler&&!amber){
    const bag=joint(spine,112,18,-94)
    bag.userData.part='pack'
    bag.rotation.y=2.54
    pouch(bag,0,0,0,0,114,121)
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
  const longSkirt=T.MathUtils.smoothstep(-hem,85,145)
  const local=new T.Matrix4(),v=new T.Vector3()
  const legs=[0,1].map(()=>({into:new T.Matrix4(),out:new T.Matrix4()}))
  return (limbs,lean)=>{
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
      const side=x>0?1:0,thigh=limbs[side].thigh
      // Cloth hanging below the belt follows the pelvis. Only the upper
      // panel travels with the chest when the wearer leans over the counter.
      const gravity=lean*longSkirt*(1-T.MathUtils.smoothstep(y,-105,94))
      const bend=Math.max(-.76,Math.min(1.95,lean-gravity-thigh.rotation.x))
      const lift=Math.max(0,Math.min(1,bend/.95))
      const pivot=35+lift*82
      const reach=Math.max(0,pivot-y)
      const front=Math.min(1,Math.max(0,(Math.sign(bend)*z+15)/83))
      const follow=front*front*(3-2*front)
      const loosen=1+lift*Math.max(0,1-y/145)*.095*(1-follow)
      const sweep=reach*follow*(1-.66*lift)
      v.set(x*loosen+thigh.rotation.z*sweep,
        y+follow*reach-sweep*Math.cos(bend),z+sweep*Math.sin(bend))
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
    pos.needsUpdate=true
    tunic.geometry.computeVertexNormals()
  }
}

export function legClothes(limb,{cut}){
  const {thigh,shin,boot,sign:s}=limb
  cut(thigh,'thigh',[[-317,34,44],[-299,51,59],[-278,55,65],[-263,60,61,0,0,-5,6],
    [-243,56,60,1,0,9,-6],[-215,55,57],[-154,60,71],[-112,64,74],[-67,66,80],[-21,67,82],[39,58,70],[61,42,53]],s,.051)
  cut(shin,'calf',[[-219,39,45],[-187,48,52],[-172,57,52,2,0,3,3],[-156,51,49,-4,0,5,-7],
    [-126,53,53,-6],[-87,50,58,-6],[-57,52,53,-2,0,-5,9],[-46,58,57,0,0,4,3],[-25,53,51],[7,53,57],[25,44,47]],s,.062)
  const sole=form(boot,welt,[[-108,50,88,39],[-104,56,98,41],[-87,56,98,41],[-84,51,97,42]],.016)
  form(boot,leather,[[-88,56,99,41],[-81,55,98,42],[-79,52,94,42]])
  cut(boot,'boot',[[-84,54,97,42],[-62,55,94,40],[-49,53,89,34],[-38,52,82,32],[-22,48,68,22],
    [6,46,53],[61,48,55],[85,53,58],[96,50,55],[101,47,51]],s,.017)
  return sole
}

// The gait solver plants the ankle. Account for the actual heel, toe and
// tilted sole at that ankle without changing a step or a contact socket.
export function miniatureLeg(limb,outfit){
  const {thigh,shin,boot}=limb
  const shoe=joint(boot)
  const outsole=legClothes({...limb,boot:shoe},outfit)
  outsole.name='outsole'
  const sole=outsole.geometry.attributes.position
  const matrix=new T.Matrix4()
  return lift=>{
    thigh.updateMatrix();shin.updateMatrix();boot.updateMatrix()
    matrix.copy(thigh.parent.matrix).multiply(thigh.matrix).multiply(shin.matrix).multiply(boot.matrix)
    const m=matrix.elements
    let bottom=Infinity
    for(let i=0;i<sole.count;i++){
      bottom=Math.min(bottom,m[1]*sole.getX(i)+m[5]*sole.getY(i)+m[9]*sole.getZ(i)+m[13])
    }
    const compression=1-T.MathUtils.smoothstep(lift,0,18)
    const correction=T.MathUtils.clamp(Math.max(-bottom,-bottom*compression),-12,12)
    shoe.position.set(m[1],m[5],m[9]).multiplyScalar(correction)
  }
}

export function sleeves(limb,id,{cut}){
  const {arm,elbow,hand,sign:s,fingers}=limb
  const rolled=id==='zhou'
  const upper=joint(arm)
  upper.scale.x=upper.scale.z=id==='gu'?1.14:id==='mom'?.91:1
  cut(upper,'arm',[[-192,40,44,0,20*s],[-180,49,54,0,20*s],[-168,50,55,0,19*s,4,4],[-154,47,52,0,18*s,5,-2],
    [-146,49,54,0,18*s,6,6],[-133,45,53,0,14*s,-4,-6],[-118,44,47,0,13*s],[-74,47,56,0,8*s],
    [-38,51,60,0,4*s],[-15,52,59,0,0],[7,49,53,0,-5*s],[22,40,42,0,-17*s],[30,27,33,0,-24*s],[33,15,18,0,-31*s]],s,.044)
  const skin=paint(id==='gu'?0xb87351:0xd58b60)
  if(rolled){
    cut(elbow,'sleeve',[[-193,20,25,9,7*s],[-171,22,27,7,6*s],[-105,30,35,3,5*s],[-57,35,42,2],[-17,35,42],
      [4,33,39],[19,28,28],[32,14,14]],s,.01)
  }else{
    cut(elbow,'sleeve',[[-180,33,38,4,5*s],[-166,39,42,4,6*s],[-146,42,43,4,5*s,4,-3],
      [-111,37,43,0,5*s],[-54,42,47],[-41,45,50,0,0,-3,3],[-22,43,45,0,0,6,-6],
      [0,45,46],[26,36,42],[35,20,22]],s,.049)
    form(elbow,skin,[[-194,18,22,8,7*s],[-185,22,28,7,6*s],[-158,23,29,7,5*s]])
  }
  const palm=form(hand,skin,[[-55,10,26],[-47,15,30],[-36,18,32],[-20,19,29],[-8,19,25],[6,18,22],[19,17,20]])
  const digits=[]
  const nail=paint(id==='gu'?0xd69370:0xe5a279)
  for(let i=0;i<5;i++){
    const finger=joint(hand,0,-42,21-i*14)
    const length=[46,52,49,40,36][i]
    const pad=form(finger,skin,[[-length,3,3,0,-s*13],[-length+5,6.5,6.1,0,-s*10],
      [-length*.60,6,6,0,-s*3],[-length*.52,7,6.5,0,-s*2],[-13,6.5,6.5],[0,8,7.5],[7,8,7.2]],0,10)
    const plate=oval(finger,nail,-s*3.4,10-length,0,1.25,5,4)
    plate.rotation.z=-.41*s
    digits.push({pad,plate,length})
    fingers.push(finger)
  }
  const thumb=joint(hand,-s*9,-12,18)
  thumb.rotation.z=-s*.34;thumb.rotation.x=-.47
  const thenar=form(thumb,skin,[[-46,5],[-41,9],[-24,9],[-18,12],[0,13],[8,7]],0,12)
  return {palm,digits,thenar,cuff:elbow.children.filter(node=>node.isMesh)}
}
