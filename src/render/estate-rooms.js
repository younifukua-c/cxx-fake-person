import * as T from '/three/three.module.js'
import {depth,ground,group} from './estate-craft.js'
import {noise,paint} from './garden-craft.js'
import {linen,rug} from './estate-textiles.js'
import {receptionWall} from './reception-wall.js'
import {finishSurface} from './estate-surfaces.js'

const walnut=0x704229,oak=0xb27947,honey=0xd89959,brass=0xdfa95a
const sides=[-1,1]
const {sin,cos,abs,PI}=Math

function span(scene,name,x,y,u,v){
  const p=ground(scene,x,y)
  p.name=name
  p.rotation.y=-Math.atan2((v-y)/depth,u-x)
  return {p,length:Math.hypot(u-x,(v-y)/depth)}
}

// Clip solid floorboards to the irregular floor footprint. Their end grain,
// alternating joints and worn long edges stay in place at every camera scale.
function deck(a,name,outline,tiles=false){
  const rng=noise(901),angle=.4,c=cos(angle),s=sin(angle)
  const polygon=outline.map(([x,y])=>new T.Vector2(x*c-y/depth*s,x*s+y/depth*c))
  const box=new T.Box2().setFromPoints(polygon)
  const p=group(a.scene)
  p.name=name;p.rotation.y=angle
  function clip(poly,axis,cut,sign){
    const result=[]
    for(let i=0;i<poly.length;i++){
      const u=poly[i],v=poly[(i+1)%poly.length]
      const inside=sign*(u[axis]-cut)>=0
      if(inside)result.push(u)
      if(inside!==(sign*(v[axis]-cut)>=0))
        result.push(u.clone().lerp(v,(cut-u[axis])/(v[axis]-u[axis])))
    }
    return result
  }
  function geometry(){
    const xyz=[],uv=[],indices=[]
    function board(poly,y,bottom){
      if(poly.length<3||abs(T.ShapeUtils.area(poly))<.01)return
      if(!T.ShapeUtils.isClockWise(poly))poly.reverse()
      const start=xyz.length/3,offset=rng(),grain=rng()
      for(const v of poly){
        xyz.push(v.x,y,v.y)
        uv.push(offset+v.y/175,grain+v.x/280)
      }
      for(const [i,j,k] of T.ShapeUtils.triangulateShape(poly,[]))indices.push(start+i,start+k,start+j)
      for(let i=0;i<poly.length;i++){
        const u=poly[i],v=poly[(i+1)%poly.length],idx=xyz.length/3
        xyz.push(u.x,y,u.y,v.x,y,v.y,v.x,bottom,v.y,u.x,bottom,u.y)
        uv.push(0,0,0,1,.1,1,.1,0)
        indices.push(idx,idx+3,idx+1,idx+1,idx+3,idx+2)
      }
    }
    function finish(kind,color){
      if(!indices.length)return
      const g=new T.BufferGeometry()
      g.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
      g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
      g.setIndex(indices);g.computeVertexNormals()
      a.piece(p,g,kind,color,0,0,0,1,1,1)
    }
    return {board,finish}
  }
  const base=geometry(),rows=[geometry(),geometry(),geometry(),geometry()]
  base.board(polygon,tiles?.55:-2,tiles?0:-27)
  base.finish('matte',tiles?0x6f6356:0x39231a)
  const width=tiles?29:18,gap=tiles?.8:.4
  for(let z=box.min.y;z<box.max.y;z+=width){
    const strip=clip(clip(polygon,'y',z,1),'y',z+width-gap,-1)
    for(let x=box.min.x-(tiles?0:rng()*170);x<box.max.x;){
      const len=tiles?width:149+rng()*138
      const part=clip(clip(strip,'x',x,1),'x',x+len-gap,-1)
      rows[Math.floor(rng()*4)].board(part,tiles?1:-rng()*.09,tiles?.5:-3)
      x+=len
    }
  }
  const colors=tiles?[0xd9d1b7,0x857e71,0xb1a891,0xd1c7aa]:[0xffc48c,0xf5b478,0xe4a876,0xffce99]
  rows.forEach((mesh,i)=>mesh.finish(tiles?'glaze':'oakFloor',colors[i]))
}

