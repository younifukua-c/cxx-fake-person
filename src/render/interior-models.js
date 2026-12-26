import * as T from '/three/three.module.js'
import {joint,oval,seam,mesh} from './sculpt.js'
import {appleForm,fruitSkin} from './estate-fruit.js'
import {finish,block,turned,ring,drape,contact} from './interior-craft.js'
import {upholstered} from './upholstery.js'
import {soupBowl,kettle,kitchenRack,pantryTin} from './tableware.js'

const oak=finish('oak',0xaa6338),walnut=finish('oak',0x713d29),dark=finish('oak',0x482315)
const cherry=finish('oak',0x904522),honey=finish('oak',0xd18b52)
const brass=finish('brass',0xe3a24e),iron=finish('steel',0x403530),ivory=finish('glaze',0xf0dab0)
const flame=new T.MeshBasicMaterial({color:0xffedb1})
const sides=[-1,1]

// The dimensions are in the unzoomed lodge projection. All objects on a
// surface use its local frame, including the light source and the food.
function lamp(root,x,y,z,banker){
  const stem=joint(root,x,y,z)
  contact(stem,1,0,1,22,22)
  turned(stem,brass,0,0,0,[[0,0],[12,0],[12,2],[10,3],[8,5],[4,6],[2,10],[1.6,24],[4,25],[3,27],[0,27]])
  ring(stem,iron,0,2.7,0,11,.7)
  if(banker){
    const glass=new T.MeshStandardMaterial({color:0x254527,emissive:0x242c06,roughness:.19})
    seam(stem,brass,1.4,[[-22,35,0],[-18,25,0],[0,22,0],[18,25,0],[22,35,0]])
    block(stem,glass,0,36,0,42,16,24,7).rotation.x=-.13
    block(stem,flame,0,29,1,38,2,21).rotation.x=-.13
    for(const s of sides)oval(stem,brass,s*21,35,0,2,2,2)
    seam(stem,brass,.45,[[15,30,5],[15,14,5]])
    oval(stem,brass,15,14,5,1.2,1.8,1.2)
  }else{
    stem.scale.setScalar(.87)
    turned(stem,flame,0,7,0,[[4,0],[8,3],[7,12],[6,18],[3,19]])
    turned(stem,iron,0,23,0,[[0,0],[9,0],[9,2],[5,4],[4,8],[0,8]])
    for(const s of sides)seam(stem,iron,1,[[s*6,6,0],[s*9,11,0],[s*9,21,0],[s*6,25,0]])
    seam(stem,brass,.72,[[-8,24,0],[-6,37,0],[5,37,0],[8,24,0]])
  }
  const bulb=new T.PointLight(0xffad45,banker?5100:2650,banker?123:88,2)
  bulb.position.set(0,banker?25:15,4);stem.add(bulb)
  return bulb
}

function book(parent,x,y,z,angle,open=false){
  const cover=joint(parent,x,y,z)
  cover.rotation.y=angle
  const paper=finish('linen',0xffe6b2)
  if(!open)contact(cover,13,-1,0,31,37)
  for(const s of open?sides:[1]){
    const leaf=joint(cover)
    leaf.rotation.z=-s*(open?.105:0)
    block(leaf,dark,s*14,0,0,29,2,39)
    block(leaf,paper,s*14,3,0,27,5,37)
    if(!open){
      block(leaf,walnut,s*14,6,0,29,1.4,39)
      for(const a of sides)block(leaf,brass,s*14,6.9,a*15,24,.3,.8,.1)
    }else{
      for(let i=0;i<8;i++)block(leaf,0xa37a56,s*14,5.6,-12+i*3.3,16+4*Math.sin(i),.14,.42,.06)
      block(leaf,0x924935,s*6,5.65,0,.5,.14,33,.05)
    }
  }
}

