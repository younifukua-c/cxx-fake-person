import * as T from '/three/three.module.js'
import {W,H,clamp} from './lens.js'
import {surroundings} from './inspection-room.js'
import {standingFloor} from './footwear.js'

const maps=new Map()
function texture(name){
  if(!maps.has(name))maps.set(name,new T.TextureLoader().loadAsync('/art/'+name+'.webp').then(map=>{
    map.colorSpace=T.SRGBColorSpace
    map.wrapS=map.wrapT=T.RepeatWrapping
    map.anisotropy=4
    return map
  }).catch(error=>{maps.delete(name);throw error}))
  return maps.get(name)
}
function crop(img,x,y,w,h,filter){
  const canvas=document.createElement('canvas')
  canvas.width=W;canvas.height=H
  const pen=canvas.getContext('2d')
  pen.filter=filter
  pen.drawImage(img,x*img.width,y*img.height,w*img.width,h*img.height,-8,-8,W+16,H+16)
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  return map
}
function falloff(){
  const c=document.createElement('canvas')
  c.width=c.height=128
  const pen=c.getContext('2d'),g=pen.createRadialGradient(64,64,0,64,64,64)
  for(const [p,a] of [[0,1],[.25,.67],[.55,.25],[1,0]])g.addColorStop(p,'rgba(255,255,255,'+a+')')
  pen.fillStyle=g;pen.fillRect(0,0,128,128)
  return new T.CanvasTexture(c)
}