// A gathered curtain narrows in the tie-back and fans out below it.
// The crease lines, loose hem and inner lining stay attached to the rail.
function drape(a,p,sign,x,y,height){
  const geo=new T.PlaneGeometry(1,1,40,27)
  const pos=geo.attributes.position
  for(let i=0;i<pos.count;i++){
    const u=pos.getX(i)+.5,t=.5-pos.getY(i)
    const pinch=Math.exp(-30*(t-.67)**2),edge=Math.sin(t*PI)
    const phase=PI*2*(u*4.55+edge*.13+.042*sin(u*PI*4))
    const width=36-22*pinch+5*t
    const xx=sign*((u-.5)*width+pinch*6+3*edge)
    const yy=-t*(height+4*sin(u*7)+2*cos(phase))
    const zz=(6-4*pinch)*cos(phase)+5*edge+2*cos(1.5*phase)
    pos.setXYZ(i,xx,yy,zz)
  }
  geo.computeVertexNormals()
  a.piece(p,geo,'drape',0xcc935d,x,y,23,1,1,1)
  for(let j=-2;j<=2;j++)a.rod(p,'iron',brass,[x+j*7,y,20],[x+j*7,y+4,20],2)
  const knot=x+6*sign,h=y-height*.67
  a.oval(p,'iron',brass,knot,h,26,10,2,7)
  a.rod(p,'iron',brass,[knot,h,32],[knot-5*sign,h-14,33],1.2)
  a.oval(p,'linen',honey,knot-5*sign,h-15,33,2,4,2)
}

function sash(a,p,x,low,high,width,curtains){
  const {beam,rod,oval}=a
  const mid=(low+high)/2,h=high-low
  for(const sign of sides){
    beam(p,'wood',oak,x+sign*width/2,mid,3,8,h+9,15)
    beam(p,'wood',honey,x+sign*(width/2+4),mid,10,2,h+7,4)
    beam(p,'wood',walnut,x,mid+sign*h/2,4,width+22,8,20)
    beam(p,'wood',oak,x,mid+sign*(h/2+4),7,width+28,3,23)
  }
  for(let row=0;row<3;row++)for(let col=0;col<4;col++){
    const px=x+(col-1.5)*width/4,py=mid+(row-1)*h/3
    beam(p,'windowGlass',[0x243340,0x334658,0x425c71][row],px,py,-4,width/4,h/3,2)
  }
  for(let i=-1;i<=1;i++)beam(p,'wood',oak,x+i*width/4,mid,2,i?2.4:4,h,7)
  for(const sign of sides)beam(p,'wood',oak,x,mid+sign*h/6,2,width,2.5,6)
  if(!curtains)return
  rod(p,'iron',brass,[x-width*.73,high+6,18],[x+width*.73,high+6,18],3)
  for(const sign of sides){
    const edge=x+sign*width*.51
    oval(p,'iron',brass,x+sign*width*.73,high+6,18,4,4,4)
    drape(a,p,sign,edge,high+4,h+23)
  }
}

function wall(a,name,line,h,window=null,bath=false){
  const {p,length:l}=span(a.scene,name,...line),{beam}=a
  const dado=bath?111:63
  function run(start,end,from,to){
    const x=(start+end)/2,w=end-start
    if(w<1||to<=from)return
    beam(p,'plaster',bath?0xc6bfa1:0xc39b6e,x,(from+to)/2,-8,w,to-from,15)
    if(from>0)return
    const count=Math.round(w/(bath?20:14)),step=w/count
    const top=Math.min(to,dado)
    for(let i=0;i<count;i++){
      const px=start+step*(i+.5)
      if(bath){
        for(let row=0;row<6;row++)beam(p,'glaze',(row+i)%3?0xb8b7a2:0xc7c9b6,px,(row+.5)*top/6,.3,step-.65,top/6-.65,2.7)
      }else beam(p,'wood',i%3?walnut:oak,px,top/2,0,step-.45,top,4)
    }
    for(const [y,height,d] of [[7,14,7],[top-6,6,5],[top-1,3,8]])
      beam(p,'wood',walnut,x,y,1,w,height,d)
  }
  if(window){
    const [x,low,high,width,curtains]=window
    run(0,x-width/2,0,h);run(x+width/2,l,0,h)
    run(x-width/2,x+width/2,0,low);run(x-width/2,x+width/2,high,h)
    sash(a,p,...window)
  }else run(0,l,0,h)
  for(const x of [0,l])beam(p,'wood',walnut,x,h/2,-4,12,h,19)
  for(const [drop,height,d] of [[1,6,23],[7,7,17],[13,3,20]])
    beam(p,'wood',drop===13?oak:walnut,l/2,h-drop,-4,l,height,d)
  return p
}

