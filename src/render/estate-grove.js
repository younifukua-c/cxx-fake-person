import * as T from '/three/three.module.js'
import {paint,noise} from './garden-craft.js'
import {group,ground,depth} from './estate-craft.js'
import {center} from './garden-earth.js'
import {hayBarn} from '../core/estate-layout.js'

function blade(){
  const g=new T.PlaneGeometry(1,1,5,10)
  const {position:p,uv}=g.attributes
  for(let i=0;i<p.count;i++){
    const t=uv.getY(i),u=uv.getX(i)*2-1
    const w=Math.sin(t*Math.PI)**.63
    p.setXYZ(i,u*w*.46,.42*t+.27*Math.sin(3*t)+u*u*w*.18+Math.sin(t*23)*.031,t)
  }
  g.computeVertexNormals()
  return g
}

// Four sprays share the same cutout atlas. Each shoot has its own colour,
// angle and side branches, with open air between the younger tips.
function needles(){
  const rng=noise(23104)
  return paint(1024,c=>{
    c.lineCap='round'
    const stroke=(x,y,u,v,width,color)=>{
      c.strokeStyle=color;c.lineWidth=width
      c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.stroke()
    }
    function twig(x,y,angle,length,level){
      const u=x+Math.cos(angle)*length,v=y+Math.sin(angle)*length
      stroke(x,y,u,v,[3,4,7][level],level===2?'#916747':'#71805d')
      if(level){
        const count=level===2?18:10
        for(let j=0;j<count;j++){
          const t=(j+.3+rng()*.6)/count,s=j%2?1:-1
          const fork=angle+s*(.7+.7*rng()-.41*t)
          const reach=(level===2?.39:.43)*length*(1-.71*t)*(.65+rng()*.61)
          twig(x+(u-x)*t,y+(v-y)*t,fork,reach,level-1)
        }
      }else{
        const hue=['#7e9360','#8faa69','#65906e','#c0c782','#97b277'][Math.floor(rng()*5)]
        for(let j=0;j<21;j++){
          const t=rng(),s=j%2?1:-1,px=x+t*(u-x),py=y+t*(v-y)
          const b=angle+s*(.33+rng()*.99),r=(8+15*rng())*(1-.52*t)
          stroke(px,py,px+r*Math.cos(b),py+r*Math.sin(b),1.5+rng()*1.9,j%3?hue:'#465e42')
        }
      }
    }
    for(let i=0;i<4;i++){
      c.save();c.translate(i%2*512,Math.floor(i/2)*512)
      c.beginPath();c.rect(6,6,500,500);c.clip()
      twig(256,490,-Math.PI/2+(rng()-.5)*.25,421,2)
      c.restore()
    }
  })
}

const pineParts=new WeakMap()
function branches(a){
  if(pineParts.has(a))return pineParts.get(a)
  const sprays=Array.from({length:4},(_,index)=>{
    const g=new T.PlaneGeometry(1,1,2,3)
    const {position,uv}=g.attributes
    for(let i=0;i<position.count;i++){
      const t=uv.getY(i),u=uv.getX(i)*2-1
      const width=.075+.45*Math.sin(t*2.7)
      const bow=.24*Math.sin(t*3.1)+.31*u*u*Math.sin(t*2.7)
      position.setXYZ(i,u*width+.08*t*t*(index-1.5),-bow-.115*t,t)
      uv.setXY(i,(index%2+uv.getX(i))*.5,(Math.floor(index/2)+t)*.5)
    }
    g.computeVertexNormals()
    return g
  })
  const stem=new T.CylinderGeometry(.22,.54,1,7,1,true)
  const taper=new T.CylinderGeometry(.06,.51,1,5,1,true)
  const texture=needles()
  texture.anisotropy=4
  a.surfaces.fir=new T.MeshPhongMaterial({map:texture,side:T.DoubleSide,alphaTest:.3,specular:0x161a14})
  const parts={sprays,stem,taper}
  pineParts.set(a,parts)
  return parts
}