function plankTop(parent,w,d,h,apron=13){
  const top=joint(parent,0,h,0)
  block(top,dark,0,-7,0,w-2,6,d-2,2)
  for(let i=0;i<5;i++){
    const board=block(top,i%2?oak:cherry,0,-2.6,(i-2)*d/5,w,5.2,d/5,1)
    board.rotation.y=i%2?Math.PI:0
  }
  for(const s of sides){
    block(top,walnut,0,-7.5-apron*.5,s*(d/2-8),w-14,apron,5)
    block(top,walnut,s*(w/2-8),-7.5-apron*.5,0,5,apron,d-14)
    block(top,oak,0,-5-apron,s*(d/2-6),w-16,1.5,2,.5)
    for(const q of sides){
      const foot=joint(parent,s*(w/2-10),0,q*(d/2-10))
      contact(foot,0,0,0,16,16)
      turned(foot,walnut,0,0,0,[[0,0],[5,0],[6,3],[4,6],[3,h*.5],[6,h*.58],[5,h*.64],[5,h-10]])
      ring(foot,brass,0,4,0,5,.7)
      block(foot,cherry,0,h-16,0,12,16,12)
      oval(foot,brass,0,h-15,q*6,1.2,1.2,1)
    }
  }
  return top
}

function bouquet(table){
  const vase=joint(table,-8,1,0)
  const glaze=finish('glaze',0x5d4432)
  contact(vase,0,1,0,21,21)
  turned(vase,glaze,0,0,0,[[0,0],[7,0],[10,4],[9,15],[5,22],[5,25],[3,25],[3,15]])
  ring(vase,brass,0,24,0,5,.85)
  for(let i=0;i<9;i++){
    const a=i*2.4,r=14+13*(i%4)/3,x=r*Math.cos(a),z=r*Math.sin(a),y=42+13*Math.cos(i*5)
    seam(vase,dark,.68,[[0,16,0],[x*.3,31,z*.3],[x,y,z]])
    for(let j=0;j<5;j++){
      const t=1-j*.1,u=x*t+3*Math.sin(j*4+i),v=y*t+5*j*.3,w=z*t+2*Math.cos(j*2)
      if(j%2)oval(vase,0x6b5a27,u,v,w,1.35,4,1).rotation.z=Math.sin(i*5+j)
      else oval(vase,fruitSkin(i%2?0xbe3b19:0xe16527),u,v,w,2.2,2.2,2.2)
    }
  }
}

const table={x:6,z:9,yaw:.36}
function dining(parent){
  const base=joint(parent,table.x,0,table.z)
  base.rotation.y=table.yaw
  // Seated elbows are 100–112 units above the floor. Keep the apron
  // shallow so the upper legs have clearance underneath.
  const top=plankTop(base,190,80,108,5)
  const runner=joint(top,-8,0,0)
  drape(runner,finish('linen',0xd1a375),45,[[-34,-43],[-3,-43],[1,-40],[1.2,-18],
    [1.3,0],[1.3,23],[1.1,40],[-2,43],[-14,43],[-37,44]],1.35)
  for(let j=0;j<16;j++)seam(runner,finish('linen',0xb78b5e),.5,[[j*2.7-20,-35,44],[j*2.7-20,-41+Math.cos(j),44]])
  const flowers=joint(top,8,0,-12)
  flowers.scale.setScalar(.69)
  bouquet(flowers)
  const apples=joint(top,-48,0,0)
  const fruit=appleForm()
  contact(apples,0,0,0,26,23)
  turned(apples,walnut,0,0,0,[[0,0],[9,0],[17,7],[17,9],[15,9],[8,3],[0,3]])
  for(let i=0;i<5;i++){
    const a=i*1.57,x=i===4?0:Math.cos(a)*8,z=i===4?0:Math.sin(a)*8,y=i===4?15:9
    const apple=mesh(apples,fruit,fruitSkin(i%3?0xbe3414:0xf19734),x,y,z)
    apple.scale.set(5.35,5.75,5.35)
    apple.rotation.y=a
    seam(apples,dark,.65,[[x,y+4,z],[x+1,y+7,z]])
  }
  const place=joint(top,35,0,19)
  contact(place,0,0,0,34,29)
  turned(place,walnut,0,0,0,[[0,0],[20,0],[23,2],[23,3],[21,3],[17,1.5],[0,1.5]])
  ring(place,brass,0,3,0,22,.5)
  const bowl=joint(place,0,7,0)
  bowl.scale.setScalar(.185)
  soupBowl(bowl).towel.visible=false
  return {meal:place,steam:joint(bowl,0,28,0)}
}