function door(a,p,x,w,h){
  const {beam,oval}=a
  beam(p,'matte',0x1e1817,x,h/2,6,w,h,4)
  beam(p,'wood',walnut,x,h/2,9,w-6,h-3,5)
  for(const sign of sides){
    beam(p,'wood',oak,x+sign*(w/2+3),h/2,8,11,h,22)
    beam(p,'wood',walnut,x+sign*(w/2+8),h/2,14,3,h,11)
    for(const y of [.24,.74])beam(p,'wood',oak,x+sign*w*.215,y*h,12,w*.35,h*.39,3)
  }
  beam(p,'wood',oak,x,h+4,10,w+29,11,22)
  beam(p,'wood',walnut,x,h+11,10,w+34,4,25)
  beam(p,'iron',brass,x+w*.38,h*.46,16,6,14,3)
  oval(p,'iron',brass,x+w*.38,h*.46,20,4,4,5)
}

function bedsideLamp(a,p,x,y,z){
  const {piece,oval,rod}=a
  oval(p,'iron',brass,x,y+2,z,12,2,12)
  rod(p,'iron',brass,[x,y,z],[x,y+42,z],3)
  oval(p,'iron',brass,x,y+19,z,6,10,6)
  piece(p,new T.CylinderGeometry(11,19,24,28),'bulb',0xffce80,x,y+40,z,1,1,1)
  for(const sign of sides)piece(p,new T.TorusGeometry(sign>0?11:19,.9,5,24),'iron',brass,
    x,y+40+sign*12,z,1,1,1,PI/2)
  for(let i=0;i<20;i++){
    const s=sin(i*PI/10),c=cos(i*PI/10)
    rod(p,'linen',0xd39856,[x+s*11,y+52,z+c*11],[x+s*19,y+28,z+c*19],.72)
  }
  const point=new T.PointLight(0xff9a4b,64200,351)
  point.position.set(x,y+39,z+14)
  p.add(point)
}

function bed(a,wall,x,w,tint,sign){
  const {beam,piece,oval}=a,p=group(wall,x,0,16)
  p.name='Bed'
  const length=196
  for(const side of sides){
    beam(p,'wood',walnut,side*w/2,28,length/2,8,23,length)
    beam(p,'wood',oak,side*w/2,34,length/2,10,4,length)
    for(const z of [0,length]){
      const h=z?46:98
      beam(p,'wood',walnut,side*w/2,h/2,z,10,h,11)
      oval(p,'wood',honey,side*w/2,h+4,z,7,8,7)
    }
  }
  beam(p,'wood',walnut,0,55,0,w,75,9)
  for(let i=-2;i<=2;i++)beam(p,'wood',oak,i*w*.18,61,5,w*.16,47,3)
  beam(p,'wood',oak,0,92,0,w+11,7,14)
  beam(p,'wood',walnut,0,26,length,w,21,8)
  beam(p,'linen',0xdbbd9a,0,44,length/2,w,15,length)

  // Lift each quilt pocket between the seams and let both hems fall by gravity.
  const quilt=new T.PlaneGeometry(1,1,84,84).rotateX(-PI/2)
  const pos=quilt.attributes.position
  for(let i=0;i<pos.count;i++){
    const u=pos.getX(i),v=pos.getZ(i)+.5,offset=abs(u)*(w+59)
    const hang=Math.max(0,offset-w/2)
    const fold=3*sin(19*v+u)+1.8*cos(41*v+4*u)
    const edge=hang/29
    const px=Math.sign(u)*(Math.min(offset,w/2)+12*Math.tanh(hang/8)+edge*fold)
    const pz=44+151*v+sin(u*18)*2+sin(u*7)*3
    const stitch=3.6*(abs(sin(u*PI*7)*sin(v*PI*7)))**.55
    const py=55+stitch+fold*.48-30*edge**1.3+6*Math.exp(-600*(v-.065)**2)
    pos.setXYZ(i,px,py,pz)
  }
  quilt.computeVertexNormals()
  piece(p,quilt,'linen',tint,0,0,0,1,1,1)
  const pillow=new T.SphereGeometry(1,40,24)
  const pad=pillow.attributes.position
  for(let i=0;i<pad.count;i++){
    const q=n=>Math.sign(n)*abs(n)**.52
    const x=q(pad.getX(i)),z=q(pad.getZ(i))
    pad.setXYZ(i,x,q(pad.getY(i))*(1-.22*(x*x+z*z)+.07*sin(17*x)*cos(10*z)),z)
  }
  pillow.computeVertexNormals()
  const count=w>122?2:1
  for(let i=0;i<count;i++)piece(p,pillow,'linen',0xe9d5b2,(i-(count-1)*.5)*w/2,62,24,
    w/count*.46,13,21,.19,i?.06:-.07)
  const side=sign*(w/2+39)
  beam(p,'wood',walnut,side,24,24,46,48,38)
  for(const h of [15,35]){
    beam(p,'wood',oak,side,h,45,41,16,5)
    oval(p,'iron',brass,side,h,49,2.8,2.8,3)
  }
  beam(p,'wood',oak,side,49,24,52,5,45)
  bedsideLamp(a,p,side,52,24)
}

