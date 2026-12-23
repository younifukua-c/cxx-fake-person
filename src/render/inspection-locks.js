import * as T from '/three/three.module.js'

// Hair cut for the ranger. Control points are in head space so the wet
// forelocks clear the eyelids and follow the skull through a turn.
export function rangerLocks(at,lock,rand){
  const dark=new T.Color(0x141519),silver=new T.Color(0x9c9b98)
  const cool=new T.Color(0x546877),warm=new T.Color(0x896f53)
  const between=(lo,hi)=>lo+rand()*(hi-lo)
  function bundle(knots,count,width,grey=.055,loose=1){
    const guide=new T.CatmullRomCurve3(knots.map(v=>new T.Vector3(...v)))
    const light=knots[2][0]<0?cool:warm
    const center=new T.Vector3(),bend=between(3.5,9.5),turn=rand()*6.28,rate=between(5,10)
    const tint=between(.62,1.24)
    for(let i=0;i<count;i++){
      const ink=rand()<grey?silver:rand()<.067?light:dark
      const color=ink.clone().multiplyScalar(tint*between(.26,.91)).toArray()
      const dx=rand()-.5,dz=rand()-.5,dy=rand()-.5,phase=rand()*6.28
      const run=.77+.23*rand(),strand=[]
      const curl=between(1,5.8)*loose
      for(let j=0;j<=17;j++){
        const t=j/17,p=guide.getPoint(t*run,center)
        const w=width*(1-.62*t*t),fly=curl*(.21+1.25*t*t)
        const flow=turn+rate*t*run,arc=bend*loose*t
        strand.push([p.x+w*dx+fly*Math.sin(phase+5*t)+arc*Math.sin(flow),
          p.y+w*dy+.7*fly*Math.sin(phase+9*t)+.45*arc*Math.cos(flow),
          p.z+w*dz+fly*Math.cos(phase+7*t)+arc*Math.cos(flow)])
      }
      lock(strand,color)
    }
  }
  // Round the part toward the left, keep the opposite forehead exposed.
  for(const s of [-1,1]){
    // Overlap the receding corners with a fuller second layer from the part.
    for(let n=0;n<21;n++){
      const corner=between(.52,.98),end=between(80,122),sweep=between(0,12)
      bundle([[s*6-8,185,50],[s*19-8,between(177,194),74],
        at(.206,s*corner,between(10,17)),[s*(52+sweep),131,between(69,82)],
        [s*(63+sweep),end+8,53-sweep],[s*(67+sweep),end-19,44-sweep]],18,10,.094)
    }
    for(let k=0;k<31;k++){
      const a=between(.7,1.62),sweep=between(.23,.61)
      const root=between(-23,7),lift=between(12,27)
      bundle([[root,179,49],[root+s*17,182+lift,between(47,69)],
        at(.17,s*(a-.36),lift),at(.29,s*a,between(9,21)),
        at(.37,s*(a+sweep),between(6,15)),at(.46,s*(a+sweep+.12),11)],21,14,.079)
    }
    // Locks pass over and behind the ear rather than terminating at a
    // uniform level. Split short layers away from the nape underneath.
    for(let n=0;n<65;n++){
      const a=between(1.02,3.14),phase=rand()*6.28
      const start=between(.003,.3),sweep=between(.23,.8)
      const end=between(.46,.8)+.06*Math.cos(a*9)
      const lift=between(6,23),knots=[]
      for(let k=0;k<=6;k++){
        const t=k/6,u=start+(end-start)*t
        const angle=s*(a+sweep*(t-.32)+.1*Math.sin(phase+6*t))
        const h=4+lift*Math.sin(3.15*t)+5*Math.sin(phase+8*t)+t*t*rand()*14
        const p=at(u,angle,h)
        if(t>.68){
          p[1]-=(t-.68)*between(35,150)
          p[0]+=s*(t-.68)*between(-14,27)
          p[2]-=(t-.68)*between(-15,48)
        }
        knots.push(p)
      }
      bundle(knots,23,14,.069,1.45)
    }
    // The separated points of the sideburns curve back along the cheek.
    for(let k=0;k<23;k++){
      const a=between(1.11,1.39),z=between(4,31)
      const end=between(12,62),curl=between(-12,12)
      bundle([at(.23,s*a,4),at(.35,s*(a+.04),9),
        [s*between(76,84),103,z+13],[s*between(76,82),80,z+12],
        [s*78,end+13,z+curl],[s*between(72,82),end,z+curl-9]],18,8,.13)
    }
    for(let n=0;n<31;n++){
      const a=between(1.04,2.5)
      bundle([at(.22,s*a,1),at(.34,s*(a+.17),16),
        at(.4,s*(a+.41),between(14,28)),at(.46,s*(a+.59),between(25,40)),
        at(.50,s*(a+.79),between(9,32))],6,6,.12)
    }
  }
  // Behind the ear the skull curves inward. Let the wet ends fall past
  // that contour towards the collar without adhering to the neck.
  for(let n=0;n<66;n++){
    const a=between(1.86,4.4),drift=between(-.21,.21)
    const p=at(.68,a,between(7,15)),end=between(-33,4)
    const x=p[0]+between(-13,13),z=p[2]+between(-11,3)
    bundle([at(.25,a+drift,5),at(.43,a+drift*.5,15),
      at(.59,a-.05,11),p,[x,18,z],[x+between(-8,8),end,z+between(-13,5)]],19,13,.048)
  }
  // A few heavy strands over the bridge, thinner curls by the temples.
  for(const path of [
    [[-16,183,53],[-28,168,84],[-29,139,95],[-15,110,101],[-11,85,102],[-17,67,99]],
    [[-25,184,52],[-39,164,82],[-34,128,89],[-21,108,92],[-24,94,90]],
    [[-1,185,56],[-18,161,90],[-18,142,97],[-5,111,103],[-2,90,101]],
    [[-23,180,63],[-45,159,81],[-60,126,79],[-56,98,78],[-63,72,65]],
    [[3,187,48],[36,167,78],[56,141,76],[61,112,73],[68,78,60],[63,57,62]],
    [[-5,185,52],[12,165,86],[34,151,87],[46,131,80],[48,112,79]]
  ])bundle(path,27,8,.056,.58)
  for(let k=0;k<94;k++){
    const a=rand()*Math.PI*2
    bundle([at(.09,a,4),at(.03,a,11),at(.046,a+.32,between(12,28)),
      at(.18,a+.71,between(16,32)),at(.31,a+1.05,7)],5,6,.092)
  }
  // Break up the large locks with a second, oblique growth direction at
  // the hairline. Short silver streaks follow the same roots as the black.
  for(const s of [-1,1]){
    for(let k=0;k<36;k++){
      const a=between(.71,1.08),lift=between(5,17),end=between(37,95)
      const x=between(48,71),z=125-x
      bundle([at(.08,s*(a-.33),4),at(.16,s*(a-.16),lift),
        [s*(x-9),between(142,159),z+9],[s*x,between(111,134),z+6],
        [s*(x+7),between(89,109),z+3],[s*between(69,86),end,between(16,48)]],11,10,k%8===1?.17:.055)
    }
    for(let k=0;k<41;k++){
      const a=between(1.09,2.1),curl=between(-.27,.19),front=a<1.33
      const z=front?between(13,42):between(-73,-35)
      const swing=between(-22,24),y=between(12,73)
      bundle([at(.18,s*a,7),at(.3,s*(a+curl),between(11,26)),at(.39,s*a,between(13,30)),
        [s*between(79,96),y+33,z-swing],[s*between(77,102),y+8,z],
        [s*between(76,108),y-between(14,42),z+swing]],7,8,k%8===5?.27:.102,1.45)
    }
    for(let i=0;i<27;i++){
      const x=between(-26,5),z=between(27,58),y=between(188,209)
      bundle([[x,170,z],[x+s*15,y,z+11],[x+s*between(29,56),y-between(1,19),z+18],
        at(.24,s*between(.56,1.4),between(16,28)),at(.42,s*between(1,1.7),21)],6,6,i%5?.079:.24,1.35)
    }
  }
  for(let i=0;i<13;i++){
    const x=between(-35,-8),drift=between(-16,19)
    bundle([[x-9,184,62],[x,154,91],[x+4,130,94],[x+drift,105,98],
      [x+drift+between(-9,11),between(64,98),98]],3,5,.09,.8)
  }
  // A broken wave at the part, swept back above one ear and falling
  // forward on the other. Keep the ends off the bridge of the nose.
  for(const [path,count,width] of [
    [[[-9,171,49],[-37,189,79],[-63,162,78],[-60,134,75],[-68,112,69],[-82,96,48]],17,11],
    [[[-13,182,53],[-37,158,87],[-57,129,78],[-49,103,87],[-60,79,78],[-67,62,65]],15,7],
    [[[-13,171,59],[-55,149,84],[-72,124,67],[-71,105,58],[-84,75,44]],26,12],
    [[[-9,178,52],[-28,156,86],[-16,121,96],[-13,88,100],[-5,75,99]],11,5],
    [[[6,167,36],[12,193,70],[40,175,92],[43,145,90],[34,131,93],[46,103,88]],14,8],
    [[[18,171,47],[51,155,75],[64,129,71],[72,117,56],[77,95,54],[64,72,61]],14,7],
    [[[9,188,56],[42,174,79],[55,161,73],[63,128,81],[80,114,66],[82,94,54]],23,13]
  ])bundle(path,count,width,.088,.81)
}
