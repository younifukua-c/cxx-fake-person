import * as T from '/three/three.module.js'
export {dairyPen} from '../core/livestock.js'

const smooth=T.MathUtils.smoothstep
const bell=(x,centre,width)=>Math.exp(-(((x-centre)/width)**2))
// 7 cm stagger in front and 9 cm behind, with opposite legs leading.
// Counter-rotate the fetlocks so the soles remain flat.
const stance={upperarm_L:.0603,forearm_L:.0265,front_hoof_L:-.0868,
  upperarm_R:-.0327,forearm_R:-.0625,front_hoof_R:.0952,
  thigh_L:-.0275,hind_cannon_L:-.1562,hind_hoof_L:.1837,
  thigh_R:.0666,hind_cannon_R:.0447,hind_hoof_R:-.1113}
// Vertical in the local coordinates of each joint in the raised pose.
const look={
  neck:[new T.Vector3(0,.66,.75).normalize(),.36],
  neck1:[new T.Vector3(0,.84,.54).normalize(),.30],
  head:[new T.Vector3(0,-.72,.694).normalize(),.34]
}

function shapeCow(mesh){
  const {geometry,skeleton}=mesh
  const index=skeleton.bones.findIndex(bone=>bone.name==='head')
  if(index<0)return
  const local=skeleton.boneInverses[index].clone().multiply(mesh.bindMatrix)
  const rest=local.clone().invert()
  // This asset stores its uniform mesh packing in the inverse binds.
  // Recover metres before rounding the two high points of the pelvis.
  const body=skeleton.bones[index].matrixWorld.clone().multiply(local)
  const packed=body.clone().invert()
  const {position,skinIndex,skinWeight}=geometry.attributes
  const color=new T.BufferAttribute(new Float32Array(position.count*3).fill(1),3)
  const mask=skeleton.bones.map(bone=>['head','jaw','ear_L','ear_R'].includes(bone.name))
  const torso=skeleton.bones.map(bone=>['hips','spine','spine1'].includes(bone.name))
  const changed=new Uint8Array(position.count)
  const p=new T.Vector3()
  for(let i=0;i<position.count;i++){
    let weight=0
    for(let j=0;j<4;j++)if(mask[skinIndex.getComponent(i,j)])weight+=skinWeight.getComponent(i,j)
    if(!weight){
      p.fromBufferAttribute(position,i).applyMatrix4(body)
      if(p.z<-.2&&p.z>-.82&&p.y>1.06){
        // Blend the pinched ridge into an oval cross-section of the rump.
        const r=Math.hypot(p.x/.35,(p.y-1.12)/.369)
        const hip=smooth(p.y,1.12,1.28)*smooth(Math.abs(p.x),.04,.19)*bell(p.z,-.49,.211)
        const scale=1+hip*(1/Math.max(r,.88)-1)
        p.y=1.12+(p.y-1.12)*scale
        p.x*=scale
      }else if(p.y<1.06&&p.z<.56&&p.z>-.76){
        // Deep flank and full udder, tapering to zero at the hind legs.
        let trunk=0
        for(let j=0;j<4;j++){
          if(torso[skinIndex.getComponent(i,j)])trunk+=skinWeight.getComponent(i,j)
        }
        if(!trunk)continue
        const underside=trunk*(1-smooth(p.y,.56,1.06))
        const belly=bell(p.z,.02,.285)
        const udder=bell(p.z,-.414,.237)*(1-smooth(Math.abs(p.x),.09,.22))
        p.y-=underside*(.057*belly+.102*udder)
        p.x*=1+underside*(.058*belly+.123*udder)
      }else continue
      changed[i]=1
      p.applyMatrix4(packed)
      position.setXYZ(i,p.x,p.y,p.z)
      continue
    }
    // In the skull rest frame Y runs down the face and Z out through
    // the white blaze. Keep the original jaw and ear weights.
    const {x,y,z}=p.fromBufferAttribute(position,i).applyMatrix4(local)
    const cheek=bell(y,.24,.13),bridge=bell(y,.372,.047)
    const nose=smooth(y,.32,.47)
    // Keep the broad forehead, taper into the bridge and leave the muzzle
    // about a quarter of the ear span. Compress both lips around their centre.
    const face=1-smooth(Math.abs(x),.13,.234)
    p.x+=weight*x*face*(.105+.13*cheek+.38*bridge-.22*nose)
    p.y-=weight*(.046*smooth(y,.19,.51)+.17*nose*(y-.46))
    p.z+=weight*face*((z+.054)*(.12+.06*bridge-.32*nose)-.016*cheek+.015*(1-nose))
    const eye=bell(y,.148,.025)*bell(z,-.018,.024)*smooth(Math.abs(x),.092,.117)
    const tag=smooth(Math.abs(x),.148,.165)*smooth(y,.052,.076)
    color.setXYZ(i,1+eye*2.2+nose*.65+tag*.95,1+eye*1.48+nose*.34+tag*.8,1+eye*1.06+nose*.27)
    changed[i]=1
    p.applyMatrix4(rest)
    position.setXYZ(i,p.x,p.y,p.z)
  }
  position.needsUpdate=true
  geometry.setAttribute('color',color)
  mesh.material.vertexColors=true
  const previous=geometry.attributes.normal.clone()
  geometry.computeVertexNormals()
  // The original shading is continuous across the UV seams on the coat.
  const normal=geometry.attributes.normal
  for(let i=0;i<position.count;i++)if(!changed[i])normal.copyAt(i,previous,i)
  geometry.computeBoundingBox()
  geometry.computeBoundingSphere()
}

