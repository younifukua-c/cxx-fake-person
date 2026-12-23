import {MathUtils} from '/three/three.module.js'
import {shapeFingers} from './hands.js'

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
     const barrel=bulk*bell((y-113)/19)
     const ribs=bulk*bell((y-132)/16)*(1-ramp(y,143,152))
     const width=.12*v.body+.12*v.hip*hip+.13*v.waist*waist+.11*v.flanks*flank+.16*barrel+.20*ribs
     const girth=1+.14*v.legWidth+.13*v.thigh*bell((y-68)/15)+
       .15*v.calf*bell((y-35)/11)+.15*v.ankle*bell((y-13)/6)
     const legCenter=10+3*(1-ramp(y,12,54))
     const stance=v.stance*2.15+v.hip*.86
     let a=x+(x*width+front*bust*ramp(x,0,8)*(v.bustSpan+.92*v.pec))*(1-arm)*(1-leg)*(1-collar)
     let b=y+(v.bustY*1.85*bust-belly*(1.35*v.gut+1.95*v.bellyDrop))*front*(1-arm)
     let c=z+(1-arm)*(1-leg)*(1-collar)*(z*(v.chest*.16+waist*v.waist*.12)+
       front*((4.6*v.bust+1.2*v.pec)*bust+v.belly*3.2*bell(x/15,(y-106+v.bellyDrop*6.3)/16)+
         4.95*v.gut*belly-2.1*v.bellyDrop*bell(x/15,(y-115)/10)+2.7*ribs)-
       back*(v.back*2.82*bell((y-129)/14)+v.seat*2.44*hip+3.2*barrel+1.3*ribs))
     // Spread the neck adjustment into the clavicles so the collar does
     // not float above a fixed shoulder line on short and broad necks.
     a+=x*collar*v.neck*.075
     b+=collar*v.neckY*.64
     c+=z*collar*v.neck*.055
     if(leg>0){
       const f=1+v.foot*.14
       const ankle=13.2+.16*z
       const sx=ankle+(x-ankle)*(1+.14*v.footWidth)*f
       a+=leg*(lerp((x-legCenter)*(girth-1),sx-x,foot)+stance)*ramp(x,0,7)
       b+=foot*y*(f-1)
       c+=leg*z*lerp(girth-1,f-1,foot)
     }
     if(arm+shoulder>0){
       const influence=Math.max(shoulder,arm)
       a+=influence*(v.shoulders*2.96+v.body*2.05+bulk*1.45)
       b-=influence*v.slope*1.94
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