function chair(parent,id,seat){
  const base=joint(parent)
  base.rotation.y=Math.PI/2-seat.face
  base.scale.set(1.18,1,1.14)
  block(base,cherry,0,53,0,42,5,42,2)
  block(base,finish('hide',0x864224),0,56,0,38,3,39,1.4)
  const back=joint(base)
  for(const s of sides){
    for(const q of sides){
      contact(base,s*17,0,q*17,8,8)
      turned(q<0?back:base,walnut,s*17,0,q*17,[[0,0],[2,0],[3,5],[2,9],[2.8,40],[3.2,47],[3.2,53]],12)
    }
    block(base,oak,s*17,21,0,3,3,35)
    block(s<0?back:base,walnut,0,24,s*17,35,3,3)
    block(back,oak,s*18,81,-20,4,58,4).rotation.x=-.09
  }
  block(back,cherry,0,51,-20,41,6,3,1)
  for(let i=-2;i<=2;i++)block(back,walnut,i*6,80,-20,2.6,51,3).rotation.x=-.09
  block(back,oak,0,107,-22,42,9,6,2.5)
  block(back,cherry,0,101,-22,39,3,5)
  for(const s of sides)oval(back,brass,17*s,107,-25,1,1,1)
  return {chair:id,chairBack:Math.sin(seat.face)<-.5?back:null}
}

function stool(parent){
  const hide=finish('hide',0x7e3520)
  turned(parent,walnut,0,0,0,[[0,49],[23,49],[26,52],[26,55],[24,57],[0,57]])
  turned(parent,hide,0,0,0,[[0,54],[23,54],[26,56],[26,59],[23,62],[0,63]])
  ring(parent,honey,0,56,0,25.5,.8)
  ring(parent,brass,0,21,0,21,1.7)
  for(const s of sides)for(const q of sides){
    const leg=joint(parent,s*16,0,q*16)
    contact(leg,0,0,0,9,9)
    leg.rotation.z=.065*s
    leg.rotation.x=-.065*q
    turned(leg,oak,0,0,0,[[0,0],[3,0],[3.4,5],[2.5,13],[3.1,25],[4,44],[4,51]],14)
  }
}

function tea(parent){
  const base=joint(parent,6,0,0)
  base.rotation.y=.44
  const table=plankTop(base,131,68,49)
  book(table,-51,1,-6,-.15)
  book(table,-49,8,-8,.04)
  const cup=joint(table,2,1,8)
  contact(cup,0,-1,0,15,14)
  turned(cup,ivory,0,0,0,[[0,0],[5,0],[7,12],[6,13],[5,11],[0,11]])
  oval(cup,dark,0,12,0,6,.6,6)
  ring(cup,ivory,7,7,0,3.6,.94).rotation.x=0
  return {light:lamp(table,33,0,-8,false)}
}

function piping(parent,c,w,h,d,r,y){
  const x=w/2-r,z=d/2-r
  const radius=Math.sqrt(r*r-Math.max(0,y-(h/2-r))**2)
  const points=[]
  for(let corner=0;corner<4;corner++){
    const cx=corner===0||corner===3?x:-x,cz=corner<2?z:-z
    for(let i=0;i<=6;i++){
      const t=(corner+i/6)*Math.PI/2
      points.push([cx+Math.cos(t)*radius,y,cz+Math.sin(t)*radius])
    }
    const end=points.at(-1)
    for(let i=1;i<8;i++){
      const delta=i/4
      points.push([end[0]-(corner%2?0:cx*delta),y,end[2]-(corner%2?cz*delta:0)])
    }
  }
  seam(parent,c,.83,[...points,points[0]])
}

