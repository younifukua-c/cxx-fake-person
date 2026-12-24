import * as T from '/three/three.module.js'
import {handControls} from './hands.js'
import {fitHem,armClearance} from './arm-clearance.js'
import {armShape} from './arm-shape.js'
import {easeFor,tailorSleeve,elbowJoin} from './coat-cut.js'
import {throatRelief} from '/src/render/inspection-neck.js'
import {levelAnkle,fitBoot} from '/src/render/footwear.js'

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

// A stretched coat bridges the narrow transverse pleats around the waist.
// Interpolate along each column of the tailor's rings, preserving UVs,
// the collar, the hem and the editable front and rear profiles.
function relaxWaist(geometry,mass){
 const p=geometry.attributes.position,guide=geometry.attributes.tailoring
 let count=1
 while(count<guide.count&&guide.getZ(count)!==guide.getZ(0))count++
 if(count>=p.count||p.count%count)return
 const raw=p.array.slice()
 for(let i=count;i<p.count-count;i++){
   const y=p.getY(i)
   const t=ramp(y,-36,38)*(1-ramp(y,152,231))*ramp(mass,0,.8)*.82
   if(!t)continue
   const a=i-count,b=i+count
   const mix=T.MathUtils.inverseLerp(p.getY(a),p.getY(b),y)
   for(const k of [0,2]){
     const line=T.MathUtils.lerp(raw[3*a+k],raw[3*b+k],mix)
     p.array[i*3+k]=T.MathUtils.lerp(raw[i*3+k],line,t)
   }
 }
 geometry.computeVertexNormals()
 geometry.computeBoundingSphere()
}