function shelves(a,p,x,w,h,n,books=true){
  const {beam,oval,rod,piece}=a,rng=noise(x*3),rise=(h-13)/n
  const palette=[0x793927,0x594637,0x52583b,0x342d2f,0x996340,0x4e615f]
  const cylinder=new T.CylinderGeometry(1,1,1,16)
  const bottle=new T.LatheGeometry([[0,0],[.96,0],[1,.06],[1,.58],[.89,.66],[.38,.76],
    [.31,.92],[.4,.94],[.4,1],[.23,1]].map(([r,y])=>new T.Vector2(r,y)),12)
  const porcelain=new T.LatheGeometry([[0,0],[.55,0],[.62,.08],[.94,.32],[1,.56],
    [.97,.61],[.86,.6],[.74,.32],[.5,.14],[0,.14]].map(([r,y])=>new T.Vector2(r,y)),20)
  beam(p,'matte',0x372217,x,h/2,4,w,h,6)
  for(const sign of sides)beam(p,'wood',walnut,x+sign*w/2,h/2,19,7,h,36)
  for(let row=0;row<=n;row++){
    const y=row*rise+6
    beam(p,'wood',oak,x,y,20,w+8,5,36)
    beam(p,'wood',walnut,x,y-2,38,w+9,4,4)
    if(row===n)continue
    let at=x-w/2+7
    while(at<x+w/2-(books?13:27)){
      if(books&&rng()<.9){
        const width=4+rng()*5,height=rise*(.49+rng()*.31),z=17+rng()*3
        const px=at+width/2
        beam(p,'matte',palette[Math.floor(rng()*palette.length)],px,y+3+height/2,z,width,height,19)
        for(const h of [7,height-2])beam(p,'iron',0xbc945b,px,y+h,z+9.7,width-.6,.95,.5)
        at+=width+.45
      }else{
        const pick=rng()
        const baseY=y+2.5
        if(pick<.32&&!books){
          const r=5+2*rng(),px=at+r,h=rise*(.57+rng()*.28)
          piece(p,bottle,'glaze',pick<.14?0x726036:0x2c442e,px,baseY,22,r,h,r)
          piece(p,cylinder,'linen',0xc19c70,px,baseY+h*.34,22,r+.12,h*.24,r+.12)
          piece(p,cylinder,'wood',oak,px,baseY+h,22,r*.3,2,r*.3)
          at+=r*2+2
          continue
        }
        if(pick<.63&&!books){
          const px=at+11,n=2+Math.floor(rng()*3)
          for(let j=0;j<n;j++)piece(p,porcelain,'china',0xe2ce9f,px,baseY+j*4,22,11,14,11)
          at+=25
          continue
        }
        if(pick<.78&&!books){
          beam(p,'wood',oak,at+11,baseY+11,22,22,22,22)
          beam(p,'wood',honey,at+11,baseY+23,22,24,3,24)
          beam(p,'iron',brass,at+11,baseY+15,33,7,4,3)
          at+=25
          continue
        }
        const px=at+9,height=rise*(.33+.3*rng())
        piece(p,cylinder,'iron',rng()<.4?0xbe9c73:0x677065,px,y+3+height/2,21,9,height,9)
        rod(p,'iron',brass,[px,y+2+height,21],[px,y+5+height,21],17)
        oval(p,'iron',walnut,px,y+height+6,21,2,2,2)
        at+=21+rng()*5
      }
    }
  }
  beam(p,'wood',walnut,x,h-3,20,w+18,6,45)
  if(!books&&w<150){
    for(const side of sides){
      for(let i=0;i<=2;i++)beam(p,'wood',walnut,x+side*i*w/4,h*.5,38,2,h-10,3)
      for(let i=1;i<=3;i++)beam(p,'wood',walnut,x+side*w/4,rise*i+6,39,w/2,3,4)
      oval(p,'iron',brass,x+5*side,h*.5,43,2,2,3)
      beam(p,'cabinetGlass',0x47524e,x+side*w/4,h*.5,38,w/2-2,h-12,.7)
    }
  }
}

