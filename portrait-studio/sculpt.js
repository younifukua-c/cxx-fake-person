import * as T from '/three/three.module.js'

const bell=(x,y=0)=>Math.exp(-(x*x+y*y))
const ramp=T.MathUtils.smoothstep
const snapshots=new WeakMap()
function deform(object,fn){
 const g=object.geometry,p=g.attributes.position
 if(!snapshots.has(g))snapshots.set(g,p.array.slice())
 const raw=snapshots.get(g)
 for(let j=0;j<raw.length;j+=3)fn(p,j/3,raw[j],raw[j+1],raw[j+2])
 p.needsUpdate=true
 if(object.isMesh)g.computeVertexNormals()
 g.computeBoundingSphere()
}

// The same warp binds lids, eyebrow roots and stubble to the portrait.
// Move both orbital globes together with their sockets.
export function sculptFace(face,eyes,v){
 function socket(x,y,z,s){
   return [x+s*v.spacing*5,y+v.eyeHeight*6+v.tilt*(Math.abs(x)-33)*.18,z]
 }
 deform(eyes,(p,i,x,y,z)=>p.setXYZ(i,...socket(x,y,z,Math.sign(x))))
 function warp(p,i,x,y,z){
   const s=Math.sign(x),u=Math.abs(x),mask=ramp(z,26,65)
   const orbit=bell((u-34)/25,(y-82)/19)*mask
   const inner=ramp(orbit,.08,.54)
   const skull=ramp(y,109,186)
   const temple=bell((y-103)/49)*ramp(u,45,76)
   const jaw=bell((y+1)/39)*ramp(u,18,50)
   const brow=bell((u-34)/23,(y-100)/9)*mask
   const cheek=bell((u-46)/19,(y-45)/16)*mask
   const mouth=bell(x/36,(y-6)/17)*mask
   const chin=bell(x/34,(y+29)/20)*mask
   const tip=bell(x/14,(y-36)/15)*mask
   const nose=bell(x/18,(y-46)/22)*mask
   const eyelid=bell((u-34)/17,(y-80)/8)*mask
   const front=1-inner
   const neck=1-ramp(y,-89,-27)
   let [a,b]=socket(x,y,z,s)
   a=x+(a-x)*inner+x*(v.width*.102*front*(1-neck)+v.neck*.165*neck+
       v.temple*.072*temple+v.jaw*.16*jaw+v.wing*.32*nose+v.mouth*.34*mouth)
     +s*(v.cheek*3.6*cheek-v.hollow*5*bell((u-52)/16,(y-21)/21)*mask)
   b=y+(b-y)*inner+v.length*.088*(y-82)*(1-neck)*front+v.skull*16*skull+
     v.brow*7*brow+v.eyeOpen*eyelid*(y-80)*.52-v.noseLength*6*nose+
     (v.mouthY*5+v.corners*9*bell((u-23)/10)+v.lip*.52*(y-6))*mouth-v.chin*8*chin
   const c=z+v.browDepth*5*brow+v.bags*3.7*bell((u-34)/17,(y-65)/8)*mask+
     v.cheek*5*cheek-v.hollow*6*bell((u-48)/17,(y-21)/17)*mask+
     v.bridge*7.3*bell(x/12,(y-65)/22)*mask+v.nose*9*tip+v.chinOut*7*chin+
     v.lip*2*mouth
   p.setXYZ(i,a,b,c)
 }
 deform(face,warp)
 deform(face.children.find(c=>c.isLineSegments),warp)
}

export function bodyControls(pelvis,spine,neck,head){
 const arms=spine.children.filter(c=>c.children.some(elbow=>elbow.children.some(hand=>hand.userData.part==='hand')))
 const legs=pelvis.children.filter(c=>c.children.some(shin=>shin.children.some(boot=>boot.userData.part==='shoe')))
 if(arms.length!==2||legs.length!==2)throw Error('基础模型四肢绑定不匹配')
 const armOrigin=arms.map(arm=>arm.position.clone())
 const legOrigin=legs.map(leg=>({x:leg.position.x,foot:leg.children[0].children[0].scale.clone()}))
 const body=[]
 spine.traverse(o=>{
   if(!o.geometry||o.parent===head)return
   for(let n=o.parent;n&&n!==spine;n=n.parent)if(n===neck||arms.includes(n))return
   if(o.geometry.attributes.position.count>200&&o.geometry.boundingSphere===null)o.geometry.computeBoundingSphere()
   if(o.geometry.boundingSphere?.radius>150&&o.position.lengthSq()===0)body.push(o)
 })
 const height=spine.position.y
 const origin=head.scale.x
 return v=>{
   const chest=1+v.chest*.165,wide=1+.118*v.body
   const rise=1+.089*v.torso
   spine.scale.set(wide,rise,chest)
   spine.position.y=height+v.legs*60
   neck.position.y=412+v.neckY*13
   head.scale.set(origin*(1+.125*v.head)/wide,origin*(1+.125*v.head)/rise,origin*(1+.125*v.head)/chest)
   for(const [i,arm] of arms.entries()){
     const rest=armOrigin[i]
     arm.position.set(rest.x+Math.sign(rest.x)*v.shoulders*20,rest.y-v.slope*13,rest.z)
     arm.scale.set(1+.137*v.armWidth,1+.114*v.arm,1+.137*v.armWidth)
     const hand=arm.children[0].children[0]
     hand.scale.setScalar(1+.14*v.hands)
   }
   for(const [i,leg] of legs.entries()){
     const rest=legOrigin[i]
     leg.position.x=rest.x+Math.sign(rest.x)*(v.stance*15+v.hip*6)
     leg.position.y=v.legs*60
     leg.scale.set(1+.155*v.legWidth,1+v.legs*60/555,1+.155*v.legWidth)
     leg.children[0].children[0].scale.copy(rest.foot).multiplyScalar(1+.15*v.foot)
   }
   for(const obj of body)deform(obj,(p,i,x,y,z)=>{
     const shoulder=ramp(y,219,327)*ramp(Math.abs(x),40,136)
     const belt=bell((y-84)/95),hip=1-ramp(y,-40,65)
     const waist=1+.13*v.waist*belt+.12*v.hip*hip
     p.setXYZ(i,x*(waist+shoulder*.16*v.shoulders),y-shoulder*13*v.slope,z*waist)
   })
 }
}