// [x, y, tree height, ground elevation] in the caller's local yard plane.
// Group nearby trees for camera culling and one draw per branch type.
export function pineStand(a,land,positions){
  const stand=group(land)
  stand.name='Pine grove'
  const {piece,shade}=a,{sprays,stem,taper}=branches(a)
  const up=new T.Vector3(0,1,0)
  function limb(shape,base,tip,d,tint=0xccb699){
    const delta=tip.clone().sub(base),size=delta.length()
    const mid=base.clone().lerp(tip,.5)
    const q=new T.Quaternion().setFromUnitVectors(up,delta.normalize())
    piece(stand,shape,'bark',tint,0,0,0,1,1,1).compose(mid,q,new T.Vector3(d,size,d))
  }
  for(const [x,y,h,altitude=0] of positions){
    stand.userData.windBase=altitude
    const z=y/depth,rng=noise(Math.floor(x*2111+y*859+h*13))
    const dx=h*(rng()-.5)*.132,dz=h*(rng()-.5)*.11
    const at=t=>new T.Vector3(x+dx*t,altitude+t*h-4,z+dz*t)
    const thick=h*(.024+rng()*.019),phase=rng()*6.28
    const base=at(0)
    limb(stem,base,at(.6),thick)
    limb(taper,at(.59),at(1),thick*.47)
    shade(stand,x,z,h*.47,h*.41,altitude+.45)
    shade(stand,x,z,thick*5,thick*6,altitude+.85)
    for(let i=0;i<5;i++){
      const turn=phase+i*2.42,r=thick*(.9+rng()*1.53)
      limb(taper,at(.033),new T.Vector3(x+r*Math.sin(turn),altitude-9,z+r*Math.cos(turn)),thick*.68,0x8a826d)
    }
    const start=.14+rng()*.28,width=.19+.132*rng()
    const count=h<270?32:h<430?52:72
    const color=new T.Color([0x88a496,0x9eaf91,0x718f83,0xacb987][Math.floor(rng()*4)])
    for(let j=0;j<count;j++){
      const f=(j+rng()*.77)/count,t=start+f*(.987-start)
      const angle=phase+j*2.4+rng()*.51,origin=at(t)
      const r=h*(.021+width*(1-f**1.34))*(.58+.62*rng())
      const tilt=.36-.92*f+rng()*.26
      const tint=color.clone().multiplyScalar(.43+.71*f+.34*rng())
      piece(stand,sprays[j%4],'fir',tint,...origin,r*(.76+rng()*.42),r*.74,r,tilt,angle,rng()-.5)
      if(j%5===0){
        const v=new T.Vector3(Math.sin(angle)*.51,-.22-.43*tilt,Math.cos(angle)*.51)
        limb(taper,origin,origin.clone().addScaledVector(v,r),thick*.23)
      }
    }
    if(rng()<.14){
      const end=base.clone().add(new T.Vector3(Math.cos(phase),0,Math.sin(phase)).multiplyScalar(h*.43))
      const stump=base.clone().add(new T.Vector3(0,thick*.51,0))
      end.y=altitude+thick*.23-3
      limb(stem,stump,end,thick)
      for(let i=1;i<=3;i++){
        const knot=stump.clone().lerp(end,i*.21)
        limb(taper,knot,knot.clone().add(new T.Vector3(thick,thick*1.5,thick*(i-2))),thick*.32)
      }
    }
  }
  delete stand.userData.windBase
  return stand
}

export function grove(a,land){
  const {piece,oval,surfaces}=a,rng=noise(17559)
  surfaces.leaf=new T.MeshPhongMaterial({map:a.tile('leaf'),side:T.DoubleSide,specular:0x343b28})
  const leaf=blade(),front=group(land)
  front.name='Understory'
  const forest=[]
  const onFarmPad=(x,y,r)=>{
    const dx=Math.abs(x-hayBarn.x)-hayBarn.width/2-r
    const front=hayBarn.y+(r-(dx>0?hayBarn.setback:0))*depth
    return dx<hayBarn.bay&&y>=hayBarn.y-(hayBarn.length+r)*depth&&y<=front
  }
  function island(cx,cy,rx,ry,count){
    for(let j=0;j<count;j++){
      const angle=rng()*Math.PI*2,d=Math.sqrt(rng())
      const x=cx+Math.sin(angle)*d*rx,y=cy+Math.cos(angle)*d*ry
      if(x>1702||y>2024||x>-1070&&x<408&&y>-337&&y<1850)continue
      if(y>958&&x>1330&&x<1750)continue
      const clearance=x<505?1630:1095
      const limit=y>1700&&x>-965?(y-clearance)*(.58+rng()*.38):810
      const h=Math.min(limit,(236+rng()*465)*(1.19-.41*d))
      if(forest.some(([u,v])=>Math.hypot(u-x,(v-y)/depth)<h*.205))continue
      forest.push([x,y,h])
    }
  }
  for(const [x,y] of [[-978,-429],[-523,-481],[123,-422],[724,-180],[1130,-56],[1535,-219]])
    island(x,y,402,169,22)
  for(const y of [284,716,1050,1540])island(-1154,y,213,294,13)
  for(const x of [-890,-353,211,767,1285,1632])island(x,2000,413,210,17)
  island(1713,122,101,260,13)
  pineStand(a,land,forest.filter(([x,y,h])=>!onFarmPad(x,y,h*.19)))
  // Tall blades along the fence have a narrow rib and a folded tip.
  // Give them the same root frame and pressure response as the low grass.
  const tuft=new T.BufferGeometry()
  tuft.setAttribute('position',new T.Float32BufferAttribute([
    -.44,0,0, .44,0,0, -.33,.52,.078, .33,.52,.09, -.14,.85,.20, .14,.85,.23, .08,1,.39],3))
  tuft.setIndex([0,1,2,1,3,2,2,3,4,3,5,4,4,5,6])
  tuft.computeVertexNormals()
  surfaces.oat=new T.MeshLambertMaterial({side:T.DoubleSide})
  for(let i=0;i<1400;i++){
    const x=-1060+2820*rng(),y=-260+1400*rng()
    if(x>-975&&x<352||x>=0&&x<1620&&y>149||onFarmPad(x,y,66))continue
    const z=y/depth
    const r=rng()*45+17
    if(i%4===0)oval(front,'stone',0x505345,x,-4,z,r,r*.67,r*.8,rng(),rng())
    for(let j=0;j<7;j++)
      piece(front,leaf,'leaf',j%2?0x93a797:0x809d80,x,0,z,r*.55,r,r,rng()*.78-.62,j*2.36)
  }
  for(let i=0;i<315;i++){
    const x=rng()*1420+28
    const y=i%3===0?Math.min(319,258+(x-935)*.18):i%3===1?1010-x*.41:572+x*.21
    if(i%3===0&&x<615||i%3===2&&x>399||i%3===1&&x>1169)continue
    const z=(y+rng()*21)/depth
    for(let j=0;j<17;j++){
      const r=10+rng()*37
      piece(front,tuft,'oat',j%3?0x777943:0xa59c53,x+rng()*25,-3.2,z+rng()*28,
        2.1,r,r,(rng()-.43)*.73,rng()*6)
    }
  }
  return leaf
}