export async function inspectionSpace(id,place){
  const porch=!place&&id==='gu'
  const [wood,interior,sky,source]=await Promise.all([
    texture('wood'),texture('interior'),texture('pines'),texture(place||(porch?'porch':'interior'))
  ])
  const group=new T.Group(),soft=falloff()
  const timber=new T.MeshStandardMaterial({map:wood,color:0x8b6a54})
  const dark=new T.MeshStandardMaterial({map:wood,color:0x463933})
  const brass=new T.MeshStandardMaterial({color:0x94633c,roughness:.42,metalness:.36})
  const flame=new T.MeshBasicMaterial({color:0xffe4a2})
  const blockers=[]
  function panel(map,width,height,x,y,z,angle=0){
    const board=new T.Mesh(new T.PlaneGeometry(width,height),new T.MeshBasicMaterial({map}))
    board.rotation.y=angle
    board.position.set(x,y,z)
    group.add(board)
    return board
  }
  // Batch static joinery by material, keeping grain in world units.
  const batches=new Map()
  function box(mat,x,y,z,w,h,d){
    if(!batches.has(mat))batches.set(mat,{xyz:[],norm:[],uv:[]})
    const {xyz,norm,uv}=batches.get(mat)
    const geo=new T.BoxGeometry(w,h,d).toNonIndexed().translate(x,y,z)
    const {position:p,normal:n}=geo.attributes
    for(let i=0;i<p.count;i++){
      const a=p.getX(i),b=p.getY(i),c=p.getZ(i)
      xyz.push(a,b,c);norm.push(n.getX(i),n.getY(i),n.getZ(i))
      uv.push((n.getX(i)?c:a)/1280,(n.getY(i)?c:b)/920)
    }
    geo.dispose()
  }
  function lamp(x,y,z){
    box(flame,x,y,z,86,130,86)
    for(const s of [-1,1]){
      box(brass,x,y+74*s,z,124,19,124)
      for(const d of [-1,1])box(dark,x+43*s,y,z+43*d,9,142,9)
    }
    box(brass,x,y+96,z,70,32,70)
    const halo=new T.Sprite(new T.SpriteMaterial({map:soft,color:0xff9138,opacity:.54,
      depthWrite:false,blending:T.AdditiveBlending}))
    halo.scale.setScalar(690)
    halo.position.set(x,y,z)
    group.add(halo)
    const light=new T.PointLight(0xff933a,142000,1330)
    light.position.set(x,y,z)
    group.add(light)
  }
  const floor=wood.clone()
  floor.repeat.set(3,4)
  const deck=new T.Mesh(new T.PlaneGeometry(5760,6400),new T.MeshStandardMaterial({
    map:floor,color:porch?0x937e75:0x997b62,roughness:porch?.64:.77}))
  deck.position.set(0,standingFloor,-420);deck.rotation.x=-Math.PI/2;group.add(deck)
  for(const [x,z,w,d,opacity] of [[0,0,796,526,.55],[-86,20,197,332,.93],[86,20,197,332,.93]]){
    const shade=new T.Mesh(new T.PlaneGeometry(w,d),new T.MeshBasicMaterial({
      map:soft,color:0x090703,transparent:true,opacity,depthWrite:false}))
    shade.position.set(x,standingFloor+2,z);shade.rotation.x=-Math.PI/2;group.add(shade)
  }
  // The desk, jambs and the distant interior sit at different depths.
  const room=crop(interior.image,.525,.385,.258,.273,'blur(3px) brightness(.88)')
  panel(room,2450,2020,0,981,3150,Math.PI)
  box(dark,0,272,2560,1510,563,440)
  box(timber,0,578,2560,1590,56,500)
  box(brass,0,546,2338,1470,10,11)
  for(const s of [-1,1]){
    box(timber,1610*s,1010,2270,1730,2120,110)
    box(dark,742*s,825,2270,127,1695,200)
    box(brass,684*s,817,2167,11,1660,16)
    box(timber,750*s,100,2270,160,226,244)
    lamp(930*s,1230,2077)
    box(dark,1850*s,929,2188,85,1880,84)
  }
  box(dark,0,1930,2270,4990,600,200)
  box(timber,0,1644,2270,1850,108,267)
  box(dark,0,2100,-325,5000,120,5430)
  for(let z=-2150;z<=2050;z+=1000)box(timber,0,1955,z,4830,190,132)

  let detail,wall,shower
  if(porch){
    const clearing=crop(source.image,.23,.137,.533,.537,'blur(2px) brightness(.8)')
    panel(clearing,5560,3050,0,1360,-3470)
    const forest=crop(sky.image,0,.13,1,.86,'blur(2px) brightness(1.38)')
    for(const s of [-1,1]){
      panel(forest,6020,3200,s*2460,1210,-490,-s*Math.PI/2)
      box(dark,2080*s,345,-160,104,700,4930)
      box(timber,2080*s,696,-160,155,46,4940)
      for(const z of [-2010,-240,1560]){
        box(timber,2020*s,990,z,189,2040,196)
        box(dark,2020*s,149,z,254,324,258)
        for(const y of [296,360,1622,1750])box(brass,2020*s,y,z,206,22,220)
      }
      box(timber,1490*s,971,-2150,182,1988,216)
      box(timber,1830*s,660,-2150,720,64,100)
      lamp(1345*s,1200,-2080)
    }
    // Rain is beyond the railing, never a screen overlay.
    const verts=[]
    for(let i=0;i<760;i++){
      const x=i*1543%4650-2325,z=-3200+i*283%940
      verts.push(x,0,z,x+6,45,z)
    }
    const lines=new T.BufferGeometry()
    lines.setAttribute('position',new T.Float32BufferAttribute(verts,3).setUsage(T.DynamicDrawUsage))
    shower=new T.LineSegments(lines,new T.LineBasicMaterial({color:0xb1dafa,transparent:true,opacity:.28,depthWrite:false}))
    group.add(shower)
  }else{
    for(const s of [-1,1]){
      box(timber,s*2250,1030,-296,115,2120,5960)
      for(let z=-2590;z<2260;z+=1110)box(dark,s*2140,983,z,137,2100,107)
      box(dark,s*2140,600,-80,123,80,4980)
      lamp(s*1990,1180,-370)
    }
    box(dark,0,1000,-3250,4930,2100,90)
    detail=place?surroundings(source.image,place):null
    const map=detail?new T.CanvasTexture(detail.canvas):crop(interior.image,
      ...(id==='dad'?[.041,.286,.445,.445]:[.255,0,.408,.408]),'blur(5px) brightness(.67)')
    map.colorSpace=T.SRGBColorSpace
    wall=panel(map,1,1,0,0,0)
  }
  for(const [mat,{xyz,norm,uv}] of batches){
    const geo=new T.BufferGeometry()
    for(const [name,a,size] of [['position',xyz,3],['normal',norm,3],['uv',uv,2]])
      geo.setAttribute(name,new T.Float32BufferAttribute(a,size))
    const mesh=new T.Mesh(geo,mat)
    group.add(mesh);blockers.push(mesh)
  }
  // Place the evidence wall once on entry. Hit its actual UV after a turn.
  function align(camera){
    if(!wall)return
    const distance=3780,h=2*distance*Math.tan(camera.fov*Math.PI/360)
    wall.quaternion.copy(camera.quaternion)
    wall.position.set(0,0,-distance).applyQuaternion(wall.quaternion).add(camera.position)
    wall.scale.set(h*W/H,h,1)
  }
  function point(ray){
    if(!detail)return
    const contact=ray.intersectObject(wall)[0]
    if(!contact||ray.intersectObjects(blockers)[0]?.distance<contact.distance)return
    return detail.point(contact.uv.x*W,(1-contact.uv.y)*H)
  }
  function constrain(p){
    // Leave shoulder room between the observer and the posts, wall and desk.
    p.x=clamp(p.x,-1720,1720)
    p.z=clamp(p.z,-1820,1800)
  }
  function update(t){
    if(!shower)return
    const a=shower.geometry.attributes.position
    for(let i=0;i<a.count;i+=2){
      const y=((i/2)*391-t*(1420+(i%7)*65))%2520
      a.setY(i,y<0?y+2520:y);a.setY(i+1,a.getY(i)+46+i%31)
    }
    a.needsUpdate=true
  }
  return {group,constrain,align,update,point}
}