// Bake corrections into the two pen clips once. The mixer can then blend
// normally, including the original chewing, ear flicks and sideways looks.
function pose(clip,eating){
  const pitch=eating?{neck:-.39,neck1:-.18,head:.665,ear_L:.18,ear_R:.15}:
    {neck:.57,neck1:.015,head:-.227,ear_L:.28,ear_R:.16}
  const q=new T.Quaternion(),turn=new T.Quaternion()
  const x=new T.Vector3(1,0,0)
  const glance=new T.Quaternion()
  const tracks=[]
  for(const original of clip.tracks){
    const [name,property]=original.name.split('.')
    // The supplied ground-grazing take buckles both front legs. Reach
    // the raised hay with the neck while keeping the standing leg rig.
    if(eating&&!['neck','neck1','head','ear_L','ear_R','jaw','tail'].includes(name))continue
    // Let the lower neck reach forward from the brisket as the head dips.
    if(eating&&name==='neck'&&property==='position'){
      const reach=original.clone()
      for(let i=0;i<reach.values.length;i+=3){
        reach.values[i+1]+=.098
        reach.values[i+2]-=.015
      }
      tracks.push(reach)
      continue
    }
    if(!pitch[name]&&!stance[name]||property!=='quaternion'){
      tracks.push(original)
      continue
    }
    const track=original.clone(),values=track.values
    turn.setFromAxisAngle(x,stance[name]??pitch[name])
    for(let i=0;i<values.length;i+=4){
      q.fromArray(values,i).multiply(turn)
      if(look[name]&&!eating){
        const [up,fraction]=look[name]
        const phase=2*Math.PI*track.times[i/4]/clip.duration
        q.multiply(glance.setFromAxisAngle(up,fraction*(.47+.155*Math.cos(phase))))
      }
      q.normalize().toArray(values,i)
    }
    tracks.push(track)
  }
  return new T.AnimationClip(clip.name,clip.duration,tracks)
}

export function dairyCow(scene,clips){
  scene.updateMatrixWorld(true)
  scene.traverse(node=>{if(node.isSkinnedMesh)shapeCow(node)})
  for(const [name,angle] of Object.entries(stance))scene.getObjectByName(name).rotateX(angle)
  const mixer=new T.AnimationMixer(scene)
  const play=name=>mixer.clipAction(pose(T.AnimationClip.findByName(clips,name),name==='graze')).play()
  const idle=play('idle'),graze=play('graze').setEffectiveWeight(0)
  const stride=play('walk').setEffectiveWeight(0)
  let last
  return (t,bend,walk=0,waterY)=>{
    const phase=t%17
    // The model viewer retains its preview cycle. In the estate the meal
    // sets the pose, including zero weight when the trough is empty.
    const amount=bend??(smooth(phase,2.2,4.3)*(1-smooth(phase,10.8,13)))
    // The rig raises its muzzle by about 110 units across the two clips.
    const flex=amount*(1-(waterY==null?0:Math.max(0,waterY-21.6)/110))
    idle.setEffectiveWeight((1-flex)*(1-walk))
    graze.setEffectiveWeight(flex)
    stride.setEffectiveWeight(walk*(1-flex))
    mixer.update(T.MathUtils.clamp(t-(last??t),0,.12))
    last=t
  }
}