// Eyebrows, lashes and whiskers sample this surface after each edit.
// Move both orbital globes together with their sockets.
export function sculptFace(face,eyes,v,shape){
 const relaxed=shape.blend(v)
 const lids=face.geometry.attributes.lidCorrection
 const track=Math.abs(v.boneOrbit)*shape.eyeSpacing[+(v.boneOrbit>0)]
 function socket(x,y,z,s){
   const dx=Math.abs(x)-33
   return [x+s*(v.spacing*5+dx*(v.eyeSpan*.155+.103*Math.max(0,v.eyeSpan)**2)),
    y+v.eyeHeight*6+v.tilt*dx*.18+s*v.eyeBias*2.8,z-v.depth*4]
 }
 deform(eyes,(p,i,x,y,z)=>{
   const [a,b,c]=socket(x,y,z,Math.sign(x))
   p.setXYZ(i,a+Math.sign(x)*track,b,c)
 })
 const warp=offset=>(p,i,x,y,z)=>{
   // Place each control on the blended anatomy, before local sculpting.
   x+=offset[i*3]*relaxed
   y+=offset[i*3+1]*relaxed
   z+=offset[i*3+2]*relaxed
   const s=Math.sign(x),u=Math.abs(x),mask=ramp(z,26,65)
   const orbit=bell((u-34)/25,(y-82)/19)*mask
   const inner=ramp(orbit,.08,.54)
   const skull=ramp(y,109,186)
   const temple=bell((y-103)/49)*ramp(u,45,76)
   const jaw=bell((y+1)/39)*ramp(u,18,50)
   const brow=bell((u-34)/23,(y-100)/9)*mask
   const cheek=bell((u-46)/19,(y-45)/16)*mask
   const mouth=bell(x/39,(y-6)/22)*mask
   const chin=bell(x/34,(y+29)/20)*mask
   const tip=bell(x/14,(y-36)/15)*mask
   const nose=bell(x/18,(y-46)/22)*mask
   const ala=bell((u-15)/10,(y-36)/12)*mask
   const eyelid=bell((u-34)/17,(y-81)/10.5)*mask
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
       v.temple*.072*temple+v.jaw*.16*jaw+v.wing*.29*ala+v.mouth*.34*mouth)
     +s*(v.cheek*3.6*cheek-v.hollow*5*bell((u-52)/16,(y-21)/21)*mask)
   b=y+(b-y)*inner+v.length*.088*(y-82)*(1-neck)*front+v.skull*16*skull+
     v.brow*7*brow-v.noseLength*6*nose+
     v.mouthY*5*mouth-v.chin*8*chin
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
   b+=tail*(outer?v.outerHook:v.innerHook)*3.15+
      (outer?wing*s*v.eyeSlantBias*2.75:0)
   // Work from the medial canthus and the line of the upper lid. The
   // skin fold gets its own arch and coverage, separate from eye tilt.
   const foldY=dy-9.5+.018*dx*dx-.07*dx
   const veil=bell((dx+14.7-.25*dy)/5.2,(dy-1.8)/7.1)*mask
   const lid=bell(dx/16)*mask
   const foldArc=bell(foldY/5.6)*lid
   const cover=ramp(-v.lidFold,.21,.94)
   const outerHood=bell((dx-14)/7,(dy-3.5)/7)*mask
   a+=s*(1.95*v.medialVeil*veil-1.45*v.outerPad*outerHood)
   const crease=foldArc*2.85*Math.tanh(v.creaseHeight+v.creaseFan*dx*.1)
   b+=crease+
     veil*(v.medialSlope*(dx+14)*.66-.88*v.medialVeil)-
     v.lowerSweep*dx*.21*lid*bell((dy+4)/4)-v.outerPad*outerHood*1.3
   c+=veil*2.35*v.medialVeil+outerHood*2.5*v.outerPad+
     v.upperPad*3.5*mask*bell(dx/20,(dy-14)/6)+
     lid*(v.lidVolume*1.8*bell((foldY+1)/4.3)-1.7*v.lidFold*bell(foldY/2.05)+
       2.4*v.lowerRoll*bell((dy+7)/3.1))
   // Fill the recessed strip of the source double lid on monolids. The
   // upper tarsus rolls over the crease but leaves the lash line in place.
   const strip=bell(foldY/3.1)*lid*cover
   c+=strip*(.96+Math.max(-1,Math.min(1,76.8-z-.022*dx*dx))*.54)
   b-=strip*1.1
   // The aperture changes around the eye centre, leaving both canthi
   // anchored. Remove its displacement on closure to keep the lids touching.
   const aperture=eyelid*(v.eyeOpen*(dy-1)*.57+(upper*v.lidTop-(1-upper)*v.lidBase)*2.4+
     v.lidPeak*dx*dy*.043)+edge*(dy-1)*(.48*opening-.36*tipShape)
   // +X is the sitter's left. Use rest coordinates for the side even
   // when the bridge or mouth is moved across the centre line.
   const upperSide=s>0?v.lidLiftLeft:v.lidLiftRight
   const lowerSide=s>0?v.lowerLidLeft:v.lowerLidRight
   const localLid=2.45*eyelid*(upper*upperSide+(1-upper)*lowerSide)*bell(dx/14)
   // The inspection pose already squints. Use the unblended lid row for
   // additional travel: a hooded eye can have a low opening even when its
   // upper rim is below the globe centre. Keep the canthi stationary.
   const row=y-offset[i*3+1]*relaxed
   const top=ramp(row,79.6,83.5)
   const gain=ramp(v.eyeOpen,.15,1)
   const fan=bell(dx/15.7,(row-82)/11.4)*mask
   const extra=fan*gain*(top*(2.15+1.6*Math.max(0,-v.orbitStudy))-.83*(1-top))
   const limit=3.85+(1.6+1.4*top)*gain
   const baseLift=limit*Math.tanh((aperture+localLid+extra)/limit)
   // Work on the lid rim in bind space. The relaxed scan can displace the
   // top row below the optical centre. A split based on the live Y value
   // would move both rims in the same direction on hooded eyes.
   const t=(u-34)/16
   const lidArch=Math.max(0,1-t*t)
   const margin=mask*lidArch*lidArch*bell((row-81)/12)
   const marginPeak=4.7*t*(top*v.upperPeakX-(1-top)*v.lowerPeakX)
   const spread=top*.62-(1-top)*.38
   const lidEdit=margin*(spread*(5.35*v.lidGap+1.7*Math.max(0,v.eyeOpen)**3)+
     top*3.65*v.upperMargin+(1-top)*2.95*v.lowerMargin+marginPeak)
   // Keep some travel in reserve beyond a preset. Bound simultaneous
   // opposing edits before one rim can go past the other.
   const closing=(top<.5?1:-1)*lidEdit>0
   const travel=closing?Math.max(.32,2.2+baseLift*(top<.5?-1:1)):4.2
   const lift=baseLift+travel*Math.tanh(lidEdit/travel)
   const socketRim=bell((Math.hypot(dx*.68,dy)-14.8)/5.8)*mask
   c-=socketRim*(v.socketHeight*2.6*bell(dx/13)+v.socketWidth*2.1*bell(dy/9))
   a+=s*v.socketWidth*dx*.13*socketRim
   b+=v.socketHeight*dy*.19*socketRim
   // Bind the inner corners to their original side and end the falloff
   // before the bridge, including on a blended or asymmetrical head.
   const innerY=s>0?v.innerEyeYLeft:v.innerEyeYRight
   b+=wing*ramp(Math.abs(dx),1,8)*(outer?3.75*v.outerEyeY:2.65*innerY*ramp(u,5,14))
   b+=3.15*outerHood*(s>0?v.cornerTiltLeft:v.cornerTiltRight)
   b+=4.8*eyebrow*bell((u-37)/12)*(s>0?v.peakLiftLeft:v.peakLiftRight)
   a+=s*6.1*eyebrow*(1-ramp(u,16,36))*(s>0?v.browStartLeft:v.browStartRight)
   b+=edge*(dx<0?3.4*v.innerEye:0)+eyelid*v.eyeArc*(dx*dx/32-1.5)+lift
   if(p===face.geometry.attributes.position)lids.setX(i,-lift-crease*.68)
   a+=v.chinWidth*x*.22*chin+v.asym*7*chin
   b+=v.cheekY*7*cheekLift+v.jawY*9*jaw
   c+=v.forehead*8*bell((y-134)/32,x/57)*mask-v.occiput*13*bell((y-93)/80)*(1-ramp(z,-102,-34))+
     v.mid*6*bell((u-26)/24,(y-34)/25)*mask-v.chinCleft*3.3*chin*bell(x/5)
   // Both lip edges travel along the same curved seam. Saturate the combined
   // expression rather than stacking a new displacement on every slider.
   const seam=6+.85*ramp(u,3,16)-(1+1.76*relaxed)*ramp(u,16,29)
   const dyLip=y-seam,topLip=ramp(dyLip,-1.8,1.8)
   const peak=bell((u-6.6)/5.6,(y-10)/5.7)*mask
   const corner=bell((u-25)/11,dyLip/12)*mask
   const lipEdge=bell(dyLip/10.6)*mask*(1-ramp(u,23,38))
   const lipWing=bell((u-19)/8.5,(y-6)/8)*mask
   const sideStretch=bell((u-27)/18,dyLip/17)*mask*ramp(u,0,20)
   const stretch=sideStretch*(v.cornerReach*5.7+s*v.cornerLengthBias*3.5)+v.mouthTaper*3*corner
   const sideMask=ramp(u,2,18)
   a+=s*7*Math.tanh((stretch+5.1*sideStretch*(s>0?v.lipLengthLeft:v.lipLengthRight))/7)
   const smile=ramp(u,2,30)*(1-ramp(u,30,51))*bell(dyLip/18)*mask
   const turn=(v.corners*5.3+s*v.smirk*3.6-.95+relaxed*2.5)*sideStretch+
     4.8*sideMask*corner*(s>0?v.lipTurnLeft:v.lipTurnRight)+
     v.cornerHook*2.6*bell((u-26)/9,dyLip/12)*mask-v.smileWidth*1.8*lipWing+
     v.smileArc*(4.95*smile-.36*mouth)+mouth*(v.lipSlope*x*.12+v.lipArc*2.65*bell(x/15))
   const full=v.lip*.42*mouth+.37*mouth*T.MathUtils.lerp(v.lower,v.upper,topLip)+
     v.flank*.42*lipWing-v.mouthTaper*.32*corner+
     .42*lipEdge*bell(x/12)*T.MathUtils.lerp(v.lowerCenter,v.upperCenter,topLip)
   const seal=bell(dyLip/3.6)*lipEdge
   const bead=bell(x/6.3,(y-9)/4.3)*mask
   b+=6.5*Math.tanh(turn/6.5)+dyLip*.56*Math.tanh((full-.47*v.lipSeal*seal-.18*relaxed*mouth)/.64)+
     v.seamWave*1.35*(bell((u-9)/5)-.78*bell(u/6))*lipEdge+
     v.bow*2.1*peak-v.bowValley*1.7*mask*bell(x/4.7,(y-12)/4.6)
   a+=x*.34*v.lipBeadWidth*bead
   c+=v.cornerDepth*3.4*corner+mask*bell(u/20)*(
     v.upperRim*2.4*bell((y-10)/3.9)+v.lowerRim*2.8*bell((y-1)/4.2))+
     v.lipNotch*2.2*bead-.95*seal*v.lipSeal+
     3.3*mask*bell(x/24)*(v.upperDepth*bell((y-12)/7)+v.lowerDepth*bell((y+.5)/7))+
     1.6*v.lowerLobes*mask*bell((y-1)/4)*(bell((u-8)/6)-.66*bell(x/4))-
     2.6*v.cornerDimple*bell((u-30)/5,(y-5)/5.6)*mask
   a+=x*(v.bridgeWidth*.23*bell(x/13,(y-60)/22)*mask+v.tipWidth*.34*tip)+
     v.noseShift*5*tip+Math.tanh(x/5)*v.bowSpan*2.8*peak
   b+=v.noseTilt*5*tip+v.nostril*4*bell((u-16)/7,(y-32)/9)*mask
   c+=v.pout*5*mouth-v.philtrum*2.3*bell(x/4.5,(y-19)/8)*mask
   const fold=u-35+.44*y+.008*(y-12)**2
   // Relaxing a crease must not turn it into a raised ridge. At the
   // commissure the cheek and lip share a broad, continuous support.
   const creaseTone=v.fold+(1-relaxed)*(.46*v.years+.29*v.wear-.45*v.female)
   c-=Math.max(-.74*(1-relaxed),creaseTone)*(2.2*bell(fold/4.4)-1.4*bell((fold-6)/7))*bell((y-15)/(18+6*v.foldLength))*mask
   c+=relaxed*2.2*bell((u-29)/13,(y-7)/14)*mask
   a+=s*(ear*(v.earFlare*10+v.earSize*(u-78)*.19+v.earRim*4*ramp(u,83,95))+point*7*v.earTip+lobe*4*v.lobeWidth)
   b+=ear*(v.earY*9+v.earSize*(y-58)*.21+s*v.earBias*4)+point*v.earTip*16-lobe*v.lobe*8
   c+=ear*(v.earZ*8+v.earTilt*.24*(y-57)+v.earSize*(z+30)*.18)-point*5*v.earTip
   // Contour and soft tissue follow the undeformed head, including brow
   // roots. Taper towards the neck so the moving collar stays attached.
   const arch=bell((u-64)/19,(y-48)/25)*ramp(z,-18,48)
   const apex=bell((u-48)/16,(y-54)/12)*ramp(z,22,58)
   const upperJaw=mask*bell((u-23)/12,(y-34)/14)
   b-=7.1*v.midLength*ramp(71-y,0,54)*ramp(y,-64,-14)*ramp(z,-7,62)
   c+=v.orbitalShelf*4.6*mask*bell((u-32)/18,(y-60)/9)-4.5*v.canineFossa*upperJaw+
     v.zygoPlane*mask*bell((y-48)/22)*(5*bell((u-28)/13)-3*bell((u-54)/13))
   const archSide=bell((y-54)/16,(z-29)/29)*ramp(u,48,72)
   const inset=bell((u-52)/14,(y-36)/12)*ramp(z,18,63)
   a+=s*(v.malarCenter*5.8*apex+v.archFlare*6.5*archSide-2.9*v.infraHollow*inset)
   b+=v.malarAngle*5.2*(archSide-.78*apex)+s*4.8*v.malarBalance*apex
   c+=v.malarFront*6.8*apex+v.archZ*7.7*archSide-4.7*v.infraHollow*inset+
      v.malarEdge*(3.8*bell((y-54-.26*(u-47))/6.3)*arch-1.75*inset)
   const pad=bell((u-39)/22,(y-49)/17)*mask
   const muscle=bell((u-64)/18,(y-13)/27)*bell((z-8)/49)
   const softJaw=bell((u-42)/18,(y+8)/18)*ramp(z,12,63)
   const cheekSide=bell((u-47)/26,(y-33)/31)*mask
   const lower=(1-ramp(y,-28,22))*ramp(y,-72,-26)*ramp(z,-42,46)
   a+=x*.094*bell((y-138)/31)*v.browWidth+s*(arch*6.5*v.malarSpan+
      muscle*6.4*v.masseter+softJaw*4.4*v.jowl)+cheekSide*4.8*v.cheekBias+lower*v.jawBias*6
   b-=v.cheekDrop*7*cheekSide+softJaw*v.jowl*5+lower*v.lowerThird*9
   c+=v.malarPad*5*pad+v.chinPad*5*chin+v.jawDepth*9*muscle-
      v.mentalCrease*3.4*mask*bell(x/20,(y+9)/5)+cheekSide*s*v.cheekBias*3
   const trough=bell((u-24)/15,(y-62+.46*(u-25))/4.3)*mask
   b+=eyebrow*(v.browPinch*6*bell((u-14)/11)+s*v.browBias*4.5)+
      mask*bell(dx/22,(dy+16)/9)*v.bagHeight*4
   c+=mask*(v.glabella*5.6*bell(x/13,(y-97)/13)+v.hood*3.8*bell(dx/19,(dy-10)/5))-3.6*trough*v.tearTrough
   const base=bell((u-16)/8,(y-32)/9)*mask
   const noseRoot=bell(x/11,(y-74)/13)*mask
   const alaPad=bell((u-15)/5.5,(y-37)/6)*mask
   const septal=bell(x/4.6,(y-32)/6.4)*mask
   a+=x*(.42*v.rootSpan*noseRoot+.36*v.septum*septal)+
     s*(v.alarBase*3.85*bell((u-18)/10,(y-31)/10)*mask+v.alarRoll*1.25*alaPad)
   b+=.51*v.nostrilTilt*(u-9.8)*mask*bell((u-10)/6.8,(y-33)/5.7)
   c+=v.rootDepth*5.1*noseRoot+v.dorsum*3.3*mask*bell((u-7)/4.7,(y-56)/13)+
     v.tipRound*tip*(3.25*bell((u-7)/5,(y-41)/9)-1.6*bell(x/5,(y-41)/6))+
     v.alarRoll*3.55*alaPad-2.15*v.alarCrease*mask*bell((u-20+.21*(y-34))/3.1,(y-34)/7)+
     v.noseBase*4.4*mask*bell(x/20,(y-29)/9)
   a+=v.nasalAxis*5*mask*bell(x/16,(y-55)/19)+s*base*4*v.alar+
      x*.37*v.philtrumSpan*mask*bell(x/9,(y-19)/9)+v.lipBias*5.5*mouth
   b+=mask*(v.radix*6*bell(x/14,(y-73)/13)-v.columella*4*bell(x/6,(y-27)/6))
   c+=mask*(v.hump*4.5*bell(x/8,(y-52)/11)+v.muzzle*5.5*bell(x/36,(y-12)/23))
   const buccal=bell((u-53)/34,(y-21)/49)*ramp(z,-21,48)*ramp(u,15,45)
   const flank=bell((y+8)/43)*ramp(u,10,55)*ramp(z,-27,22)
   const under=bell(x/53,(y+44)/26)*ramp(z,6,45)*(1-ramp(z,64,94))
   const fullness=Math.max(0,v.adiposity)
   a+=s*(buccal*6.4*v.cheekFat+flank*6.8*fullness)+x*.17*v.subchin*under
   b-=buccal*1.3*v.cheekFat+6*under*v.subchin+flank*3.8*fullness
   c+=4.5*buccal*v.cheekFat+14*under*v.subchin+4.6*v.neck*neck*ramp(z,10,42)
   // Treat lower-cheek volume, mandibular outline and the throat as
   // separate continuous fields. Avoid a ridge along the underside of the chin.
   const apron=bell((y-9)/34,(u-46)/28)*ramp(z,-13,41)*ramp(u,8,36)
   const jawArc=bell((y+19)/31)*ramp(z,-24,42)
   const submental=bell((y+41)/29,x/54)*ramp(z,4,51)
   const belowJaw=bell((y+48)/32)*ramp(z,-24,41)
   a+=x*(.135*apron*v.cheekApron+.16*belowJaw*v.jawThroat+
     .135*v.neckFlare*bell((y+82)/29)*ramp(z,-57,-3))
   b+=apron*v.cheekRise*10+v.jawCurve*jawArc*(8*ramp(u,31,68)-3*bell((u-25)/15))-
      submental*10*v.chinApron
   c+=apron*4.1*v.cheekApron+submental*4*v.chinApron+
     15*v.jawThroat*belowJaw*(1-ramp(z,49,88))+4.7*v.chinSlope*mask*bell((y+10)/11,x/29)
   // Keep the actual lash line free of the upper orbital recess.
   const upperOrbit=mask*bell((u-35)/20,(dy-13.5)/5.8)*ramp(dy,6,12)
   c+=v.ridgeTail*5.3*mask*bell((u-47)/19,(y-102)/11)-4.4*v.socketRoof*upperOrbit+
     2.25*v.innerCushion*mask*bell((dx+12)/7,(dy-5)/5.5)+
     3.1*v.rimPad*mask*bell((dy+14)/8)*(bell((dx-10)/11)-.64*bell((dx+9)/10))
   c+=4.4*v.bridgeSlope*mask*bell((u-10)/7.2,(y-59)/18)+
     4.5*v.lipSupport*mask*bell((u-29)/13,(y-5)/15)
   b-=5.4*v.tipDrop*mask*bell(x/12,(y-40)/12)*ramp(z,86,105)
   a+=s*sideMask*(6.1*muscle*(s>0?v.mandibleWidthLeft:v.mandibleWidthRight)+
      3.9*ala*(s>0?v.wingSpreadLeft:v.wingSpreadRight))
   c+=6.4*sideMask*cheekSide*(s>0?v.padDepthLeft:v.padDepthRight)
   if(y<-42&&y>-117)c+=throatRelief(x,y,z,v.larynx,v.larynxY,v.larynxWidth,v.female)-throatRelief(x,y,z)
   // In the 45° section below the chin, volume added both forwards and
   // downwards can form a ledge. Ease the surface along its normal, keeping
   // the tangent coordinate b+c and both endpoints of the profile intact.
   if(fullness>0&&v.jawThroat>0&&b< -20&&c>19){
     const slope=ramp(fullness,0,.68)*ramp(v.jawThroat,0,.52)
     const tangent=b+c
     const band=ramp(c,19,52)*ramp(tangent,-37,3)*(1-ramp(tangent,23,76))*(1-ramp(b,-44,-20))
     const support=117+4*v.neck+5*v.chinApron+4*v.subchin+3*v.chinOut-.006*a*a
     const excess=c-b-support
     const correction=.21*slope*band*(excess+Math.sqrt(excess*excess+12))
     b+=correction
     c-=correction
   }
   // The inspection mesh contains the tops of the shoulders. Ease that
   // back edge inside the garment without narrowing the visible throat.
   const tuck=(1-ramp(y,-110,-49))*(1-ramp(z,-20,21))
   p.setXYZ(i,(a+offset[i*3]*(1-relaxed))*(1-.39*tuck),b+offset[i*3+1]*(1-relaxed)-tuck*14,c+offset[i*3+2]*(1-relaxed))
 }
 deform(face,warp(shape.shift))
 lids.needsUpdate=true
}

