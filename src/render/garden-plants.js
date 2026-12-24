import * as T from '/three/three.module.js'
import {paint,v,noise,group} from './garden-craft.js'

const {sin,cos,PI}=Math
function bittenEdges(){
  return paint(512,c=>{
    c.fillStyle='#fff';c.fillRect(0,0,512,512)
    const r=noise(32)
    for(const [x,y,size] of [[505,252,28],[413,305,18],[375,321,9],[65,123,25],[111,182,8],[482,93,23],[50,380,14]]){
      for(let i=0;i<16;i++){
        c.fillStyle='#000'
        c.beginPath();c.arc(x+(r()-.5)*size*1.6,y+(r()-.5)*size,size*(.24+r()*.42),0,PI*2);c.fill()
      }
    }
  })
}
export function flora(a){
  const {material,mesh,ball,rod,line,shade}=a
  const map=new T.TextureLoader().load('/art/garden/leaf.webp')
  map.colorSpace=T.SRGBColorSpace;map.anisotropy=8
  const leafColors=[0x97b8da,0xb3b19e,0x88a0d7,0xa3b0bc,0x7e89a1]
  const leaves=leafColors.map((tint,i)=>material('leaf'+i,tint,{
    map,bumpMap:map,bumpScale:.00048,roughness:.52,side:T.DoubleSide,vertexColors:true,
    alphaMap:i===3?bittenEdges():null,alphaTest:.54
  }))
  const wax=material('dew',0x85b9bc,{roughness:.07,metalness:.08,transparent:true,opacity:.36,depthWrite:false})
  const water=material('bead',0x83b9c5,{roughness:.06,transparent:true,opacity:.25,depthWrite:false})
  const glint=material('reflectedSky',0xd8f8ff,{emissive:0x63899b,roughness:.12})
  const base=new Map()
  function blade(style){
    if(base.has(style))return base.get(style)
    const geo=new T.PlaneGeometry(1,1,32,56)
    const {position:p,uv}=geo.attributes
    const colors=[]
    for(let i=0;i<p.count;i++){
      const t=uv.getY(i),u=uv.getX(i)*2-1,edge=Math.abs(u)
      const vein=sin(44*t-5*edge)
      const width=.055+.94*Math.pow(sin(PI*t),.59)*(.84+.38*t)
      const wave=style===1?.74+.28*sin(t*38):style===2?.86+.16*sin(t*27)+.068*vein:1+.037*vein+.016*sin(t*107+u*2)
      const crinkle=.021*vein*u*u+.014*sin(t*121-13*edge)*edge**5+.037*sin(t*10)*u
      const h=.45*t+.18*sin(t*3.56)+.14*u*u*width+crinkle+.012*vein*edge+.009*Math.exp(-u*u*61)
      p.setXYZ(i,.393*u*width*wave,h,t+.054*edge*edge*width)
      const tone=.45+.49*Math.sqrt(t)+.13*edge+.05*vein
      colors.push(tone,tone,tone*.94)
    }
    geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
    geo.computeVertexNormals()
    base.set(style,geo)
    return geo
  }
  // The caterpillar has a continuous tapered skin, with paired markings and
  // prolegs on the side facing the underside of the leaf.
  const grub=new T.PlaneGeometry(1,1,24,120)
  const {position:points,uv:coords}=grub.attributes
  const shades=[]
  const path=t=>v((t-.5)*.318,-sin(PI*t)*.011+.009*t,sin(t*5)*.031)
  const girth=t=>.026*(.83+.24*sin(t*PI))*(1-.093*cos(t*24*PI))*Math.min(1,Math.sqrt(Math.min(t,1-t)*33))
  for(let i=0;i<points.count;i++){
    const u=coords.getX(i)*2*PI,t=coords.getY(i),p=path(t),r=girth(t)
    points.setXYZ(i,p.x,p.y+cos(u)*r,p.z+sin(u)*r)
    const seam=cos(t*24*PI)
    const stripe=Math.exp(-Math.pow((Math.abs(sin(u))-.72)*14,2))
    const shade=.85-.16*seam+.09*Math.sin(767*t+sin(38*u))
    shades.push((.33+stripe*.61)*shade,(.55+stripe*.36)*shade,(.054+stripe*.14)*shade)
  }
  grub.setAttribute('color',new T.Float32BufferAttribute(shades,3))
  grub.computeVertexNormals()
  const shell=material('shell',0xbac286,{vertexColors:true,roughness:.44,side:T.DoubleSide})
  function bug(parent){
    const body=group(parent)
    body.userData.part='bug'
    mesh(body,grub,shell)
    const head=path(.963)
    ball(body,0x744716,head.x,head.y,head.z,.022,.021,.019)
    for(const side of [-1,1]){
      ball(body,0x201505,head.x+.012,head.y-.012,head.z+.012*side,.004)
      for(let i=1;i<=11;i++){
        const t=(i-.5)/12,p=path(t),r=girth(t)
        ball(body,0x534519,p.x,p.y-r*.75,p.z+side*r*.66,.002)
        if(i===2||i>4&&i<9||i>=10){
          const foot=p.clone().add(v(.006,.031,.021*side))
          rod(body,0x9f833e,p,foot,.006,.0025)
        }
      }
    }
    return body
  }
  function clutch(parent){
    const patch=group(parent)
    patch.userData.part='eggs'
    for(let i=0;i<6;i++){
      const x=.024*(i%3-1)+.006*(i%2),z=.026*(Math.floor(i/3)-.5)
      const egg=ball(patch,i%2?0xf3cc72:0xeebb60,x,0,z,.0108,.014,.0108)
      egg.rotation.z=.16*sin(i*4)
      ball(patch,0xc49248,x,-.013,z,.004,.0016,.004)
    }
    return patch
  }
  function leaf(root,index,id,damaged=false,wild=false,tomato=false,bitten=false,bed){
    const obj=group(root)
    obj.userData.part=wild?'weed':'leaf'
    obj.userData.leaf=id
    const panel=mesh(obj,blade(wild?1:tomato?2:0),leaves[damaged||bitten?3:wild?1:tomato?4:index%3])
    const r=noise(index*32+7)
    const vein=Array.from({length:10},(_,i)=>{
      const t=i/9
      return v(0,.45*t+.18*sin(t*3.56),t)
    })
    rod(obj,0xb2c379,v(0,-.04,-.03),vein[2],.019,.007)
    if(!wild){
      line(obj,0xc9db94,vein,.0036,18)
      for(let j=0;j<5;j++){
        const vertex=34+Math.floor(r()*53)*33+Math.floor(r()*29)
        const pt=v().fromBufferAttribute(panel.geometry.attributes.position,vertex)
        const size=r()**2*.017+.004
        const drop=id*5+j
        if(bed?.wiped.includes(drop))continue
        const bead=group(obj,pt.x,pt.y+size*.18,pt.z)
        Object.assign(bead.userData,{part:'dew',droplet:drop})
        bead.quaternion.setFromUnitVectors(v(0,1),v().fromBufferAttribute(panel.geometry.attributes.normal,vertex).negate())
        bead.scale.setScalar(size)
        ball(bead,water,0,0,0,1,.76,1).castShadow=false
        ball(bead,glint,-.44,.64,-.25,.22,.064,.105).castShadow=false
      }
    }
    if(damaged){
      const worm=bug(obj)
      worm.position.set(.044,.383,.704)
      worm.rotation.y=.31
    }
    if(bed?.eggs&&id===0){
      const patch=clutch(obj)
      // Follow the underside of the original blade, not the moving insect.
      const vertex=8*33+11
      const normal=v().fromBufferAttribute(panel.geometry.attributes.normal,vertex)
      patch.position.fromBufferAttribute(panel.geometry.attributes.position,vertex).addScaledVector(normal,.015)
      patch.quaternion.setFromUnitVectors(v(0,-1),normal)
    }
    return obj
  }
  const tomatoGeo=new T.SphereGeometry(1,56,34)
  const fp=tomatoGeo.attributes.position
  for(let i=0;i<fp.count;i++){
    const x=fp.getX(i),y=fp.getY(i),z=fp.getZ(i)
    const a=Math.atan2(z,x),r=Math.hypot(x,z)
    const lobe=.067*cos(7*a+.57*sin(a*3))*(.45+.55*y*y)
    const radius=1+lobe+.018*sin(3*a)+.061*y
    fp.setXYZ(i,x*radius,y*(1-.29*Math.exp(-r*r*11)+lobe*r),z*radius)
  }
  tomatoGeo.computeVertexNormals()
  const skin=paint(256,(c,n)=>{
    const color=c.createLinearGradient(0,0,0,n)
    for(const [pos,tint] of [[0,'#c48643'],[.22,'#ffddaa'],[.54,'#fff5e9'],[1,'#bd8777']])color.addColorStop(pos,tint)
    c.fillStyle=color;c.fillRect(0,0,n,n)
    const r=noise(630)
    for(let i=0;i<7000;i++){
      c.fillStyle=r()<.5?'#9b614218':'#ffffff65';c.fillRect(r()*n,r()*n,r()*2,r()*3)
    }
  })
  function crop(parent,b,i,scale){
    const tomato=b.seed==='tomato'
    const g=group(parent)
    g.name='crop'
    g.scale.setScalar(scale)
    const ripe=b.growth>=100
    const random=noise(32+i)
    shade(g,0,.018,0,.72)
    if(tomato){
      rod(g,'wood',v(-.09,-.01,-.08),v(-.04,1.17,-.16),.022,.018)
      line(g,0x536128,[v(),v(.065,.38,.04),v(-.02,.68,-.056),v(.03,.97,-.08)],.019)
      for(const h of [.38,.74])a.ring(g,0xac7f47,0,h,-.05,.105,.008)
      for(let j=0;j<3;j++){
        const sequence=[1,0,2],picked=b.trusses||0
        if(sequence.indexOf(j)<picked)continue
        const mature=ripe&&sequence[picked]===j
        const x=[-.16,.115,.064][j],y=[.41,.47,.77][j],z=[.14,.22,.12][j]
        const fruit=group(g,x,y,z)
        fruit.userData.part=mature?'fruit':'green'
        rod(fruit,0x61752d,v(0,.11),v(-x,y>.6?.18:.24,-z),.008,.013)
        const tomatoSkin=material('fruit'+j+mature,mature?0xd5361c:j===0?0xc99229:0x9eb53c,{map:skin,bumpMap:skin,bumpScale:.004,roughness:.31})
        mesh(fruit,tomatoGeo,tomatoSkin).scale.set(.132,.111,.126)
        for(let k=0;k<7;k++){
          const a=k*2*PI/7
          const sepal=mesh(fruit,blade(1),leaves[2])
          sepal.position.y=.092
          sepal.scale.set(.047,.054,.093+.015*sin(a*5))
          sepal.rotation.set(.31+.19*sin(a*4),a,0,'YXZ')
        }
        for(let k=0;k<7;k++){
          const x=random()*.1-.055,y=random()*.12-.05
          ball(fruit,wax,x,y,.131*Math.sqrt(1-x*x/.0185-y*y/.0128),random()*.005+.003)
        }
      }
    }
    for(let j=0;j<10;j++){
      const plant=leaf(g,i*12+j,j,b.pest&&j===0,false,tomato,b.bitten&&j===0,b)
      const angle=j===0?(b.pest||b.bitten?1.28:.3):j*2.39996+i
      plant.rotation.set(tomato?.17+sin(j)*.32:.14-j*.134,angle,random()*.3-.15,'YXZ')
      if(tomato){
        const h=.12+j*.081
        plant.position.set(.038*sin(h*6),h,-.01*j)
        if(j>0&&j%2){
          const sprig=leaf(g,i+j,10+j,false,false,true,false,b)
          sprig.position.copy(plant.position)
          sprig.rotation.set(.28,angle+.74,.1,'YXZ')
          sprig.scale.set(.23,.27,.32)
        }
      }else{
        const radius=.022*(1-j*.07)
        plant.position.set(sin(angle)*radius,.006+j*.002,cos(angle)*radius)
      }
      const size=(tomato?.425:.413)*(1-random()*.16)*(j<5?1:1-(j-4)*.078)
      plant.scale.set(size*(tomato?.77:1.14),size,size)
    }
    return g
  }
  function weed(parent){
    const g=group(parent,-.255,.018,.19)
    g.name='weed'
    g.userData.part='weed'
    for(let j=0;j<8;j++){
      const obj=leaf(g,3,j,false,true)
      obj.rotation.set(-.25-j*.115,j*2.4,0,'YXZ')
      obj.scale.set(.082,.236,.243)
    }
    for(let j=0;j<2;j++){
      const tip=v(j*.059-.036,.216+j*.073,.018)
      rod(g,0x97a947,v(),tip,.004,.002)
      for(let n=0;n<13;n++){
        const t=n*PI*2/13
        ball(g,n%2?0xf9c537:0xe6a526,tip.x+.019*sin(t),tip.y+.005,tip.z+.019*cos(t),.012,.013,.01)
      }
      ball(g,0xe6880d,tip.x,tip.y+.012,tip.z,.014)
    }
    for(let j=0;j<5;j++)rod(g,0xb9995c,v(),v(.049*sin(j*5),-.15+j*.012,.04*cos(j*3)),.006,.0005)
    return g
  }
  return {crop,weed,bug,clutch}
}
