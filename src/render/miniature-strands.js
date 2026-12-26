import * as T from '/three/three.module.js'
import {oval} from './sculpt.js'
import {keeperHair} from './keeper-fit.js'

const {lerp}=T.MathUtils,bell=x=>Math.exp(-x*x)
// Hair curves in skull space, with independent roots, curl and tapered ends.
export function dailyHair(head,id){
  const silver=id==='dad',pinned=id==='mom',visitor=id==='gu'
  let hash=71803
  const noise=()=>((hash=(Math.imul(hash,1664525)+1013904223)>>>0)/4294967296)
  const rand=()=>noise()*2-1
  const positions=[],colors=[],indices=[],normals=[]
  const V=(x,y,z)=>new T.Vector3(x,y,z)
  function bunch(points,width,count,steps=16,amount=1,grey=0){
    // The daily camera only resolves a few pixels per lock. Thin the
    // interior strips and keep their coverage for the portrait card.
    count=Math.ceil(count*.68)
    steps=Math.max(9,Math.round(steps*.75))
    amount*=pinned?.84:visitor||silver?1.04:1.23
    const arc=new T.CatmullRomCurve3(points.map(p=>V(...p)))
    const poly=arc.getPoints(steps)
    const along=[],out=[],across=[]
    for(let j=0;j<=steps;j++){
      const t=poly[Math.min(j+1,steps)].clone().sub(poly[Math.max(0,j-1)]).normalize()
      const n=poly[j].clone().sub(V(0,115,-11)).normalize()
      const b=V().crossVectors(t,n).normalize()
      if(j&&across[j-1].dot(b)<0)b.negate()
      along.push(t);across.push(b);out.push(n)
    }
    const hue=.82+.28*noise()
    for(let i=0;i<count;i++){
      const free=i%7===0
      const u=rand(),v=rand(),frizz=free?3.8:1.75,phase=6.28*noise(),fork=rand()
      const luster=(.58+noise()*.78)*hue,shine=noise()*noise()
      const size=free?.32+noise()*.37:(i%3===0?2.35:1.23)*(.68+noise()*.65)*amount
      // Salt and pepper in the bun, more silver around the face. Keep the
      // roots darker than the lengths so the hair still reads as layers.
      const frost=silver?.32+.68*noise():pinned?
        Math.min(1.12,.14+.79*shine+.62*grey+.12*fork):grey*(.27+.73*shine)
      const taper=rand()*7.5,roll=.3*rand()
      for(let j=0;j<=steps;j++){
        const f=j/steps,s=Math.sin(f*3.14159),a=across[j],n=out[j]
        const radius=width*(.58+.42*s)*(1-.75*f*f*f)
        const w=size*(.48+.52*Math.sin(f*2.4+.25))*(1-.972*f**4)
        const drift=u*radius+fork*frizz*f*f*2+frizz*Math.sin(f*5+phase)*(.3+f*.47)
        const lift=radius*(.49*v-.23*u*u)+frizz*(free?1.47:.52)*s+Math.sin(phase+f*7)*1.26
        const p=poly[j].clone().addScaledVector(a,drift).addScaledVector(n,lift).addScaledVector(along[j],taper*f*f)
        const light=Math.max(0,n.y*.76+n.x*.41+n.z*.3)
        const gloss=bell((f-.42-roll)/.17)*(.35+.65*light)
        const val=(.009+.013*light+.014*s+.036*gloss+.014*shine)*luster*(1+.34*lift/width)
        const glint=gloss*shine*.018+.013*Math.max(0,-n.x*.7-n.z)
        const k=positions.length/3
        for(const sign of [-1,1]){
          const vertex=p.clone().addScaledVector(a,sign*w).addScaledVector(n,sign*w*roll)
          positions.push(...vertex.toArray())
          normals.push(n.x+a.x*roll,n.y+a.y*roll,n.z+a.z*roll)
          const attenuation=.42+.29*light+.12*s+.29*shine*gloss
          const base=pinned?.076+.31*light+.093*s:.044+.25*light+.075*s
          const value=val*attenuation*(pinned?.82:1)+frost*base*luster,edge=glint*.81
          const silverTint=pinned?Math.min(1.1,frost+.48):frost
          colors.push(value+edge*.7,(.69+.18*silverTint)*value+edge*.8,(.56+.25*silverTint)*value+edge)
        }
        if(j)indices.push(k-2,k-1,k,k,k-1,k+1)
      }
    }
  }
  // A continuous layer covers the occiput under the side sweeps. The
  // strands end at the bun, a clipped nape or the edge of the collar.
  const depth=pinned?105:116
  for(let i=0;i<51;i++){
    const a=i*.053-1.325,s=Math.sin(a),c=Math.cos(a)
    const h=rand()*7,x=s*(pinned?84:87),z=-19-c*depth
    const tip=(pinned?54:silver?18:visitor?4:15)+34*s*s+h
    bunch([[x*.23,183,-54],[x*.47,193+h,-20-c*72],
      [x*.83,163+h,z+c*13],[x,119+h,z],[x*.98,85+h,z+c*4],
      [x*.89,56+h+18*s*s,z+c*9],[x*(pinned?.59:.8),tip,z+21]],11,14,18,1,.09)
  }
  if(pinned)looseBun(head,bunch,rand)
  else if(silver||visitor){
    const part=silver?41:-30
    const lift=silver?2:6
    const radius=silver?87:91
    const temple=(y,z)=>radius*Math.sqrt(Math.max(.08,1-((z+19)/depth)**2-((y-106)/116)**2))
    const crest=(x,z)=>108+(100+lift)*Math.sqrt(Math.max(.06,1-((z+19)/depth)**2-(x/radius)**2))
    for(const side of [-1,1]){
      const long=side*part<0
      // Asymmetrical part. Stagger the roots and tips. Each crest leads
      // into the next instead of going straight down over the temple.
      for(let i=0;i<43;i++){
        const t=i/42,h=rand()*6,z=65-t*133+rand()*4
        const u=part*(1-t*.8),m=side*(long?13:42)
        const roll=(long?18:9)*Math.exp(-t*4)+lift+h
        const x=side*(54-16*t*t)
        const a=z+8-26*t,b=z-8-30*t
        const y=137+16*t+11*Math.sin(3*t)+h
        const end=102+rand()*8+8*Math.sin(t*5)
        const q=lerp(18,-111,t),r=lerp(-24,-133,t)
        bunch([[u+rand()*3,crest(u,z)-12,z],
          [lerp(u,m,.44),crest(lerp(u,m,.44),z+5)+roll,z+6],
          [m,crest(m,a)+roll*.72+(long?2:12),a+5*Math.sin(12*t)],
          [x,crest(x,b)+roll*.45,b],
          [side*temple(y,q),y,q],
          [side*temple(end,r),end,r],
          [side*temple(end-17,Math.max(-126,r-38))*.94,end-17,Math.max(-126,r-38)]],
          10+rand()*2,15,25,.94,visitor?.02+.13*noise():0)
      }
      for(let i=0;i<21;i++){
        const t=i/20,r=rand()*5,z=49-107*t,y=87+32*t+r
        const bottom=visitor?52+rand()*18:75+r
        const tip=Math.max(-122,z-109)
        bunch([[side*52,141,z],[side*temple(y+33,z+6),y+33,z+6],
          [side*(temple(y+7,z-5)+r*.3),y+7,z-5],
          [side*(temple(y+1,z-42)+r*.5),y+1,z-42],
          [side*temple(89+r,z-65),89+r,z-65],
          [side*temple(bottom,tip)*.93,bottom,tip]],9,13,22,.84,visitor?.22:.13)
      }
      // A few silver arcs trace the hairline into the swept-back waves.
      for(let j=0;j<12;j++){
        const t=j/11,r=rand()*4
        const y=(silver?157:154)+13*t+r+lift
        const u=side*(long?4:42)
        bunch([[part+rand()*4,148,49],[lerp(part,u,.6),y+18,81-t*12],
          [side*(long?26:53),y+21-13*(long?0:1),88-t*14],
          [side*63,y-8,64-12*t],[side*76,130+r+14*t,55-13*t],
          [side*86,110+16*t+r,30-8*t],[side*89,105+11*t+r,1],[side*84,103+r,-39]],
          7,11,27,.84,visitor?.06+.14*noise():.12)
      }
      for(let i=0;i<13;i++){
        const z=rand()*7,r=rand()*8,t=i/12
        const sweep=long?29:51,arch=174+lift+10*t+r
        const frost=visitor?.12+.21*t:0
        bunch([[part,149,54],[part+side*14,arch,76+z],
          [side*sweep,arch+4,81+z],[side*66,arch-24,73+z],
          [side*(81+4*t),128+r+23*t,62+z*.4],[side*(88+3*t),115+r+16*t,38],
          [side*90,99+r+16*t,14],[side*86,104+9*t,-32],
          [side*71,87+r,-83]],5,8,28,.57,frost)
      }
      // Fine hair around the part softens the hard ends of the denser locks.
      for(let i=0;i<17;i++){
        const r=rand(),t=i/16
        const front=silver?159:149
        const crown=front+14*t+4*r
        const x=side*(long?29:51)
        const streak=visitor?.09+.27*t:0
        bunch([[part+r*6,front-12,53],[part-5*side,crown,73+3*r],
          [lerp(part,x,.63),crown+15+4*r,85+t*3],
          [x,crown+18,84+5*r],[side*62,crown-4,72+4*r],
          [side*(78+3*r),128+8*t+5*r,58],[side*84,92+13*t+6*r,32],
          [side*81,74+12*t+5*r,16]],4,8,24,.47,streak)
      }
      // Trace the receding hairline forwards at the root, then turn back
      // over the temple. Vary the start height to avoid a cut-out fringe.
      for(let i=0;i<24;i++){
        const t=i/23,x=side*(9+60*t),r=rand(),j=rand()
        const y=(silver?163:148)-29*t*t+r*2.6
        const z=68-36*t*t
        const dx=side*(long?16:12)
        const high=silver?24:15
        bunch([[x,y-1,z-8],[x+dx*.24,y+4,z+6],[x+dx*.84,y+high,z+7+j*4],
          [x+dx,y+high+13,z-14],[x+dx*.91,y+high+18,z-37],
          [x+dx*.65,y+high+10,z-63]],4.5,8,22,.4,.07+.24*t)
      }
      if(visitor){
        for(let i=0;i<3;i++){
          const d=rand()*6
          bunch([[side*64,152,62],[side*82,121,53+d],[side*77,94,40+d],
            [side*74,74,28+d],[side*78,54,30+d],[side*70,29+d,33+d]],3,5,24,.31,.19)
        }
        for(let j=0;j<19;j++){
          const z=21-j*5,h=rand()*15,x=side*(85+rand()*5)
          bunch([[x*.7,154,z],[x,138+h,z+9],[x*1.09,98+h,z-7],
            [x*1.07,75+h,z-20],[x*.92,52+h,z-16],[x*.79,34+h,z-25]],8,11,19,.85,.23+noise()*.23)
        }
      }
    }
    if(visitor){
      for(const side of [-1,1]){
        for(let i=0;i<9;i++){
          const x=side*(84+rand()*4),r=rand()
          bunch([[side*67,144,46],[x,128+r*6,52],[x+side*5,111+r*5,17],
            [x+side*4,98+r*7,-24],[side*81,79+r*5,-66],[side*64,44,-89]],5,10,21,.65,.45+.36*noise())
        }
      }
      // Broken forelock and receding temples, clear of the eyebrows.
      for(let j=0;j<8;j++){
        const r=rand(),d=rand()*6
        bunch([[-35,155,61],[-25+d,187,89],[8+d,185,105],[39+d,154,99],
          [57+d,127,82],[65+d,102+r*14,68]],6,10,24,.78,.16)
      }
      bunch([[-24,150,74],[-20,181,95],[-3,153,103],[-1,128,97],[-12,101,92]],4,10,20,.5,.08)
    }
  }else{
    // Crown flows from a short broken left part. Front and back ridges overlap.
    for(const side of [-1,1]){
      for(let i=0;i<30;i++){
        const t=i/29,z=87-185*t
        const cy=113+101*Math.sqrt(Math.max(.1,1-((z+12)/115)**2))
        const end=112+21*Math.sin(5*t)+rand()*10
        const spread=side*(86-29*t**3+5*rand())
        const bump=rand()*5
        bunch([[-25+rand()*7,cy-16,z],[-17+side*18,cy+8+bump,z+9],
          [side*48,cy-2+bump,z+6+5*rand()],
          [spread*.94,lerp(cy,end,.52)+13,z-4],[spread*1.12,end+8,z-20],
          [spread*1.04+rand()*5,end-18+rand()*10,z-34]],10,15)
      }
      for(let i=0;i<25;i++){
        const t=i/24,z=68-t*149,x=side*(91-16*t*t)
        const y=112+rand()*12,j=rand()*7
        bunch([[x*.79,149,z],[x*.96,150+j,z+2],[x*1.06,130+j,z-7],
          [x*1.04,y,z-23],[x+side*j,y-24-z*.18,z-42+rand()*12]],8,13)
      }
      for(let i=0;i<19;i++){
        const t=i/18,a=t*1.23,x=side*Math.sin(a)*83,z=-12-115*Math.cos(a)
        const y=41+rand()*16+24*t
        bunch([[x*.63,164,z*.72],[x*.94,148,z],[x*1.18,110,z-3],
          [x*1.13,74,z-6],[x*1.07+rand()*7,y,z+5*rand()],[x+rand()*10,y-23,z+17+rand()*9]],10,14)
      }
    }
    // Front waves have S-shaped paths. Ends split above the temple and one falls over a brow.
    for(let i=0;i<14;i++){
      const t=i/13,j=rand()*5
      bunch([[-33+6*rand(),157,56-30*t],[-22,198+22*t+j,82-26*t],[19,196+21*t+j,99-26*t],
        [53,168+21*t,85-22*t],[72+8*t,142+15*t,70-14*t],
        [87+9*t,122+22*t+j,48-22*t],[94+8*t,114+20*t+j,31-11*t]],10,16,21)
    }
    for(let i=0;i<12;i++){
      const j=rand()*9,t=i/11
      bunch([[-21,161,62-33*t],[-43,188+j+19*t,85-26*t],[-68,168+19*t,85-21*t],
        [-79,136+23*t,75-18*t],[-94,120+18*t,51-12*t],[-99,113+j+14*t,39-16*t]],9,17,20)
    }
    for(const a of [
      [[-32,166,62],[-32,184,98],[-9,153,106],[-12,119,99],[0,92,97]],
      [[-34,166,61],[-49,171,97],[-63,141,92],[-52,106,86],[-61,87,78]],
      [[-26,176,62],[-29,203,86],[8,179,109],[32,153,104],[50,118,88],[67,101,69]],
      [[-31,164,71],[-17,178,100],[-2,139,106],[-4,123,102],[5,113,99]],
      [[12,178,68],[34,174,101],[52,148,92],[65,134,82],[78,121,67]]
    ])bunch(a,6.2,19,22,.68)

    // Outside layer: split the sweep over the part; temples bend towards the ears.
    for(const s of [-1,1]){
      for(let i=0;i<16;i++){
        const t=i/15,r=rand(),z=68-126*t
        const ab=Math.sqrt(1-((z+12)/116)**2)
        const cy=115+ab*103,hang=102+18*rand()+19*t
        bunch([[-19,cy-16,z+3],[-19+24*s,cy+4+9*r,z+23],
          [47*s,cy+8+9*r,z-4],[83*s*ab,cy-19+7*r,z-22],
          [(94+4*r)*s,154-26*t+16*r,z-31],[s*(96-15*t+8*r),hang,z-54-11*r],
          [s*(88-24*t+10*r),hang-14-12*t,z-67-8*r]],6+noise()*4,9,24,.63)
      }
      for(let i=0;i<12;i++){
        const t=i/11,z=82-78*t,j=rand()*10
        bunch([[58*s,150,z-10],[s*(80+j*.4),157+j,z+3],[s*(91+j*.6),138+j,z-12],
          [s*(94+j*.8),124+j,z-35],[s*(100+j*.55),100+j,z-58],[s*(91+j),86+j,z-66]],5.3,8,18,.6)
      }
    }
    for(let i=0;i<11;i++){
      const a=rand(),b=rand()
      bunch([[-33,160,52],[-29+7*b,202+a*10,77],[8,217+9*a,89+7*b],
        [42,189+13*a,101+8*b],[69,165+13*a,86+8*b],[89+7*a,137+19*a,61+9*b],
        [95+6*b,122+13*a,51+8*b]],6,9,22,.6)
    }
  }
  // The close camera splits these exact locks into individual fibres.
  if(!head)return {positions,colors,indices}
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  geometry.setIndex(indices)
  head.add(keeperHair(geometry,normals))
}

