import * as T from '/three/three.module.js'
import {depth,group} from './estate-craft.js'
import {noise} from './garden-craft.js'
import {surface} from './estate-surfaces.js'

const {cos,sin,abs,exp,PI}=Math
const {smoothstep}=T.MathUtils
const left=1800,right=4950,far=-500,near=665
const valley=y=>3390+sin(.0051*y)*194-71*cos(.012*y)
const peak=(v,w)=>exp(-((v/w)**2))

// Two folded ridges, separated by a gully that opens onto the trail at
// the river. Everything uses the same continuous height function, including
// roots and outcrops. The bank and the path share their original grade.
function elevation(x,y){
  const apron=smoothstep(613-y,0,297)
  const edge=smoothstep(Math.min(x-left,right-x),0,337)
  const range=smoothstep(615-y,30,955)
  const ridge=peak(x-2380-95*sin(y*.009),530)+peak(x-4270+175*sin(y*.006),655)
  const gully=peak(x-valley(y),166)
  const shelves=31*cos(x*.009+y*.025)+26*sin(x*.017-y*.023)
  const scree=11*cos(x*.045+y*.021)+7*sin(x*.029-y*.057)+5*sin(x*.092+y*.081)
  return -5.5+.865*edge*apron*Math.max(0,range*(316+194*ridge-174*gully)+
    (1-.69*gully)*(42+53*sin(.0041*x-.008*y)+shelves+scree))
}

function relief(a,p){
  const mesh=new T.PlaneGeometry(right-left,(near-far)/depth,128,98)
  mesh.rotateX(-PI/2)
  mesh.translate((left+right)/2,0,(near+far)/depth/2)
  const {position:pos,uv}=mesh.attributes
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i),z=pos.getZ(i)
    pos.setY(i,elevation(x,z*depth))
    uv.setXY(i,(x+.3*z)/235,(z-.3*x)/235)
  }
  mesh.computeVertexNormals()
  const normal=mesh.attributes.normal
  const rgb=new Float32Array(pos.count*3)
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i),z=pos.getZ(i),y=z*depth
    const dry=smoothstep(1-normal.getY(i),.045,.16)
    const field=.28+.14*sin(x*.008-z*.005)+.2*cos(x*.005+z*.014)
    const shade=.75+.18*cos(z*.008+x*.009)-.18*peak(x-valley(y),120)
    const grass=new T.Color(0xa7b465).lerp(new T.Color(0xe4b770),field)
    grass.lerp(new T.Color(0xeddbbb),dry).multiplyScalar(shade*1.7)
    grass.toArray(rgb,i*3)
  }
  mesh.setAttribute('color',new T.BufferAttribute(rgb,3))
  a.surfaces.upland=surface('duff',{rough:.91,normal:1.32})
  a.surfaces.upland.vertexColors=true
  a.piece(p,mesh,'upland',0xffffff,0,0,0,1,1,1)
  // Bake the soft penumbra into the hill itself. It follows the actual
  // gradient and is present even outside the camera's shadow frustum.
  return (x,z,radius,strength)=>{
    const dx=(right-left)/128,dz=(near-far)/depth/98
    const col=(x-left)/dx,row=(z-far/depth)/dz
    for(let j=Math.max(0,Math.floor(row-radius/dz));j<=Math.min(98,row+radius/dz);j++){
      for(let i=Math.max(0,Math.floor(col-radius/dx));i<=Math.min(128,col+radius/dx);i++){
        const d=Math.hypot((col-i)*dx,(row-j)*dz)/radius
        const factor=1-strength*(1-smoothstep(d,0,1))
        const n=3*(j*129+i)
        rgb[n]*=factor;rgb[n+1]*=factor;rgb[n+2]*=factor
      }
    }
  }
}

// Chipped sedimentary ledges. The bottom loop is wider so individual
// strata bed into the slope instead of balancing on their centre points.
function ledge(random){
  const geo=new T.BoxGeometry(2,2,2,3,2,3)
  const pos=geo.attributes.position
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i)
    const wear=.945-.087*y+.061*cos(x*4+y*3+z*3)
    const lip=.15*sin(5*x+7*z)+.12*cos(6*z-2*x)
    pos.setXYZ(i,x*(wear-z*z*.143)+.09*y,y*(1-.13*(x*x+z*z))+lip,
      z*(wear-x*x*.117)-.09*y)
    const uv=geo.attributes.uv
    uv.setXY(i,uv.getX(i)*.88+random*.21,uv.getY(i)*.7+random)
  }
  geo.computeVertexNormals()
  return geo
}

function cliffs(a,p){
  const rng=noise(913)
  const blocks=[ledge(.12),ledge(.77)]
  a.surfaces.outcrop=surface('pebbles',{normal:1.43,rough:.94})
  for(const [x,y,spread,size] of [[2220,82,251,92],[2880,-79,170,80],[4030,20,255,110],
    [4540,-147,160,111],[3710,257,240,66],[2500,446,209,56],[4410,488,225,63]]){
    for(let j=0;j<16;j++){
      const t=rng()*2-1
      const xx=x+spread*t,yy=y+52*sin(t*4)+rng()*36
      const scale=size*(.45+rng()*.7)*(1-.41*abs(t))
      const color=new T.Color(0xc5beaf).multiplyScalar(.67+rng()*.96)
      a.piece(p,blocks[j%2],'outcrop',color,xx,elevation(xx,yy)-scale*.06,yy/depth,
        scale*1.27,scale*(.44+.54*rng()),scale,.16,rng()*.84-.42,.24*rng()-.12)
    }
  }
}