function foliage(a,p,x,y,z){
  const {piece,rod}=a,rng=noise(x)
  const pot=new T.CylinderGeometry(14,9,19,22)
  piece(p,pot,'iron',0xaa6542,x,y+9.5,z,1,1,1)
  rod(p,'iron',0x9b4f32,[x,y+16,z],[x,y+19,z],31)
  rod(p,'matte',0x39291d,[x,y+19,z],[x,y+20,z],26)
  const leaf=new T.SphereGeometry(1,8,5)
  for(let i=0;i<6;i++){
    let from=[x,y+20,z]
    const angle=i*2.4
    for(let j=1;j<10;j++){
      const r=22*sin(j*.29)+j
      const point=[x+r*cos(angle),y+20+13*sin(j*.55)-Math.max(j-5,0)*9,z+r*abs(sin(angle))]
      rod(p,'foliage',0x6b793d,from,point,1)
      const s=j%2?1:-1
      piece(p,leaf,'foliage',rng()>.48?0x526237:0x8b9642,point[0]+s*4,point[1],point[2],
        4.6,.9,8.5,s*.64,s*.85,rng()*.95)
      from=point
    }
  }
}

function lamps(a,wall,store,office){
  const {beam,rod,oval}=a
  const sideTable=(x,z)=>{
    const p=group(wall,x,0,z)
    for(const s of sides)for(const t of sides){
      beam(p,'wood',walnut,s*27,29,t*21,4,58,4)
      oval(p,'wood',oak,s*27,48,t*21,4,6,4)
    }
    beam(p,'wood',oak,0,12,0,56,4,46)
    beam(p,'wood',walnut,0,51,0,58,12,46)
    beam(p,'wood',oak,0,58,0,66,5,54)
    oval(p,'iron',brass,0,51,24,3,3,3)
    bedsideLamp(a,p,0,61,-4)
  }
  sideTable(57,60)
  for(const [p,x,y] of [[store,74,126],[office,252,137]]){
    beam(p,'wood',walnut,x,y,4,18,39,9)
    rod(p,'iron',brass,[x,y-9,6],[x,y+14,29],3)
    rod(p,'iron',brass,[x,y+14,29],[x,y+22,29],3)
    oval(p,'bulb',0xffce73,x,y+28,29,8,13,8)
    const point=new T.PointLight(0xffa455,44900,321)
    point.position.set(x,y+25,41)
    p.add(point)
  }
}