// Grow short whiskers from points on the actual deformed triangles. Skip
// the mouth, nostrils and inward faces. No independent floating beard card.
export function beard(head,face,grey){
  const {position,normal}=face.geometry.attributes
  const triangles=face.geometry.index.array,points=[],colors=[]
  const p=new T.Vector3(),q=new T.Vector3(),n=new T.Vector3()
  const root=new T.Color(grey?0x4d4035:0x241811)
  const tip=new T.Color(grey?0xddd0be:0x958778)
  let seed=3298
  const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
  for(let k=0;k<triangles.length;k+=3){
    const i=triangles[k]
    if(position.getY(i)>51||position.getY(i)<-41||position.getZ(i)<7)continue
    n.fromBufferAttribute(normal,i)
    if(n.z<.07)continue
    p.fromBufferAttribute(position,i)
    const area=q.fromBufferAttribute(position,triangles[k+1]).distanceTo(p)*q.fromBufferAttribute(position,triangles[k+2]).distanceTo(p)
    const count=Math.min(18,Math.floor(area*(grey?1.4:.67)+random()))
    for(let j=0;j<count;j++){
      const u=Math.sqrt(random()),v=random()
      p.fromBufferAttribute(position,i).multiplyScalar(1-u)
      p.addScaledVector(q.fromBufferAttribute(position,triangles[k+1]),u*(1-v))
      p.addScaledVector(q.fromBufferAttribute(position,triangles[k+2]),u*v)
      const x=Math.abs(p.x),y=p.y
      const lip=x<32&&y>11-(grey?.02:.15)*x+random()*2&&y<25-(grey?.09:.28)*x+random()*2&&p.z>74
      const edge=(grey?-20:-22)+.008*x*x
      if(!lip&&(y>edge+random()*12||y< -37||x>70||p.z<20))continue
      const falloff=T.MathUtils.smoothstep(edge-y+11,0,17)*(1-T.MathUtils.smoothstep(x,54,70))
      if(random()>(lip?(grey?.26:.2):(grey?.16:.049)*falloff))continue
      const length=(.5+.65*random())*(grey?lip?5:3.5:lip?3:1.8)
      const shade=tip.clone().lerp(root,random()**.34)
      p.addScaledVector(n,.2)
      points.push(p.x,p.y,p.z)
      p.addScaledVector(n,.53+random())
      points.push(p.x+Math.sign(p.x)*(lip?length*.73:.62)+random()-.5,p.y-length,p.z+.3)
      colors.push(...root.toArray(),...shade.toArray())
    }
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(points,3))
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  head.add(new T.LineSegments(geometry,new T.LineBasicMaterial({vertexColors:true,transparent:true,opacity:grey?.115:.28,depthWrite:false})))
}