function lounge(parent,sofa){
  const seat=joint(parent,sofa?0:5,0,sofa?-4:62)
  seat.rotation.y=sofa?Math.PI+.45:.36
  const span=sofa?254:117,backHeight=sofa?104:113
  const hide=finish('hide',sofa?0x525339:0x9c4e2d),welt=finish('hide',sofa?0x332819:0x653222)
  block(seat,walnut,0,18,0,span+12,12,90,4)
  block(seat,hide,0,30,0,span+16,22,98,9)
  for(const s of sides)for(const q of sides){
    contact(seat,s*(span/2-6),0,q*39,23,22)
    turned(seat,dark,s*(span/2-6),0,q*39,[[0,0],[6,0],[5,5],[8,9],[6,14],[0,15]])
  }
  const back=joint(seat,0,40,-39)
  back.rotation.x=-.13
  upholstered(back,hide,0,(backHeight-40)/2,0,span+8,backHeight-40,32,15,'back')
  for(let i=0;i<(sofa?3:1);i++){
    const width=(span-31)/(sofa?3:1),x=sofa?(i-1)*width:0
    const pad=joint(seat,x,47,13)
    upholstered(pad,hide,0,0,0,width-1,22,76,10,'cushion')
    piping(pad,welt,width-1,22,76,10,5)
    upholstered(back,hide,x,(backHeight-39)/2,11,width,backHeight-45,25,12,'tuft')
    for(const a of sides)for(const b of sides)oval(back,welt,x+a*width*.22,(backHeight-39)*.5+b*13,22.45,2.4,2.3,1.35)
  }
  for(const s of sides){
    const arm=joint(seat,s*span/2,sofa?0:-11,sofa?0:-13)
    if(!sofa)arm.scale.z=.78
    block(arm,hide,0,48,2,27,54,99,11)
    upholstered(arm,hide,0,73,2,36,33,111,16,'arm')
    for(let i=0;i<17;i++){
      const a=i*.37
      oval(arm,brass,12*Math.cos(a),73+12*Math.sin(a),57,1.25,1.25,1.25)
    }
    for(let i=0;i<5;i++)oval(arm,brass,s*9,31+i*6,51,1.2,1.2,1.2)
  }
  if(!sofa)return
  // The rear panel is visible from the daily camera. Stitch each hide to
  // the frame and return the welt around the rolled upper edge.
  for(const sign of sides){
    const x=sign*span/6
    seam(back,welt,.54,[[x,.1,-2],[x,2,-8],[x,6,-13],[x,13,-16],[x,32,-16.7],
      [x,50,-16.35],[x,58,-13.5],[x,62,-8],[x,64,0],[x,63,6]])
  }
  for(let i=-15;i<=15;i++)oval(seat,brass,i*8.1,25,-47.85,.76,.76,.63)
  const throwRug=joint(back,-26,0,0)
  throwRug.rotation.y=Math.PI
  drape(throwRug,finish('plaid',0xdc6144),101,[[35,-25],[54,-24],[64,-16],
    [66,-6],[66,6],[62,15],[55,19],[44,20],[26,21],[10,21]],2.8)
  for(let i=0;i<31;i++){
    const x=i*3.24-49
    seam(throwRug,i%2?0x9e4531:0x452719,.82,[[x,12,22],[x+.6,4+2*Math.cos(i),21]])
  }
}

function phone(root){
  const black=finish('steel',0x252121)
  contact(root,1,0,0,30,22)
  block(root,black,0,4,0,30,8,24,4)
  block(root,black,0,9,-2,24,10,15,4)
  const dial=joint(root,0,10,5)
  dial.rotation.x=.6
  ring(dial,brass,0,3,1,7,1)
  oval(dial,ivory,0,3,1,3,.5,3)
  for(let i=0;i<10;i++)oval(dial,brass,5*Math.sin(i*.55),3,1+5*Math.cos(i*.55),.8,.8,.8)
  seam(root,black,3.5,[[-16,16,-5],[-10,21,-5],[10,21,-5],[16,16,-5]])
  for(const s of sides)oval(root,black,15*s,16,-5,6,5,7)
  seam(root,black,1.2,[[18,17,-6],[23,8,-11],[22,2,0],[19,1,8],[13,3,8]])
}

