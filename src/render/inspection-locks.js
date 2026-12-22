import * as T from '/three/three.module.js'

// Locks follow the skull down to the ear, then hang free over the nape.
// Vary the curl per bundle and taper its individual strands at the tips.
export function rangerLocks(at,lock,rand){
  const dark=new T.Color(0x101011),silver=new T.Color(0x817c78)
  function bundle(knots,count,width,side){
    const guide=new T.CatmullRomCurve3(knots.map(v=>new T.Vector3(...v)))
    const light=new T.Color(side<0?0x57717d:0x795c42)
    const silvering=rand()**3*.135+.015
    for(let i=0;i<count;i++){
      const gray=rand()<silvering
      const ink=(gray?silver:rand()<.056?light:dark).clone().multiplyScalar(.28+rand()*.86)
      const dx=rand()-.5,dz=rand()-.5,dy=rand()-.5,phase=rand()*6.28
      const run=.61+.39*rand()**.74,strand=[]
      for(let k=0;k<=19;k++){
        const t=k/19,f=t*run,p=guide.getPoint(f)
        const w=width*(1.-.8*t*t)
        strand.push([p.x+w*dx+1.36*Math.sin(phase+5*t),p.y+w*dy+1.18*Math.sin(phase+9*t),
          p.z+w*dz+1.62*Math.cos(phase+7*t)])
      }
      lock(strand,ink.toArray())
    }
  }
  for(const s of [-1,1]){
    for(let n=0;n<68;n++){
      const a=.34+rand()*2.78,phase=rand()*6.28
      const start=.016+rand()*.29
      const end=.29+.14*rand()+.41*T.MathUtils.smoothstep(a,.6,2.07)
      const lift=9+rand()*17,flow=.26+rand()*.66
      const knots=[]
      for(let k=0;k<7;k++){
        const t=k/6,u=start*(1-t)+end*t
        const angle=s*(a+flow*(t-.44)+.106*Math.sin(phase+7*t))
        const h=5+lift*Math.sin(3*t)+5*Math.sin(phase+10*t)+t*t*rand()*12
        const p=at(u,angle,h)
        if(t>.67&&a>1.44)p[1]-=Math.max(0,t-.67)*(65+rand()*62)
        knots.push(p)
      }
      bundle(knots,22,12,s)
    }
    for(let k=0;k<18;k++){
      const a=s*(1.08+rand()*.5)
      const d=rand()*27,z=rand()*49-8
      bundle([at(.16,a,6),at(.33,a,17),[s*(79+rand()*15),101,z+16],
        [s*(76+rand()*9),71,z+5],[s*(71+d*.39),24+rand()*49,z+rand()*22]],19,9,s)
    }
  }
  for(let k=0;k<28;k++){
    const side=rand()<.6?-1:1
    const x=side*(29+rand()*32)
    bundle([[x*.18,187,56],[x*.53,178+rand()*15,84],[x-6,153,95-x*x*.004],
      [x+side*10,130,96-x*x*.004],[x+side*17,81+rand()*56,92-x*x*.006]],13,7,side)
  }
  for(let k=0;k<9;k++){
    const d=rand()*20-14
    bundle([[-31+d,181,48],[-26+d,169,80],[-27+d,140,93],[-15+d,114,103],
      [-14+d,91,101],[-21+d,55+rand()*27,99]],6,6,-1)
  }
  // Separated short flyaways catch the back light above the crown.
  for(let k=0;k<92;k++){
    const a=rand()*Math.PI*2,sign=Math.sign(Math.sin(a))
    bundle([at(.09,a,4),at(.03,a,13),at(.038,a+.32,15+rand()*18),
      at(.16,a+.71,18+rand()*15),at(.3,a+1.05,7)],5,6,sign)
  }
}