// Work from each sleeve's saved cut so changing jackets never stacks offsets.
function fitSleeve(joint,fit,sign,lower,cut,chest){
 const jacket=joint.children.find(o=>o.userData.part==='coat')
 const sleeve=(lower?jacket:jacket.children[0]).children.find(o=>o.geometry?.attributes.tailoring)
 const lining=joint.children.find(o=>o.userData.ringSize)
 if(!snapshots.has(sleeve.geometry))tailorSleeve(sleeve,sign,lower)
 for(const piece of [sleeve,lining])deform(piece,(p,i,x,y,z)=>{
   const along=ramp(-y,0,184)
   const center=sign*(lower?7:21)*along
   const cap=lower?0:fit.cap*bell(y/66)
   const elbow=fit.elbowScale*bell((lower?y:y+184)/51)
   const wrist=lower?fit.wristScale*bell((y+186)/42):0
   const ease=piece===sleeve?cut.loft-.058*cut.snug:0
   const radius=1+cap+elbow+wrist+ease
   const depth=piece===sleeve?1/T.MathUtils.lerp(1,chest,.72):1
   p.setXYZ(i,center+(x-center)*radius,y+cap*24,z*radius*depth)
 })
 return sleeve
}

export function bodyControls(pelvis,spine,neck,head,assets,studio,coat){
 const arms=spine.children.filter(c=>c.children.some(elbow=>elbow.children.some(hand=>hand.userData.part==='hand')))
 const legs=pelvis.children.filter(c=>c.children.some(shin=>shin.children.some(boot=>boot.userData.part==='shoe')))
 if(arms.length!==2||legs.length!==2)throw Error('基础模型四肢绑定不匹配')
 const armOrigin=arms.map(arm=>arm.position.clone())
 const seams=[]
 let settleHem
 const hands=arms.map((arm,i)=>{
   const hand=arm.children[0].children[0]
   const controls=handControls(hand,assets)
   const grip=hand.userData.holdPhone
   hand.userData.holdPhone=(...args)=>{
     grip(...args)
     seams[i]?.()
     settleHem?.()
   }
   return controls
 })
 const shirt=spine.children.find(o=>o.userData.part==='shirt')
 const clearance=arms.map(arm=>armClearance(arm,coat,shirt))
 let left,right
 const legOrigin=legs.map(leg=>({x:leg.position.x,foot:leg.children[0].children[0].scale.clone()}))
 if(studio)for(const thigh of legs){
   // Let the free foot stand half a boot forward. Counter-rotate the
   // ankle to keep the sole level. The game's contact pose stays intact.
   const shin=thigh.children[0],boot=shin.children[0]
   const sign=Math.sign(thigh.position.x)
   thigh.rotation.x=sign<0?-.17:.035
   shin.rotation.x=sign<0?.195:.096
   levelAnkle(thigh,shin,boot,sign*(sign<0?.22:.13))
 }
 const body=[]
 spine.traverse(o=>{
   if(!o.geometry||o.parent===head)return
   for(let n=o.parent;n&&n!==spine;n=n.parent)if(n===neck||arms.includes(n))return
   if(o.geometry.attributes.position.count>200&&o.geometry.boundingSphere===null)o.geometry.computeBoundingSphere()
   if(o.geometry.boundingSphere?.radius>150&&o.position.lengthSq()===0)body.push(o)
 })
 const height=spine.position.y
 const neckHeight=neck.position.y
 const origin=head.scale.x
 const apply=(v,parts)=>{
   const mass=Math.max(0,v.adiposity)
   const cut=easeFor(parts.jacket)
   left=armShape(v,1)
   right=armShape(v,-1)
   const chest=1+v.chest*.165,wide=1+.118*v.body
   const rise=1+.089*v.torso
   spine.scale.set(wide,rise,chest)
   spine.position.y=height+v.legs*60
   neck.position.y=neckHeight+v.neckY*13
   head.scale.set(origin*(1+.125*v.head)/wide,origin*(1+.125*v.head)/rise,origin*(1+.125*v.head)/chest)
   for(const [i,arm] of arms.entries()){
     const rest=armOrigin[i]
     const sign=Math.sign(rest.x),fit=sign>0?left:right
     const reach=22*v.shoulders+17*mass+fit.shoulderX+fit.rootX
     arm.position.set(rest.x+sign*(reach-7),rest.y-9-v.slope*21+fit.shoulderY+fit.rootY,rest.z+6+fit.shoulderZ+fit.rootZ)
     const upper=.935+.141*v.armWidth+.042*mass
     arm.scale.set(upper,(1+.114*v.arm)*(1+fit.upper),upper)
     const elbow=arm.children[0]
     const lower=(.955+v.forearm*.13)/upper
     elbow.scale.set(lower,(1+fit.lower)/(1+fit.upper),lower)
     const top=fitSleeve(arm,fit,sign,false,cut,chest)
     const cuff=fitSleeve(elbow,fit,sign,true,cut,chest)
     seams[i]=elbowJoin(top,cuff,elbow,fit.elbowScale)
     hands[i].set(v,parts)
     elbow.children[0].scale.y/=1+fit.lower
   }
   for(const [i,leg] of legs.entries()){
     const rest=legOrigin[i]
     leg.position.x=rest.x+Math.sign(rest.x)*(v.stance*15+v.hip*6)
     leg.position.y=v.legs*60
     leg.scale.set(1+.155*v.legWidth,1+v.legs*60/555,1+.155*v.legWidth)
     const boot=leg.children[0].children[0]
     boot.scale.copy(rest.foot).multiplyScalar(1+.15*v.foot)
     boot.scale.x*=1+.14*v.footWidth
     boot.scale.y=(1+.045*v.foot)/leg.scale.y
     fitBoot(leg,leg.children[0],boot,1+.12*v.ankle)
     for(const node of [leg,leg.children[0]])for(const cloth of node.children){
       if(!cloth.isMesh||cloth.geometry.attributes.position.count<180)continue
       deform(cloth,(p,j,x,y,z)=>{
         const h=node===leg?y:y-279
         const girth=1+.165*v.thigh*bell((h+118)/115)+.16*v.calf*bell((h+382)/75)+.16*v.ankle*bell((h+501)/49)
         // Tuck the trouser rise inside the shirt. Keep the outer seams
         // and the exposed thigh below the hem on the same profile.
         const tuck=ramp(h,-94,3)
         const outer=ramp(x*Math.sign(rest.x),0,58)
         // 同一片裤管随膝盖弯曲，裤脚始终围绕踝关节收口。
         const cuff=leg.userData.cuff?1-ramp(h,-535,-300):0
         const shift=cuff*(32-276*Math.sin(leg.children[0].rotation.x))
         p.setXYZ(j,x*girth*(1-.24*tuck*outer),y,z*girth*(1-.21*tuck)+shift+32*cuff*(girth-1)-v.seat*14*(1-ramp(z,-73,0))*bell((h+15)/71))
       })
     }
   }
   for(const obj of body)deform(obj,(p,i,x,y,z)=>{
     const shell=obj===coat
     const shoulder=ramp(y,219,327)*ramp(Math.abs(x),40,136)
     const belt=bell((y-84)/95),hip=1-ramp(y,-40,65)
     const flank=bell((y-68)/99)*ramp(Math.abs(x),48,123)
     // At high mass the ribcage, axilla and upper back widen together.
     // Keep the independent belly controls below the ribs.
     const barrel=mass*bell((y-121)/162)
     const ribs=mass*bell((y-232)/109)*(1-ramp(y,313,374))
     const waist=1+.13*v.waist*belt+.104*v.hip*hip+.108*v.flanks*flank+.08*barrel
     const width=waist+.21*ribs-.072*mass*hip
     const front=ramp(z,0,68),rear=1-ramp(z,-64,0)
     const dx=Math.abs(x)-53-18*v.bustSpan,dy=y-222-v.bustY*35
     const swell=shell?(24*v.bust+6*v.pec)*bell(dx/(68+10*v.pec),dy/79):
        (29*v.bust+7*v.pec)*bell(dx/(53+12*v.pec),dy/67)
     const lift=v.bustY*13*bell(dx/52,(y-218)/61)
     const belly=bell(x/145,(y-86+v.bellyDrop*42)/152)
     const flare=front*(swell+v.belly*18*bell(x/118,(y-78+v.bellyDrop*42)/134)+
        v.gut*26*belly-11*v.bellyDrop*bell(x/98,(y-129)/84)+ribs*14)-
        rear*(v.back*19*bell((y-226)/98)+v.seat*11*hip+barrel*10+ribs*8)
     const contour=front*bell((y-222)/64)*ramp(Math.abs(x),8,65)
     const armhole=ramp(Math.abs(x),70,129)*ramp(y,187,288)
     const fit=x>0?left:right
     const ridge=bell((Math.abs(x)-84)/42,(y-331)/36)*ramp(Math.abs(x),35,75)
     const attachment=shoulder*ramp(Math.abs(x),76,139)
     const drop=shoulder*(13+v.slope*21-fit.shoulderY)-fit.ridge*ridge-attachment*fit.rootY
     const span=shoulder*fit.shoulderX+attachment*fit.rootX
     // Cloth bridges small hollows but follows the wearer's shoulder planes.
     const lateral=Math.abs(x),clavicle=front*bell((lateral-68)/67,(y-296-.15*lateral)/37)
     const cap=bell((lateral-134)/45,(y-275)/58)
     const blade=rear*bell((lateral-73)/47,(y-247)/68)
     const contourZ=clavicle*4*v.clavicleRidge+cap*(front*9*v.shoulderFront-rear*8*v.shoulderRear)-blade*8*v.scapula
     const contourY=clavicle*9*v.clavicleY+bell((lateral-114)/40,(y-198)/57)*10*v.axillaY
     const ribX=bell((lateral-105)/51,(y-174)/86)*ramp(lateral,0,50)*8*v.axillaWidth
     const ribTaper=shell?.086*Math.min(0,v.shoulders)*bell((y-200)/91)*ramp(lateral,47,116):0
     const ease=shell?(cut.loft*.41-.039*cut.snug)*(1-ramp(y,220,337)):0
     const shorten=shell?cut.snug*34*(1-ramp(y,-58,89)):0
     p.setXYZ(i,x*(width+shoulder*.16*v.shoulders-.062*armhole+ribTaper+ease)+Math.sign(x)*(span+ribX+contour*(6*v.bustSpan+11*v.pec)),
       y-drop+contourY+front*(lift-belly*(9*v.gut+13*v.bellyDrop))+shorten,z*(waist-.065*mass*hip+ease)+flare+contourZ+shoulder*fit.shoulderZ+attachment*fit.rootZ)
   })
   for(const obj of body){
     if(mass>0&&obj===coat)relaxWaist(obj.geometry,mass)
     obj.userData.fitButtons?.()
   }
   settleHem=fitHem(coat,parts.jacket,legs,spine)
   for(const side of clearance)side.fit(parts.jacket)
 }
 function pose(release){
   settleHem?.()
   // inspectionPerson resets the rotation before every pose.
   for(const [i,arm] of arms.entries()){
     const sign=Math.sign(arm.position.x),fit=sign>0?left:right
     const elbow=arm.children[0]
     // Counterrotate below the elbow to keep its placement independent of
     // the wrist target. The clearance pass still limits inward travel.
     arm.rotation.z+=sign*fit.elbowX/184
     arm.rotation.x-=fit.elbowZ/184
     elbow.rotation.z+=sign*((fit.wristX-fit.elbowX)/186-fit.elbowX/184)
     elbow.rotation.x-=(fit.wristZ-fit.elbowZ)/186-fit.elbowZ/184
     if(studio){
       arm.rotation.x+=sign*.078
       elbow.rotation.x-=sign*.055
     }
     hands[i].pose()
     clearance[i].pose(release)
     seams[i]()
   }
 }
 return {apply,pose,hand:arms[0].children[0].children[0]}
}
