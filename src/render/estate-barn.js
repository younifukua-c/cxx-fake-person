import {ground,group} from './estate-craft.js'
import {roofSlope} from './estate-surfaces.js'
import {hayBarn} from '../core/estate-layout.js'
import {noise} from './garden-craft.js'

// Keep the two side bays behind the well and the paddock. Both are reached
// from the threshing floor through a gap in the long wall.
function storageBay(a,b,side){
  const {length,width,bay,setback}=hayBarn
  const root=group(b,side*width/2,0,-setback)
  const d=length-setback,mid=side*bay/2,oak=0xb28a56
  const {beam,rod}=a
  beam(root,'wood',0x6c4b2e,mid,2,-d/2,bay,5,d)
  beam(root,'wood',oak,mid,117,-d,bay,234,7)
  for(let i=0;i<13;i++){
    const t=(i+.5)/13,h=293-t*64
    beam(root,'paintedSiding',i%3?0x953d2f:0xa44830,side*t*bay,h/2,0,bay/13-.3,h,9)
  }
  beam(root,'paintedSiding',0x893629,side*bay,114,-d/2,9,228,d)
  beam(root,'wood',oak,side*bay,116,4,12,232,14)
  beam(root,'wood',oak,mid,13,4,bay,22,12)
  beam(root,'wood',0x553621,mid,134,7,110,95,6)
  for(let i=-2;i<=2;i++)for(const j of [-1,1])
    beam(root,'bulb',0xffb558,mid+i*19,134+j*20,11,15,36,3)
  for(const h of [91,177])beam(root,'wood',oak,mid,h,16,120,8,22)
  for(const h of [10,206])rod(root,'wood',oak,[side*bay,h,0],[side*bay,h,-d],7)
  const cover=group(root,0,295,-d/2)
  cover.rotation.order='YXZ'
  cover.rotation.y=side*Math.PI/2;cover.rotation.x=Math.atan2(64,bay)
  roofSlope(a,cover,d+39,Math.hypot(bay,64)+18,11)
  a.glow(root,mid,134,22,116,0xffbd71,.45)
}

// The long ridge runs back from the yard. Sliding leaves park against the
// two jambs, outside both the cart lane and the path to the well.
export function buildBarn(a,yard){
  const {x,y,width,length,eaves,rise,opening,clearance}=hayBarn
  const b=ground(yard,x,y),half=width/2,edge=opening/2
  const {beam,rod,shade}=a,random=noise(4187)
  const oak=0xb08a5a,dark=0x65402b,steel=0x433b32,trim=0xd1b88d
  const stain=[0x993928,0x9f412f,0x853224,0x8b362b,0xa2412f]
  b.name='Hayloft'
  shade(b,0,-length*.38,width*1.44,length*1.47)
  beam(b,'wood',dark,0,2,-length/2,width,5,length)
  beam(b,'wood',dark,0,eaves/2,-length,width,eaves,10)
  beam(b,'wood',oak,0,clearance+12,-length*.59,width,12,length*.8)
  for(const side of [-1,1]){
    storageBay(a,b,side)
    for(let i=0;i<length/16;i++){
      const low=i>=28&&i<35?243:0
      beam(b,'paintedSiding',stain[i%5],side*half,(eaves+low)/2,-8-i*16,10,eaves-low,15.8)
    }
    for(let z=-length;z<0;z+=112){
      beam(b,'wood',dark,side*(half-15),eaves/2,z,19,eaves,16)
      beam(b,'wood',dark,0,eaves-9,z,width,18,14)
    }
    // Front gable, with an open hay door and a recessed louvred loft vent.
    for(let i=0;i<18;i++){
      const step=half/18,u=(i+.5)*step
      const low=u<edge?clearance:0,top=eaves+rise*(1-u/half)
      beam(b,'paintedSiding',stain[i%5],side*u,(top+low)/2,0,step-.26,top-low,10)
      beam(b,'paintedSiding',0x812f26,side*(u+step/2),(top+low)/2,6,2,top-low,3)
    }
    for(const u of [half-3,edge+4])beam(b,'wood',oak,side*u,eaves/2,6,12,eaves,15)
    for(let i=0;i<4;i++)for(let j=0;j<3;j++)
      beam(b,'stone',0x826950,side*(edge+16+29*i),6+12*j,7,28,11.7,17)
    const leaf=group(b,side*(edge*1.5+2),0,20)
    for(let i=-4;i<=4;i++)beam(leaf,'wood',i%2?0x95613a:0xa87546,i*edge/9,clearance/2+2,0,edge/9-.4,clearance-5,7)
    for(const k of [-1,1]){
      beam(leaf,'wood',dark,k*(edge/2-4),clearance/2+2,5,8,clearance-4,5)
      const u=k*30
      beam(leaf,'iron',steel,u,clearance-3,9,5,35,4)
      rod(leaf,'iron',steel,[u,clearance+14,2],[u,clearance+14,12],11)
      const brace=group(leaf,0,k>0?205:76,6)
      beam(brace,'wood',oak,0,0,0,8,145,5,0,0,k*side*.58)
    }
    for(const h of [11,140,clearance-6])beam(leaf,'wood',oak,0,h,6,edge,10,6)
    const grip=-side*36
    for(const h of [118,140])rod(leaf,'iron',steel,[grip,h,6],[grip,h,16],4)
    rod(leaf,'iron',steel,[grip,118,16],[grip,140,16],4)
    const roof=group(b,0,eaves+rise,-length/2)
    roof.rotation.order='YXZ'
    roof.rotation.y=side*Math.PI/2;roof.rotation.x=Math.atan2(rise,half)
    const run=Math.hypot(half,rise)+22
    roofSlope(a,roof,length+56,run,13)
    for(const end of [-1,1])beam(roof,'wood',trim,end*(length/2+24),-6,run/2,10,18,run+5)
    beam(b,'wood',oak,side*79,eaves-8,15,152,10,11)
  }
  beam(b,'wood',dark,0,clearance+9,5,width,18,17)
  beam(b,'iron',steel,0,clearance+12,23,width-4,6,7)
  beam(b,'iron',steel,0,eaves+rise+3,-length/2,16,7,length+61)
  beam(b,'wood',dark,0,381,11,79,73,12)
  for(let h=353;h<=413;h+=9)beam(b,'wood',oak,0,h,20,69,5,13,-.33)
  for(const u of [-39,39])beam(b,'wood',trim,u,381,18,7,76,11)
  beam(b,'wood',trim,0,343,17,90,7,16)
  // Keep the central bay and the threshold free. Bound sheaves are stacked
  // in alternating rows, with loose straw only along the bottom of the stack.
  for(const side of [-1,1])for(let k=0;k<3;k++)for(let row=0;row<3-k;k++){
    const bale=group(b,side*(134+row*3),34+59*k,-114-row*111-k*14)
    bale.rotation.y=(random()-.5)*.12
    beam(bale,'straw',0x9a743d,0,0,0,132,58,105)
    for(let i=0;i<186;i++)beam(bale,'straw',i%2?0xc2963e:0xb99452,
      random()*124-62,random()*57-28,53+random()*1.9,random()*19+5,.69,1,0,0,random()*.38-.19)
    for(const u of [-38,38])beam(bale,'wood',0x684d27,u,0,0,3,61,111)
  }
  for(let i=0;i<260;i++)beam(b,'straw',0xbe9148,random()*175-87,6+random(),random()*107-97,14,.47,.5,0,random()*3)
  beam(b,'iron',steel,0,332,27,5,5,52)
  a.lamp(b,0,304,48,.85)
  a.lamp(b,-17,245,-146,.94)
}
