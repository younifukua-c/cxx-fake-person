import {MathUtils} from '/three/three.module.js'
import {shapeFingers} from './hands.js'
import {armShape} from './arm-shape.js'

const {smoothstep:ramp,lerp}=MathUtils
const bell=(x,y=0)=>Math.exp(-x*x-y*y)
const dot=(axis,x,y,z)=>axis[0]*x+axis[1]*y+axis[2]*z
const perCm=6.68
const wristUnit=6.25

// Bind the original left and right hands to the same local parameter space
// as the jacket preview. Keep the actual asymmetry and both UV islands.
export function bindBody({xyz,wrist,basis,digits}){
 const weights=new Float32Array(xyz.length/3*5)
 for(const [i,...w] of digits)weights.set(w,i*5)
 const local=new Float32Array(xyz.length)
 for(let i=0;i<xyz.length;i+=3){
   const x=Math.abs(xyz[i])-wrist[0],y=xyz[i+1]-wrist[1],z=xyz[i+2]-wrist[2]
   for(let j=0;j<3;j++)local[i+j]=wristUnit*dot(basis[j],x,y,z)
 }
 function shape(v,position){
   const left=armShape(v,1),right=armShape(v,-1)
   for(let k=0;k<xyz.length;k+=3){
     const x=Math.abs(xyz[k]),s=Math.sign(xyz[k]),y=xyz[k+1],z=xyz[k+2]
     const arm=ramp(x,15,25)*ramp(y,80,87)
     const collar=ramp(y,139,151)*(1-ramp(x,6,19))
     const shoulder=ramp(y,119,145)*ramp(x,6,21)
     const leg=1-ramp(y,69,90),foot=1-ramp(y,7,16)
     const hip=bell((y-87)/13),waist=bell((y-109)/14)
     const lift=v.legs*60*ramp(y,4,92)+v.torso*37*ramp(y,95,150)
     const front=ramp(z,2,13),back=1-ramp(z,-9,1)
     const px=x-9-2.5*v.bustSpan,py=y-128-4*v.bustY
     const bust=bell(px/(8+1.5*v.pec),py/9.6)
     const flank=bell((y-105)/15)*ramp(x,6,17)
     const belly=bell(x/19,(y-107+v.bellyDrop*6.3)/18)
     const bulk=Math.max(0,v.adiposity)
     const barrel=bulk*bell((y-112)/23)
     const ribs=bulk*bell((y-129)/17)*(1-ramp(y,139,150))
     const width=.12*v.body+.12*v.hip*hip+.13*v.waist*waist+.11*v.flanks*flank+.16*barrel+.128*ribs
     const girth=1+.14*v.legWidth+.13*v.thigh*bell((y-68)/15)+
       .15*v.calf*bell((y-35)/11)+.15*v.ankle*bell((y-13)/6)
     const legCenter=10+3*(1-ramp(y,12,54))
     const stance=v.stance*2.15+v.hip*.86
     let a=x+(x*width+front*bust*ramp(x,0,8)*(v.bustSpan+.92*v.pec))*(1-arm)*(1-leg)*(1-collar)
     let b=y+(v.bustY*1.85*bust-belly*(1.35*v.gut+1.95*v.bellyDrop))*front*(1-arm)
     let c=z+(1-arm)*(1-leg)*(1-collar)*(z*(v.chest*.16+waist*v.waist*.12)+
       front*((4.6*v.bust+1.2*v.pec)*bust+v.belly*3.2*bell(x/15,(y-106+v.bellyDrop*6.3)/16)+
         4.95*v.gut*belly-2.1*v.bellyDrop*bell(x/15,(y-115)/10)+2.7*ribs)-
       back*(v.back*1.95*bell((y-126)/15)+v.seat*2.44*hip+2.6*barrel+1.05*ribs))
     // The scan has a raised, almost horizontal clavicle line. Lower the
     // thorax slightly before rotating the shoulder girdle below.
     b-=1.5*ramp(y,95,146)
     a+=x*collar*v.neck*.075
     b+=collar*v.neckY*.64
     c+=z*collar*v.neck*.055
     if(y>99&&y<154&&x<36){
       // Follow the lateral rise of the clavicle. Its height also carries
       // the front shoulder plane, without moving the whole arm socket.
       const clavicle=143+.19*x-.014*(x-11)**2
       const clavicleLine=y-clavicle
       const collarBone=ramp(z,1,9)*bell((x-10.5)/9.5,clavicleLine/3.4)
       const shoulderCap=bell((x-21.8)/6.4,(y-140)/7.5)
       const blade=bell((x-10.8)/6.4,(y-137)/8.8)*back
       const hollow=bell((x-17.7)/5.9,(y-127)/8.5)
       const sideRib=bell((x-15)/7.8,(y-119)/13)
       const blend=ramp(y,99,109)*(1-ramp(y,149,154))*(1-ramp(x,30,36))
       a+=blend*(1.6*v.axillaWidth*sideRib+.73*bulk*hollow)
       b+=blend*(2.25*v.axillaY*hollow+1.88*v.clavicleY*front*bell((x-11)/11,clavicleLine/7)
         -.72*bell((x-13)/6,(y-148)/5))
       c+=blend*(collarBone*(.43+.74*v.clavicleRidge)-
         front*.46*bell((x-15)/3.3,(y-140)/6)+
         shoulderCap*(ramp(z,-1,5)*(.62+1.91*v.shoulderFront)-back*(.3+1.63*v.shoulderRear))-
         blade*(.33+1.5*v.scapula)+back*.54*bell(x/3,(y-136)/11))
     }
     if(leg>0){
       const f=1+v.foot*.14
       const ankle=13.2+.16*z
       const sx=ankle+(x-ankle)*(1+.14*v.footWidth)*f
       a+=leg*(lerp((x-legCenter)*(girth-1),sx-x,foot)+stance)*ramp(x,0,7)
       b+=foot*y*(f-1)
       c+=leg*z*lerp(girth-1,f-1,foot)
     }
     if(x>6&&y>78){
       // Spread combined shoulder narrowing and arm edits across the
       // clavicle. A short ramp at the armpit can invert the inner sleeve.
       const girdle=ramp(x,6,23)*ramp(y,113,141)
       const root=ramp(x,10,32)*lerp(ramp(y,102,130),1,ramp(x,18,29))
       const line=Math.max(girdle,root)
       const influence=Math.max(shoulder,line)
       const fit=s>0?left:right
       // Let wider ribs carry the arm outwards through the axilla. The
       // width term fades towards the arm and would otherwise pinch it.
       const span=influence*(v.shoulders*2.96+v.body*2.05+bulk*1.45)+root*bulk*2.4+
         (line*fit.shoulderX+root*fit.rootX)/perCm
       // Combined narrowing of the rib cage, clavicles and sockets can
       // invert the armpit or compress the medial scapula. Ease negative
       // offsets continuously, including the transition along the clavicle.
       a+=span<0?5.6*Math.tanh(span/5.6):span
       b-=influence*v.slope*1.94+3.52*ramp(x,6,26)*ramp(y,86,136)
       const t=MathUtils.clamp(((x-19)*17-(y-141)*20)/689,0,1)
       const u=MathUtils.clamp(((x-36)*12.75-(y-121)*15.6+z*14.7)/622,0,1)
       const upper=1-ramp(u,0,.29)
       const centerX=lerp(36+12.75*u,19+17*t,upper)
       const centerY=lerp(121-15.6*u,141-20*t,upper)
       const centerZ=lerp(14.7*u,t-1,upper)
       const thick=(.13*lerp(v.forearm,v.armWidth,upper)+.046*bulk*upper)*arm*(1-ramp(u,.78,1))
       a+=(x-centerX)*thick+(centerX-19)*.113*v.arm*arm
       b+=(y-centerY)*thick+(centerY-141)*.113*v.arm*arm
       c+=(z-centerZ)*thick+centerZ*.113*v.arm*arm
       // Follow the two oblique arm axes. Elbow position acts on the joint,
       // segment lengths carry the entire downstream limb, including nails.
       const ridge=bell((x-11)/6,(y-149)/7)*ramp(y,128,143)*ramp(x,6,11)
       const elbow=ramp(t,0,1)*(1-ramp(u,0,1))*root
       const wrist=ramp(u,0,1)*root
       const cap=fit.cap*bell((x-22)/6,(y-142)/7)*line
       const girth=fit.elbowScale*elbow**3
       const first=fit.upper*t*root,second=fit.lower*u*root
       a+=(fit.elbowX*elbow+fit.wristX*wrist)/perCm+
         17*first+12.75*second+cap*(x-19)+girth*(x-centerX)
       b+=(line*fit.shoulderY+root*fit.rootY+ridge*fit.ridge)/perCm-
         20*first-15.6*second+cap*(y-141)+girth*(y-centerY)
       c+=(line*fit.shoulderZ+root*fit.rootZ+fit.elbowZ*elbow+fit.wristZ*wrist)/perCm+
         first+14.7*second+cap*(z+1)+girth*(z-centerZ)
       if(x>33&&y<127){
         const w=fit.wristScale*bell(local[k+1]/33)*ramp(x,33,43)
         const widen=j=>w*(local[k]*basis[0][j]+local[k+2]*basis[2][j])/wristUnit
         a+=widen(0);b+=widen(1);c+=widen(2)
       }
       if(x>39&&y<109){
         const lx=local[k],ly=local[k+1],lz=local[k+2]
         const [dx,dy,dz]=shapeFingers(v,lx,ly,lz,weights,k/3)
         const scale=1+.14*v.hands*(1-ramp(ly,-12,22))
         const change=j=>((dx*scale-lx)*basis[0][j]+(dy*scale-ly)*basis[1][j]+(dz*scale-lz)*basis[2][j])/wristUnit
         a+=change(0);b+=change(1);c+=change(2)
       }
     }
     position.setXYZ(k/3,s*a*perCm,b*perCm+lift-648,c*perCm)
   }
 }
 return {shape,local}
}
