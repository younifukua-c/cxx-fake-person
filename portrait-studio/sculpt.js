import * as T from '/three/three.module.js'
import {handControls} from './hands.js'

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
export function sculptFace(face,eyes,v,shape){
 function socket(x,y,z,s){
   const dx=Math.abs(x)-33
   return [x+s*(v.spacing*5-v.female*1.58+dx*v.eyeSpan*.155),
    y+v.eyeHeight*6+v.tilt*dx*.18+s*v.eyeBias*2.8,z-v.depth*4]
 }
 deform(eyes,(p,i,x,y,z)=>p.setXYZ(i,...socket(x,y,z,Math.sign(x))))
 const warp=offset=>(p,i,x,y,z)=>{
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
   const browY=y-99+.009*(u-39)**2-s
   const eyebrow=bell(browY/10)*mask*ramp(u,0,12)*(1-ramp(u,51,69))
   const ear=ramp(u,73,87)*bell((z+31)/34)*ramp(y,7,26)*(1-ramp(y,88,101))
   const point=bell((z+40)/12,(y-84)/11)*ramp(u,80,94)
   const lobe=bell((y-31)/13)*ear
   const cheekLift=bell((y-49)/25,(u-43)/21)*mask
   const [xx,yy,zz]=socket(x,y,z,s)
   let a=xx,b=yy
   a=x+(a-x)*inner+x*(v.width*.102*front*(1-neck)+v.neck*.165*neck+
       v.temple*.072*temple+v.jaw*.16*jaw+v.wing*.32*nose+v.mouth*.34*mouth)
     +s*(v.cheek*3.6*cheek-v.hollow*5*bell((u-52)/16,(y-21)/21)*mask)
   b=y+(b-y)*inner+v.length*.088*(y-82)*(1-neck)*front+v.skull*16*skull+
     v.brow*7*brow+v.eyeOpen*eyelid*(y-80)*.52-v.noseLength*6*nose+
     (v.mouthY*5+v.corners*9*bell((u-23)/10)+v.lip*.52*(y-6))*mouth-v.chin*8*chin
   let c=z+(zz-z)*inner+v.browDepth*5*brow+v.bags*3.7*bell((u-34)/17,(y-65)/8)*mask+
     v.cheek*5*cheek-v.hollow*6*bell((u-48)/17,(y-21)/17)*mask+
     v.bridge*7.3*bell(x/12,(y-65)/22)*mask+v.nose*9*tip+v.chinOut*7*chin+
     v.lip*2*mouth
   // Move the root, the pigmented skin underneath and the actual eyebrow
   // together. The bridge stays on the median plane even at minimum gap.
   a+=s*9*v.browGap*eyebrow*(1-ramp(u,16,42))
   b+=eyebrow*(v.browArc*6*bell((u-36)/12)+v.browTail*8*ramp(u,29,52)+v.browSize*.56*browY)
   const dx=u-33,dy=y-80,upper=ramp(dy,-1,2)
   const edge=bell((Math.abs(dx)-14)/6,dy/6)*mask
   const outer=dx>0
   const tipShape=outer?v.outerTip:v.innerTip
   const reach=outer?v.outerReach+s*.46*v.eyeLengthBias:v.innerReach
   const wing=bell((Math.abs(dx)-15)/8.6,dy/10)*mask
   const tail=bell((Math.abs(dx)-15)/4.9,dy/6.9)*mask
   const opening=outer?v.outerAperture:v.innerAperture
   // Spread the pull into the surrounding canthus while keeping the tear
   // duct and outer corner clear of the iris. Pinching tapers the lid edges.
   a+=s*Math.sign(dx)*(edge*tipShape*2.3+wing*reach*4.35)
   b+=tail*(outer?v.outerHook:v.innerHook)*3.15+edge*dy*opening*.52+
      (outer?wing*s*v.eyeSlantBias*2.75:0)
   c+=mask*bell(dx/15)*(-2.7*v.lidFold*bell((dy-8.2)/2.9)+2.4*v.lowerRoll*bell((dy+7)/3.1))
   b+=edge*(dx<0?3.4*v.innerEye:0)-edge*dy*.36*tipShape+
     eyelid*(v.eyeArc*(dx*dx/32-1.5)+(upper*v.lidTop-(1-upper)*v.lidBase)*2.7+
       v.lidPeak*dx*dy*.043)
   a+=v.chinWidth*x*.22*chin+v.asym*7*chin
   b+=v.cheekY*7*cheekLift+v.jawY*9*jaw
   c+=v.forehead*8*bell((y-134)/32,x/57)*mask-v.occiput*13*bell((y-93)/80)*(1-ramp(z,-102,-34))+
     v.mid*6*bell((u-26)/24,(y-34)/25)*mask-v.chinCleft*3.3*chin*bell(x/5)
   const peak=bell((u-7)/5,(y-10)/5)*mask
   const corner=bell((u-25)/8,(y-6)/8)*mask
   const lipEdge=bell((y-6)/7)*mask*(1-ramp(u,25,34))
   const lipWing=bell((u-19)/8.5,(y-6)/8)*mask
   const sideStretch=bell((u-27)/12,(y-6)/11)*mask
   a+=s*sideStretch*(v.cornerReach*6.5+s*v.cornerLengthBias*3.8)
   b+=v.cornerHook*4.1*bell((u-27)/5.2,(y-6)/6.8)*mask+
     (y-6)*v.flank*.57*lipWing-v.smileWidth*3.1*lipWing+v.lipSlope*x*.156*lipEdge
   c+=v.cornerDepth*4.6*corner+mask*bell(u/20)*(
     v.upperRim*3.5*bell((y-10)/3.3)+v.lowerRim*3.8*bell((y-1)/3.8))+
     v.lipNotch*3*mask*bell(x/5,(y-8.7)/3)
   a+=x*(v.bridgeWidth*.23*bell(x/13,(y-60)/22)*mask+v.tipWidth*.34*tip)+
     v.noseShift*5*tip+s*(v.mouthTaper*4*corner+v.bowSpan*3.3*peak)
   b+=v.noseTilt*5*tip+v.nostril*4*bell((u-16)/7,(y-32)/9)*mask+
     (y-6)*mouth*.51*(y>6?v.upper:v.lower)+v.bow*2.8*peak+s*v.smirk*4.6*corner+
     v.smileArc*lipEdge*(7*(u/27)**2-2.1)-v.mouthTaper*(y-6)*.36*corner+
     v.lipArc*lipEdge*3.5*bell(x/11)
   c+=v.pout*5*mouth-v.philtrum*2.3*bell(x/4.5,(y-19)/8)*mask
   const fold=u-35+.44*y+.008*(y-12)**2
   c-=(v.fold+.46*v.years+.29*v.wear-.45*v.female)*(2.45*bell(fold/3.2)-1.75*bell((fold-6)/5.5))*bell((y-15)/(17+6*v.foldLength))*mask
   a+=s*(ear*(v.earFlare*10+v.earSize*(u-78)*.19+v.earRim*4*ramp(u,83,95))+point*7*v.earTip+lobe*4*v.lobeWidth)
   b+=ear*(v.earY*9+v.earSize*(y-58)*.21+s*v.earBias*4)+point*v.earTip*16-lobe*v.lobe*8
   c+=ear*(v.earZ*8+v.earTilt*.24*(y-57)+v.earSize*(z+30)*.18)-point*5*v.earTip
   p.setXYZ(i,a+offset[i*3]*v.female,b+offset[i*3+1]*v.female,c+offset[i*3+2]*v.female)
 }
 deform(face,warp(shape.shift))
 deform(face.children.find(c=>c.isLineSegments),warp(shape.stubble))
}