function fireplace(a,p){
  const {beam,rod,oval,piece}=a,rng=noise(238)
  // Keep clear of the existing guard at x=393..489 and the armchair on the right.
  const x=315
  const bricks=[0xa45636,0x9c533a,0x854b34,0xac6545,0x814530]
  beam(p,'matte',0x321c17,x,77,2,199,154,6)
  for(let row=0;row<15;row++){
    const y=5+row*10
    for(let at=-99;at<99;){
      const width=Math.min(99-at,row%2&&at===-99?11:22)
      const inside=abs(at+width/2)<57&&y<92
      const d=inside?9:30+rng()*3
      beam(p,'stone',inside?0x523329:bricks[Math.floor(rng()*5)],x+at+width/2,y,d/2+4,width-.6,9.6,d)
      at+=width
    }
  }
  beam(p,'stone',0x775343,x,4,43,213,8,89)
  for(const side of sides){
    for(let i=0;i<6;i++)beam(p,'stone',0xa4795e,x+side*65,15+i*14,35,17,13.7,19)
    beam(p,'wood',walnut,x+side*86,130,41,11,29,14)
    rod(p,'wood',oak,[x+side*86,119,42],[x+side*86,145,61],8)
  }
  for(let i=-4;i<=4;i++)beam(p,'stone',i?0x996f58:0xc59c7d,x+i*16.3,101,35,16,i?17:24,21)
  for(const [y,h,d] of [[143,9,50],[150,7,57],[156,6,65]])beam(p,'wood',y===150?oak:walnut,x,y,d/2,222,h,d)
  for(let i=0;i<4;i++){
    rod(p,'wood',0x4b2417,[x-47,13+i*3,27+i*5],[x+47,16+i*3,45-i*4],11)
  }
  const flame=new T.SphereGeometry(1,10,14)
  const f=flame.attributes.position
  for(let i=0;i<f.count;i++){
    const v=(1+f.getY(i))/2
    const taper=(1-v)*(1+.41*sin(v*10))
    f.setXYZ(i,f.getX(i)*taper+v*sin(v*10)*.49,v,f.getZ(i)*taper+v*v*.29)
  }
  flame.computeVertexNormals()
  // A bed of coals with independent plumes. Only the translucent plume
  // tips fade, the fuel, sparks and glowing core survive a static export.
  const plumes=[]
  for(let lane=0;lane<4;lane++){
    const fire=group(p,x,17,29+lane*4)
    plumes.push(fire)
    for(let i=0;i<11;i++){
      const px=(rng()-.5)*91,h=24+rng()*43-abs(px)*.34
      piece(fire,flame,'fireVeil',0xff691a,px,0,rng()*8,10,h,12,0,rng()*PI)
      piece(fire,flame,'fireCore',0xffcd55,px,1,6+rng()*4,8,h*.75,9,0,rng()*PI)
      if(i%3===0)piece(fire,flame,'bulb',0xff8c24,px,0,14,5,h*.36,6)
      oval(p,'bulb',rng()>.4?0xdb3612:0xf28627,x+px,11+rng()*5,47+rng()*10,2+rng()*4,2,3)
      oval(fire,'bulb',0xffc462,px,32+39*rng(),8,.5,1.5,.5)
    }
  }
  for(let j=0;j<3;j++)
    rod(p,'wood',0x44251a,[x-40,16+j*3,57],[x+37,19+j*6,53],7)
  // Antlers on a scalloped trophy plaque.
  oval(p,'wood',walnut,x,194,7,20,30,6)
  oval(p,'wood',oak,x,195,14,12,20,10)
  for(const s of sides){
    let prev=[x+s*6,199,19]
    for(let j=0;j<4;j++){
      const q=[x+s*(15+j*10),205+6*j+j*j,29+j*2]
      rod(p,'matte',0xc79660,prev,q,5-j*.96)
      if(j!==3)rod(p,'matte',0xd5a36e,q,[q[0]-s*(5-j),q[1]+12+j*2,q[2]+3],2.9-j*.5)
      prev=q
    }
    for(let j=0;j<3;j++){
      const px=x+s*(69+9*j),h=[21,29,16][j]
      rod(p,'matte',0xffd799,[px,159,35],[px,159+h,35],6)
      oval(p,'bulb',0xffbc4c,px,163+h,35,1.6,4,1.6)
    }
  }
  return t=>plumes.forEach((fire,j)=>{
    fire.scale.y=.92+.13*sin((7+j)*t+j)+.13*sin(14*t+j*2)
    fire.rotation.z=.062*sin(9*t+j)
  })
}