export function kitchenGarden(a,yard,leaf){
  const {beam,oval,shade,rod,piece}=a
  const garden=ground(yard,250,733)
  garden.name='Kitchen garden'
  garden.rotation.y=-.55
  for(const s of [-1,1]){
    beam(garden,'wood',0x8a6242,0,18,s*155,429,44,11)
    beam(garden,'wood',0x966f4f,213*s,18,0,11,44,320)
    for(let j=-2;j<=2;j++)beam(garden,'wood',0x825236,104*j,24,s*159,14,55,14)
  }
  a.lamp(garden,-189,71,-152,.59)
  const rows=Array.from({length:12},(_,i)=>{
    const [x,z]=center(i),pot=group(garden,x*129,0,z*137)
    pot.name='Plot_'+i
    const earth=group(pot),sprout=group(pot,0,34,0),vine=group(pot,0,34,0)
    const weed=group(pot,-31,31,29),fruit=[]
    beam(earth,'earth',0xe8ceb1,0,14,0,103,34,98)
    shade(pot,0,0,111,103,33)
    for(let j=0;j<12;j++){
      const turn=2.4*j+i,size=57-j*2
      piece(sprout,leaf,'leaf',j%3?0xc2ca98:0x979c82,0,2,0,size*.75,size,size,-j*.059,turn)
      piece(weed,leaf,'leaf',0xdbb257,0,1,0,8,20,22,-j*.105,turn)
      piece(vine,leaf,'leaf',0x80a980,0,j*8,0,16,27,38,-.17,turn)
    }
    rod(vine,'wood',0x947049,[-8,0,-10],[-5,128,-13],5)
    rod(vine,'foliage',0x536225,[0,0,0],[0,102,0],4)
    for(let j=0;j<3;j++){
      const f=group(vine,16*Math.sin(j*3-1),42+j*20,16)
      const red=group(f),green=group(f)
      oval(red,'matte',0xde421e,0,0,0,12,10,12)
      oval(green,'matte',0xa6a13f,0,0,0,11,10,11)
      fruit.push({f,red,green})
    }
    return b=>{
      earth.scale.y=b?.tilled?1:.74
      sprout.visible=!!b?.buried&&b.seed==='greens'&&b.growth>2
      vine.visible=!!b?.buried&&b.seed==='tomato'&&b.growth>2
      weed.visible=!!b?.weed
      sprout.scale.setScalar(.22+(b?.growth||0)*.008)
      vine.scale.copy(sprout.scale)
      fruit.forEach(({f,red,green},j)=>{
        f.visible=j>=(b?.trusses||0)&&b?.growth>42
        red.visible=b?.growth>=100&&j===(b?.trusses||0)
        green.visible=!red.visible
      })
    }
  })
  return beds=>rows.forEach((update,i)=>update(beds?.[i]))
}