// From an off-centre part, carry the hair over the temples and gather it
// low behind the ears. Only a few grey strands follow the front wave.
function looseBun(head,bunch,rand){
  const crest=(x,z)=>105+102*Math.sqrt(Math.max(.1,1-((z+14)/109)**2-(x/89)**2))
  for(const s of [-1,1]){
    for(let j=0;j<34;j++){
      const t=j/33,z=69-142*t+rand()*4,h=rand()*5
      const part=24-29*t,side=s*(52-12*t*t)
      const x=s*(77-39*t*t),depth=35-147*t
      const end=29-37*t
      bunch([[part+rand()*3,crest(part,z)-10,z],
        [part+16*s,crest(part+16*s,z)+7+h,z+2],
        [side,crest(side,z-8)+8+h,z-8],
        [x,149+h+12*t,depth],[s*(86-32*t*t),121+h,depth-32+17*t],
        [s*(78-43*t),96+3*h,-56-64*t],[s*(57-25*t),76+1.2*h,-102+t*3],
        [s*end,66,-116]],11,18,24,.92,.19+.19*t)
    }
    for(let i=0;i<16;i++){
      const u=i/15,h=rand()*6
      const z=42-67*u
      bunch([[68*s,139,z],[s*(79+5*u),121+h,z+9],
        [s*(82+7*u),103+h,z-16],[s*85,94+h,z-44],
        [s*67,78+h,-84-u*6],[s*39,66+h,-112],[s*24,61,-122]],
        8,12,22,.81,.31+.19*u)
    }
    // Sweep the shorter right side back a little earlier. The left ribbon
    // dips over the temple before it lifts again to reveal the ear.
    for(let i=0;i<20;i++){
      const f=i/19,j=rand()*5,r=rand()*4
      const start=27-9*f,roll=16*f+j,l=s<0?1:0
      const x=s*(41+9*f-17*l)
      bunch([[start+r,154+f*12,57-19*f],
        [start+(12+9*l)*s,166+roll+2*l,72-12*f],[x,166+roll-3*l,75-9*f+9*l],
        [s*(57+8*f-8*l),148+roll-5*l,67-4*f+11*l],
        [s*(68+13*f),124+roll+9*(1-l),59+r+6*l],
        [s*(79+10*f),112+roll-5*l,43+r],
        [s*(86+6*f),107+roll-3*l,10+r],
        [s*(85+6*f),102+roll,-32],[s*67,88+j,-84],[s*41,68,-112]],
        7,14,28,.86,f<.24?.54:.18+.03*r)
    }
    for(let j=0;j<12;j++){
      const t=j/11,d=rand()*5
      bunch([[s*42,159,47],[s*66,142+d,56-22*t],
        [s*79,122+d,47-22*t],[s*83,99+d,21-22*t],
        [s*85,99+d,-15-20*t],[s*76,93+d,-58-17*t],[s*59,80,-90]],
        8,12,23,.76,.37+t*.21)
    }
    for(let i=0;i<9;i++){
      const f=i/8,r=rand()*6
      const left=s<0?1:0
      bunch([[25+r,155,61],[24+s*(13+10*left),165+15*f,76+7*left],
        [s*(46-15*left),156+r+13*f-6*left,76-5*f+12*left],
        [s*(57+9*f-7*left),131+r+12*f,71+9*left],
        [s*(63+7*f),114+r,68],[s*(77+f*4),98+r,46],[s*82,81+r,30]],
        4,8,24,.49,i<3?.95:.33)
    }
    for(let i=0;i<4;i++){
      const r=rand()*4
      bunch([[s*78,115,39],[s*74,99,44+r],[s*73,78,35+r],
        [s*75,60,34+r],[s*72,44+r,31],[s*72,38+3*r,25+r]],2.3,5,21,.19,.31)
    }
  }
  // Short roots bridge the gap between the crown and the swept fringe
  // in profile, staying behind the longer silver locks.
  for(let i=0;i<23;i++){
    const f=i/22,x=-32+68*f,d=rand()*2,drop=.006*x*x
    const s=x>22?1:-1
    bunch([[x,162-drop,52+d],[x,168-drop,68+d],
      [x+5*s,177-drop,65+d],[x+10*s,189-drop,51+d],
      [x+15*s,194-drop,28+d],[x+20*s,191-drop,6+d]],4,8,17,.66,.12)
  }
  // Loose waves at the long side of the part break up the hairline.
  for(let i=0;i<7;i++){
    const d=rand()*4,f=i/6
    bunch([[24+d,155,61],[13,159+10*f,80],[-16+d,152+8*f,91],
      [-38+d,138+7*f,88],[-48-d,123+6*f,82],[-52+d,111+5*f,78],
      [-65+d,94+9*f,62],[-68+d,86+3*d,55]],3,7,25,.32,i%3?.18:.61)
  }
  if(head)oval(head,0x524c48,0,61,-114,44,43,43)
  for(let j=0;j<39;j++){
    const a=2.4*j,c=Math.cos(a),s=Math.sin(a),r=rand()*4
    bunch([[14*c,74+22*s,-95],[46*c,62+45*s,-108],[46*c-13*s,60+46*s+15*c,-139],
      [36*c-24*s,58+31*s+23*c,-154+r],[9*c-23*s,57+7*s+28*c,-160+r],
      [0,58,-154]],9,16,20,.96,.05)
  }
}