export function bodyControls(pelvis,spine,neck,head,assets){
 const arms=spine.children.filter(c=>c.children.some(elbow=>elbow.children.some(hand=>hand.userData.part==='hand')))
 const legs=pelvis.children.filter(c=>c.children.some(shin=>shin.children.some(boot=>boot.userData.part==='shoe')))
 if(arms.length!==2||legs.length!==2)throw Error('基础模型四肢绑定不匹配')
 const armOrigin=arms.map(arm=>arm.position.clone())
 const hands=arms.map(arm=>handControls(arm.children[0].children[0],assets))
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
 const apply=(v,parts)=>{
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
     const elbow=arm.children[0]
     elbow.scale.set(1+v.forearm*.13,1,1+v.forearm*.13)
     hands[i].set(v,parts)
   }
   for(const [i,leg] of legs.entries()){
     const rest=legOrigin[i]
     leg.position.x=rest.x+Math.sign(rest.x)*(v.stance*15+v.hip*6)
     leg.position.y=v.legs*60
     leg.scale.set(1+.155*v.legWidth,1+v.legs*60/555,1+.155*v.legWidth)
     const boot=leg.children[0].children[0]
     boot.scale.copy(rest.foot).multiplyScalar(1+.15*v.foot)
     boot.scale.x*=1+.14*v.footWidth
     for(const node of [leg,leg.children[0]])for(const cloth of node.children){
       if(!cloth.isMesh||cloth.geometry.attributes.position.count<180)continue
       deform(cloth,(p,j,x,y,z)=>{
         const h=node===leg?y:y-279
         const girth=1+.165*v.thigh*bell((h+118)/115)+.16*v.calf*bell((h+382)/75)+.16*v.ankle*bell((h+501)/49)
         p.setXYZ(j,x*girth,y,z*girth-v.seat*14*(1-ramp(z,-73,0))*bell((h+15)/71))
       })
     }
   }
   for(const obj of body)deform(obj,(p,i,x,y,z)=>{
     const shoulder=ramp(y,219,327)*ramp(Math.abs(x),40,136)
     const belt=bell((y-84)/95),hip=1-ramp(y,-40,65)
     const waist=1+.13*v.waist*belt+.12*v.hip*hip
     const front=ramp(z,0,68),rear=1-ramp(z,-64,0)
     const dx=Math.abs(x)-53-18*v.bustSpan,dy=y-222-v.bustY*35
     const swell=(29*v.bust+7*v.pec)*bell(dx/(53+12*v.pec),dy/67)
     const lift=v.bustY*13*bell(dx/52,(y-218)/61)
     const flare=front*(swell+v.belly*25*bell(x/88,(y-91)/74))-
        rear*(v.back*19*bell((y-226)/98)+v.seat*16*hip)
     const contour=front*bell((y-222)/64)*ramp(Math.abs(x),8,65)
     p.setXYZ(i,x*(waist+shoulder*.16*v.shoulders)+Math.sign(x)*contour*(6*v.bustSpan+11*v.pec),
       y-shoulder*13*v.slope+front*lift,z*waist+flare)
   })
 }
 return {apply,pose:()=>hands.forEach(hand=>hand.pose()),hand:arms[0].children[0].children[0]}
}