// A woven kilim. The border, knotted fringe and raised yarn motifs are
// independent geometry, so the fibres take the light of the open fire.
function windowGlass(){
  const sky=paint(128,(ctx,n)=>{
    const shade=ctx.createLinearGradient(0,0,n*.45,n)
    for(const [key,color] of [[0,'#b8cee4'],[.42,'#7f97b4'],[.53,'#a3b6c5'],[.65,'#738898'],[1,'#485266']])
      shade.addColorStop(key,color)
    ctx.fillStyle=shade;ctx.fillRect(0,0,n,n)
  })
  return new T.MeshStandardMaterial({map:sky,emissiveMap:sky,emissive:0x4c5b6c,
    roughness:.19,metalness:.16})
}

export function modeledRooms(a){
  const {beam,surfaces}=a
  surfaces.oakFloor=surfaces.wood.clone()
  surfaces.oakFloor.roughness=.62
  surfaces.oakFloor.color.multiplyScalar(1.52)
  surfaces.plaster=finishSurface('plaster')
  surfaces.linen=linen()
  surfaces.fireVeil=new T.MeshBasicMaterial({blending:T.AdditiveBlending,transparent:true,depthWrite:false,opacity:.29})
  surfaces.fireCore=new T.MeshBasicMaterial({blending:T.AdditiveBlending,transparent:true,depthWrite:false,opacity:.49})
  surfaces.drape=surfaces.linen.clone()
  surfaces.china=surfaces.glaze
  surfaces.cabinetGlass=new T.MeshPhongMaterial({transparent:true,opacity:.2,specular:0x8f908d,depthWrite:false})
  surfaces.windowGlass=windowGlass()
  deck(a,'Oak floor',[[32,282],[946,161],[994,206],[1191,178],[1564,389],[1497,599],
    [1390,633],[1351,763],[1235,724],[596,864],[160,941],[53,788],[67,611],[129,554]])
  deck(a,'Tiled floor',[[1175,366],[1420,328],[1541,383],[1368,415]],true)
  rug(a)

  const main=wall(a,'Main bedroom',[36,285,500,221],171,[72,53,144,88,true])
  wall(a,'Bedroom side',[36,285,129,554],115)
  bed(a,main,216,153,0x58605c,1)
  // The bedroom opens to the interior passage, away from the exterior wall.
  const partition=wall(a,'Pantry wall',[500,221,601,313],251)
  door(a,partition,137,102,224)
  wall(a,'North kitchen',[501,223,947,164],171,[352,101,156,99,false])
  wall(a,'Scullery',[947,164,1007,215],166)
  const spare=wall(a,'Second bedroom',[999,208,1190,182],171)
  bed(a,spare,128,93,0x425067,-1)
  wall(a,'East wall',[1190,182,1559,389],171,[150,64,146,96,true])
  wall(a,'Landing',[1014,220,1170,366],111)
  wall(a,'Washroom',[1170,366,1420,328],170,null,true)

  const fireplaceWall=wall(a,'Hearth room',[128,557,654,441],251,[101,65,202,130,true])
  const flames=fireplace(a,fireplaceWall)
  shelves(a,fireplaceWall,458,56,157,4)
  const {p:office,length:officeWidth}=span(a.scene,'Office',852,544,1171,484)
  receptionWall(a,office,officeWidth)
  shelves(a,office,185,117,178,4,false)
  // One washroom entrance on the service side of reception. Keep the
  // neighbouring corner free of a second, conflicting door swing.
  const outer=wall(a,'Wall by the stairs',[1171,483,1494,600],270,[291,88,214,135,true])
  door(a,outer,94,110,244)
  const store=wall(a,'Store shelves',[55,793,406,732],224)
  lamps(a,fireplaceWall,store,office)
  foliage(a,fireplaceWall,456,157,19)
  foliage(a,office,157,178,19)
  shelves(a,store,245,188,176,4,false)
  wall(a,'Store partition',[406,732,579,822],97)
  for(const [x,y,u,v] of [[53,788,160,941],[129,554,67,611],[67,611,53,788],[1390,633,1351,763]]){
    const {p,length}=span(a.scene,'Cutaway sill',x,y,u,v)
    beam(p,'wood',walnut,length/2,9,0,length,23,16)
    beam(p,'wood',oak,length/2,21,0,length+2,5,21)
  }
  return flames
}