// A real spray of leaves with gaps between twigs. Folded lobes catch the
// light separately. The woody centre is open to the light from below.
function spray(rng,birch){
  const xyz=[],uv=[],rgb=[],faces=[]
  function point(x,y,z,u,v,c){
    xyz.push(x,y,z);uv.push(u,v);rgb.push(c,c,c)
  }
  for(let j=0;j<6;j++){
    const yaw=j*2.4+.3*rng(),reach=.48+.41*rng(),rise=rng()*.88-.33
    for(let i=0;i<5;i++){
      const k=xyz.length/3,t=(i+1)/5
      const x=reach*t*cos(yaw),z=reach*t*sin(yaw),y=t*rise-.31*t*t+.15*sin(t*PI)
      const angle=yaw+(i%2?1:-1)*(.42+rng()*1.09)
      const size=(.28+.21*rng())*(birch?.83:1)
      const tilt=.31-rng()*.86,bank=(rng()-.5)*1.4
      const shade=.5+.54*t+.4*rise+.52*rng()
      function tip(u,v,h){
        point(x+size*(v*cos(angle)-u*sin(angle)),y+size*(v*tilt+h+u*bank),
          z+size*(v*sin(angle)+u*cos(angle)),.5+u*.77,.09+.8*v,shade*(.69+.51*v))
      }
      tip(0,0,0);tip(-.4,.35,.07);tip(0,.51,.21);tip(.43,.34,.04);tip(.07,1,-.12)
      faces.push(k,k+2,k+1,k,k+3,k+2,k+1,k+2,k+4,k+2,k+3,k+4)
      if(!birch){
        tip(-.54,.69,.01);tip(.56,.72,-.02)
        faces.push(k+1,k+2,k+5,k+2,k+3,k+6)
      }
    }
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  g.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
  g.setIndex(faces);g.computeVertexNormals()
  return g
}

function woodland(a,p,occlude){
  const r=noise(9331),tau=2*PI
  const sprays=[spray(r,false),spray(r,true)]
  const bark=new T.CylinderGeometry(.68,1,1,7,1,true)
  const twig=new T.CylinderGeometry(.27,1,1,4,1,true)
  const log=new T.CylinderGeometry(.8,1,1,10)
  const scar=new T.SphereGeometry(1,6,3)
  a.surfaces.paperBark=a.surfaces.bark.clone()
  a.surfaces.paperBark.color.setRGB(3.2,3.9,4.12)
  const canopy=a.surfaces.foliage.clone()
  canopy.vertexColors=true
  a.surfaces.autumn=canopy
  const base=(x,z,h=0)=>new T.Vector3(x,elevation(x,z*depth)+h,z)
  const shift=(p,t,d,h)=>new T.Vector3(p.x+d*cos(t),p.y+h,p.z+d*sin(t))
  const up=new T.Vector3(0,1,0)
  function limb(b,c,w,tint,geo=twig,material='bark'){
    const axis=c.clone().sub(b)
    const scale=new T.Vector3(w,axis.length()+w*.34,w)
    const q=new T.Quaternion().setFromUnitVectors(up,axis.normalize())
    a.piece(p,geo,material,tint,0,0,0,1,1,1).compose(b.clone().lerp(c,.5),q,scale)
  }
  function leaves(at,t,size,birch,hue,shade){
    const color=new T.Color(hue).multiplyScalar(shade*(.7+r()*.56))
    a.piece(p,sprays[+birch],'autumn',color,at.x,at.y,at.z,
      size,size*(.67+r()*.5),size*(.8+r()*.4),r()*.8-.36,t,r()*.64-.31)
  }
  function grow(x,y,h,birch){
    const origin=base(x,y/depth),yaw=tau*r()
    p.userData.windBase=origin.y
    const spread=birch?.24:.32
    const hue=birch?(r()<.7?0xffcf54:0xb1bd66):
      [0xe27736,0xcc4830,0xe69648,0x66a875,0x93b560][Math.floor(r()*5)]
    const paint=new T.Color(birch?0xb6b4a2:0xc9b399).multiplyScalar(birch?1:2.38)
    const width=h*(birch?.019:.031)
    occlude(x,y/depth,h*.48,.32)
    occlude(x,y/depth,6*width,.76)
    const knee=shift(origin,yaw,h*.011,h*.073)
    for(let j=0;j<5;j++){
      const t=yaw+j*1.257+r()*.45
      const root=shift(origin,t,width*1.82,0),toe=shift(root,t+.41,width*(1.8+r()*2.4),0)
      root.y=elevation(root.x,root.z*depth)+width*.09
      toe.y=elevation(toe.x,toe.z*depth)-3.8
      limb(knee,root,.58*width,paint,bark)
      limb(root,toe,.37*width,paint)
    }
    const line=[origin.clone().addScaledVector(up,-width),knee]
    for(let j=0;j<5;j++)line.push(shift(line.at(-1),yaw+sin(j*2.8)*1.8,h*(.025+r()*.04),h*.154))
    for(let j=0;j<6;j++){
      const w=width*[1.43,1,.85,.66,.5,.29][j]
      limb(line[j],line[j+1],w,paint,bark,birch&&j?'paperBark':'bark')
      if(birch&&j&&j<=4)for(let m=0;m<4;m++){
        const t=(m+sin(yaw+j+m)*.31+.52)/4,angle=sin(yaw+j*7+m*3)
        const point=line[j].clone().lerp(line[j+1],t)
        const mark=shift(point,PI/2-angle,w*(.97-.32*t),0)
        a.piece(p,scar,'matte',0x524c43,mark.x,mark.y,mark.z,w*(.48+.26*angle),.73,w*.19,.1,angle,.19*angle)
      }
    }
    for(let j=0;j<9;j++){
      const k=j/8,angle=yaw+2.4*j+r()*.38
      const start=line[2+Math.floor(j/2)]
      const span=(.73+.38*r())*h*spread*(1-.75*k**3)
      const fork=shift(start,angle,span*.56,h*(.08+.08*r()))
      const tip=shift(fork,angle+.57*r()-.31,span*.47,h*(r()*.15-.02))
      limb(start,fork,width*(.49-.34*k),paint,bark)
      limb(fork,tip,width*(.3-.2*k),paint)
      const radius=h*(.138+.054*r())*(1-.27*k)
      leaves(tip,angle,radius,birch,hue,.77+.73*k)
      const side=shift(fork,angle+(j%2?-1:1)*1.16,radius*.78,radius*(.99*r()-.22))
      limb(fork,side,width*.19,paint)
      leaves(side,angle+1,radius*.89,birch,hue,.6+.93*k)
    }
  }
  for(let row=0;row<7;row++)for(let col=0;col<15;col++){
    const x=left+93+col*209+(r()-.5)*131,y=far+58+row*154+r()*105
    if(abs(x-valley(y))<(y<140?130:208))continue
    const birch=sin(x*.008+y*.01)+r()>.8
    grow(x,y,205+r()*235,birch)
    if(birch&&r()<.29)grow(x+35,y+13,175+r()*109,true)
  }
  delete p.userData.windBase

  // Broken timber, scrub and tussocks gather around the outcrops and the
  // feet of the trees. Keep the route from the bridge free of props.
  const grass=new T.BufferGeometry(),blades=[],rgb=[],uv=[]
  a.surfaces.bentGrass=a.surfaces.foliage.clone()
  a.surfaces.bentGrass.vertexColors=true
  for(let i=0;i<24;i++){
    const t=i*2.4,u=cos(t),v=sin(t),d=.15+.45*r()
    const h=.3+.71*r(),b=.27+r()*.61
    blades.push(u*d-.05*v,-.16,v*d+.05*u,u*d+.05*v,-.16,v*d-.05*u,(d+b)*u,h,(d+b)*v)
    rgb.push(.21,.33,.26,.33,.35,.28,1.5,1.33,.96)
    uv.push(0,0,1,0,.5,1)
  }
  grass.setAttribute('position',new T.Float32BufferAttribute(blades,3))
  grass.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
  grass.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  grass.computeVertexNormals()
  const chips=ledge(.43)
  for(let i=0;i<215;i++){
    const x=left+85+2950*r(),z=(r()*786-191)/depth
    if(abs(x-valley(z*depth))<145)continue
    const o=base(x,z)
    if(i%9===0){
      const t=tau*r(),s=8+8*r(),end=shift(o,t,118+97*r(),0)
      o.y+=s*.68;end.y=elevation(end.x,end.z*depth)+s*.53
      limb(o,end,s,0xb59672,log)
      for(let k=1;k<4;k++){
        const joint=o.clone().lerp(end,k/4)
        limb(joint,shift(joint,t+k*1.91,21+r()*22,16+r()*27),s*.39,0x997753)
      }
    }
    if(i%3===0)for(let j=0;j<4;j++){
      const q=base(x+65*r(),z+57*r()),s=8+r()*26
      a.piece(p,chips,'outcrop',0xa7af9a,q.x,q.y,q.z,s,s*.67,s*.93,.4,tau*r(),.14)
      occlude(q.x,q.z,s*2.4,.55)
    }
    for(let j=0;j<7;j++){
      const q=base(x+136*r()-68,z+115*r()-58),s=13+r()*26
      a.piece(p,grass,'bentGrass',i%3?0x788044:0xb7a262,q.x,q.y,q.z,s,s,s,0,r()*tau)
      if(j<2)leaves(q.addScaledVector(up,s*.35),r()*tau,s*1.51,true,i%4?0x81a756:0xd69442,.89)
    }
  }
}

export function hills(a,yard){
  const p=group(yard)
  p.name='Wooded hills'
  const occlude=relief(a,p)
  cliffs(a,p)
  woodland(a,p,occlude)
}