function desk(parent){
  const base=joint(parent,4,0,0)
  base.rotation.y=-.6
  block(base,walnut,0,44,0,202,86,86,4)
  for(let i=-2;i<=2;i++){
    block(base,dark,i*38,43,43,35,61,4)
    block(base,walnut,i*38,43,46,31,55,3)
    block(base,oak,i*38+18,43,46,3,68,4)
  }
  for(const s of sides){
    block(base,dark,s*101,43,0,4,62,73)
    block(base,walnut,s*103,43,0,3,57,69)
  }
  for(const y of [6,80]){
    block(base,cherry,0,y,0,211,9,96,3)
    block(base,oak,0,y+4,0,212,2,97)
  }
  block(base,dark,0,87,0,219,6,103,2)
  block(base,oak,0,91,0,221,4,104,2)
  const top=joint(base,0,93,0)
  contact(top,0,1.5,4,58,43)
  block(top,finish('hide',0x543522),0,.8,4,83,1.5,56,.6)
  book(top,-1,5,5,-.12,true)
  const bell=joint(top,52,0,19)
  contact(bell,0,0,0,17,17)
  turned(bell,iron,0,0,0,[[0,0],[10,0],[10,3],[0,3]])
  turned(bell,brass,0,3,0,[[0,0],[9,0],[8,4],[5,7],[1,8],[1,10],[3,11],[0,11]])
  phone(joint(top,76,0,-9))
  return {light:lamp(top,-69,0,4,true)}
}

function crate(parent){
  const box=joint(parent)
  box.rotation.y=.4
  block(box,dark,0,34,0,96,52,58)
  const tin=joint(box,13,72,-6)
  tin.rotation.y=-box.rotation.y
  tin.scale.setScalar(.86)
  pantryTin(tin)
  for(const s of sides){
    for(let i=-3;i<=3;i++)block(box,oak,i*14,44,s*31,14,87,5)
    for(let i=-2;i<=2;i++)block(box,oak,s*49,44,i*12,5,87,12)
    for(const q of sides){
      block(box,honey,s*46,44,q*34,9,87,6)
      for(const y of [7,80])oval(box,iron,s*46,y,q*40,1.6,1.6,1.6)
    }
    for(const y of [6,81]){
      block(box,honey,0,y,s*35,103,10,7)
      block(box,honey,s*50,y,0,7,10,64)
    }
    block(box,oak,0,43,s*35,100,10,5).rotation.z=s*.68
  }
  const hinge=joint(box,0,87,-34)
  for(let i=-3;i<=3;i++)block(hinge,oak,i*15,3,34,15,6,70)
  for(const s of sides)block(hinge,iron,39*s,6,34,6,3,71)
  block(hinge,brass,0,-2,70,10,15,3)
  return {hinge,tin}
}

export function buildInterior(layout){
  const parts=[]
  function add(id,build,{anchor=id,at,offset=0,slope=0,ground=true}={}){
    const root=new T.Group()
    root.name=id
    const nodes=build(root)
    parts.push({root,anchor,at,offset,slope,ground,...nodes})
  }
  add('desk',desk,{offset:-28,slope:.31})
  add('stool',stool)
  add('sofa',p=>lounge(p,true),{offset:43,slope:-.22})
  add('fireside',p=>lounge(p,false),{offset:16,slope:-.16})
  add('tea',tea,{offset:22,slope:-.2})
  add('dining',dining,{offset:9,slope:-.17})
  const {seats}=layout.dining
  for(const [id,seat] of Object.entries(seats)){
    add('dining-'+id,p=>chair(p,id,seat),{anchor:'dining'})
  }
  add('crate',crate,{at:[364,810],offset:6,slope:-.18})
  add('pot',root=>({cook:kettle(root)}),{at:[678,186],ground:false})
  add('rail',root=>({hang:kitchenRack(root)}),{at:[738,128],ground:false})
  return parts
}
