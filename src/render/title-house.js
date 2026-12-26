import * as T from '/three/three.module.js'
const cream=0xe1c697,walnut=0x5a3521,oak=0x835333,slate=0x36414a
const shadow=0x291b16,stone=0x998475,brass=0xd9a35c,shutter=0x29423c
const {PI,hypot,atan2}=Math
// Small pale flecks and torn fibres, multiplied by each board's own stain.
function grain(glass=false){
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=512
  const c=canvas.getContext('2d')
  c.scale(2,2)
  c.fillStyle='#f6ecdb'
  c.fillRect(0,0,256,256)
  let seed=19
  const noise=()=>((seed=seed*16807%2147483647)/2147483647)
  if(glass){
    const sky=c.createLinearGradient(0,0,90,256)
    ;['#362221','#94786a','#fbda9e','#eca34f','#ffdf99'].forEach((t,i)=>sky.addColorStop(i/4,t))
    c.fillStyle=sky
    c.fillRect(0,0,256,256)
    c.fillStyle='#fffbea5c'
    c.transform(1,0,-.84,1,0,0)
    c.fillRect(179,0,49,256)
    c.fillRect(238,0,13,256)
  }else for(let i=0;i<7700;i++){
    const x=noise()*256,y=noise()*256,l=noise()**9*57+.47
    c.fillStyle=noise()<.55?'#32160436':'#ffffff91'
    c.fillRect(x,y,l,.22+noise()*1.5)
    if(x+l>256)c.fillRect(x-256,y,l,1.1)
  }
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=4
  return map
}
// Bake the individual boards, flashing and stone courses together. Only
// the moving door and the illuminated panes need separate draws.
function assembly(){
  const points=[],colors=[],indices=[],uv=[],normals=[]
  const box=new T.BoxGeometry(1,1,1,3,3,3),normal=new T.Vector3(),v=new T.Vector3(),e=new T.Euler(),color=new T.Color()
  let turn=false
  function vertex(x,y,z,u,t){
    points.push(turn?z*turn:x,y,turn?-x*turn:z)
    colors.push(color.r,color.g,color.b)
    uv.push(u,t)
  }
  function block(tint,x,y,z,w,h,d,rx=0,rz=0){
    color.setHex(tint)
    const first=points.length/3
    e.set(rx,0,rz)
    const a=box.attributes
    const radius=Math.min(.165,w*.18,h*.18,d*.18)
    const sx=w-2*radius,sy=h-2*radius,sz=d-2*radius
    for(let i=0;i<a.position.count;i++){
      v.fromBufferAttribute(a.position,i)
      normal.set(Math.abs(v.x)>.4?v.x:0,Math.abs(v.y)>.4?v.y:0,Math.abs(v.z)>.4?v.z:0).normalize()
      v.set(Math.sign(v.x)*sx*.5,Math.sign(v.y)*sy*.5,Math.sign(v.z)*sz*.5).addScaledVector(normal,radius)
      const u=i<32?.5-v.z/d*Math.sign(v.x):.5+v.x/w*(i<80?1:-1)
      const t=i>=32&&i<64?.5-v.z/d*Math.sign(v.y):.5+v.y/h
      v.applyEuler(e)
      normal.applyEuler(e)
      normals.push(turn?normal.z*turn:normal.x,normal.y,turn?-normal.x*turn:normal.z)
      vertex(v.x+x,v.y+y,v.z+z,u,t)
    }
    for(const i of box.index.array)indices.push(first+i)
  }
  function peak(tint,x,y,z,w,h){
    const n=points.length/3
    color.setHex(tint)
    vertex(x-w,y,z,0,0)
    vertex(x+w,y,z,1,0)
    vertex(x,y+h,z,.5,1)
    indices.push(n,n+1,n+2)
    for(let i=0;i<3;i++)normals.push(turn||0,0,turn?0:1)
  }
  function leaf(x,y,z,r,a,tint){
    color.setHex(tint)
    const n=points.length/3
    const c=Math.cos(a)*r,s=Math.sin(a)*r
    for(const [u,t] of [[0,-1],[.6,-.36],[.49,.33],[0,1],[-.48,.27],[-.54,-.34],[0,0]]){
      vertex(x+c*u-s*t,y+s*u+c*t,z+(u||t?0:r*.36),.5+u/2,.5+t/2)
      normals.push(.43*u,.68+t*.31,.77)
    }
    for(let i=0;i<6;i++)indices.push(n+i,n+(i+1)%6,n+6)
  }
  function build(parent,material){
    box.dispose()
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(points,3))
    g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
    g.setIndex(indices)
    g.setAttribute('normal',new T.Float32BufferAttribute(normals,3))
    const mesh=new T.Mesh(g,material)
    parent.add(mesh)
    return mesh
  }
  return {block,peak,leaf,build,side:value=>{turn=value}}
}
function walls(body,light){
  const b=body.block
  function panes(x,y,z,w,h,blinds){
    b(shadow,x,y,z,w+1.9,h+1.6,.94)
    light.block(0xffbd62,x,y,z+.5,w,h,.22)
    for(const side of [-1,1]){
      b(cream,x+side*(w+.62)/2,y,z+.81,.75,h+1.4,.75)
      b(cream,x,y+side*(h+.62)/2,z+.81,w+2.8,.86,1.15)
      if(blinds){
        const u=x+side*(w/2+2.25)
        b(shutter,u,y,z+.49,2.65,h+.9,.8)
        for(let j=-3;j<=3;j++)b(0x476158,u,y+j*1.3,z+.92,2.2,.56,.44,.22)
      }
    }
    b(walnut,x,y,z+.75,.48,h,.45)
    for(let j=-1;j<=1;j+=2)b(walnut,x,y+j*h/6,z+.75,w,.45,.46)
    b(0x896346,x,y-h/2-1.2,z+.52,w+2.6,.75,2)
  }
  b(stone,0,-23,0,73.6,4,29)
  b(shadow,0,-10,0,71.8,22,27.8)
  for(let i=0;i<10;i++)b([0x8e603e,0x976641,0x815436][i%3],0,-19.85+i*2.2,0,72,2.19,28.36,-.056)
  for(const side of [-1,1]){
    b(walnut,side*35.4,-10,14.1,1.55,22.1,1)
    b(cream,side*35.4,-10,14.72,.46,22,.31)
    panes(side*24,-10.5,14.35,8.2,11,true)
    b(walnut,side*24,-2,14.3,23,1.26,1)
  }
  for(const facing of [-1,1]){
    body.side(facing)
    light.side(facing)
    body.peak(walnut,0,.8,35.9,14.24,15.8)
    for(let i=0;i<7;i++)b(oak,0,1.6+i*1.94,36.03,26-i*3.4,1.86,.75)
    for(const x of [-7,7])panes(x,-10,36.25,6,10,false)
    panes(0,6.4,36.4,4.9,5.8,false)
  }
  body.side(false)
  light.side(false)
  // The red masonry gable projects beyond the timber wings.
  b(0x70392a,0,-.8,15,23,9,6)
  for(const s of [-1,1])b(0x70392a,s*8,-13,15,7,15.7,6)
  body.peak(0x904b36,0,3.6,18,11.5,17.5)
  for(let j=0;j<20;j++){
    const y=-20.4+j*2,limit=Math.min(11.5,(21-y)*.655)
    for(let x=-11.5-(j%2)*2.5;x<limit;x+=5){
      const gap=y<-5, left=x+2.5<0
      const l=Math.max(x,-limit,gap&&!left?4.5:-12),u=Math.min(x+5,limit,gap&&left?-4.5:12)
      if(u-l>.26)b([0xab5b3c,0x98492c,0xac5731,0x995039][(j+Math.floor(x+19))%4],(u+l)*.5,y,18,u-l-.21,1.79,.25)
    }
  }
  panes(-3.6,4.8,18.28,4.5,8.3,false)
  panes(3.6,4.8,18.28,4.5,8.3,false)
  for(const s of [-1,1])b(cream,s*10.9,-8.7,18.3,1.03,24.3,.94)
  b(cream,0,11.07,18.21,10,.8,.94)
  b(shadow,0,13.9,18.24,2.57,2.57,.8,0,PI/4)
}
// Two overlapping ranges. Every course sits proud of the row below it.
function rooftops(body,light){
  const b=body.block
  let seed=71
  function roof(x,y,z,width,run,rise){
    const slope=atan2(rise,run),length=hypot(run,rise)
    const rows=Math.ceil(length/2.4),step=length/rows
    const shades=[0x48535b,0x394857,0x525a60,0x465059,0x514f4e,0x38424c]
    for(const s of [-1,1]){
      const angle=s*slope,c=Math.cos(angle),t=Math.sin(angle)
      function plank(u,v,n,w,h,d,tint,tilt=0){
        b(tint,x+u,y+c*n-s*t*v,z+s*c*v+t*n,w,h,d,angle+s*tilt)
      }
      plank(0,length/2,-.29,width,.88,length,shadow)
      for(let j=0;j<rows;j++){
        const u=width/2,v=(j+.5)*step
        for(let k=-u-(j%2)*1.8;k<u;k+=3.6){
          const left=Math.max(-u,k),right=Math.min(u,k+3.6)
          seed=seed*16807%2147483647
          if(right-left>.29)plank((left+right)*.5,v,.28,right-left-.073,.38,step+.28,shades[seed%6],-.126)
        }
      }
      for(const side of [-1,1]){
        plank(side*width/2,length/2,-.42,.87,1.96,length+.71,walnut)
        plank(side*(width/2+.45),length/2,-.61,.25,.65,length+.71,cream)
      }
      plank(0,length,-.85,width+1.16,1.46,1.3,walnut)
      plank(0,length+.65,-.56,width+1,.52,.36,0xaa8c64)
    }
    b(0x626367,x,y+.4,z,width+1.4,1.33,1.85)
  }
  roof(0,17.6,0,76.7,16.5,18.46)
  body.side(true)
  roof(-8.4,22.5,0,24,13.4,20.1)
  for(const x of [-24,24]){
    b(walnut,-10.7,8,x,7.8,7.8,9)
    roof(-9.2,16.05,x,12.4,6,6.5)
  }
  body.side(false)
  for(const x of [-24,24]){
    body.peak(oak,x,9.8,14.61,4.6,5.6)
    for(const s of [-1,1])b(cream,x+s*3.18,8.42,14.82,.63,5.97,.66)
    b(cream,x,5.43,15,8.4,.78,1.23)
    light.block(0xe39b43,x,8.35,14.66,5.63,5.41,.28)
    b(walnut,x,8.35,14.95,.5,5.19,.47)
    b(walnut,x,8.35,14.95,5.85,.51,.47)
    b(walnut,x,11.2,14.95,6.76,.54,.47)
  }
  b(0x775143,24,17,-4,5.14,19.4,5.14)
  for(let j=0;j<8;j++){
    for(const s of [-1,1])b((j+s+1)%3?0x985738:0xb26c4d,24+(j%2)*s*1.34,15.4+j*1.42,-4+(1-j%2)*s*1.34,
      j%2?2.58:5.33,1.27,j%2?5.33:2.58)
  }
  b(stone,24,26.58,-4,6.8,1.36,6.8)
  b(shadow,24,27.24,-4,4.6,.13,4.6)
  for(const s of [-1,1]){
    b(0xad967d,24+s*2.79,27.79,-4,1.08,1.14,6.65)
    b(0xad967d,24,27.79,-4+s*2.79,4.44,1.14,1.08)
  }
}
function entrance(body,light,door){
  const b=body.block
  for(let i=0;i<3;i++)b(i%2?stone:0xb49d83,0,-24.42+i*1.37,23.4-i*.92,23.4-i*1.41,1.48,12.9-i*1.84)
  b(walnut,0,-4.14,22.11,22,1.81,6.87)
  b(slate,0,-3.19,22.14,23.3,1.04,8.8,.19)
  for(let j=-4;j<=4;j++)b(0x766853,j*2.62,-2.71,22.1,.2,.31,8.79,.19)
  for(const s of [-1,1]){
    b(walnut,s*8.34,-12.77,24,1.67,15.93,1.72)
    b(oak,s*8.34,-13,24.91,.67,12.88,.28)
    b(0xc0a17b,s*8.34,-6.17,24,2.84,1.16,2.63)
    b(stone,s*8.34,-19.51,24,2.83,2.5,2.87)
    b(walnut,s*6.67,-6.98,24,1,5.34,1.36,0,-s*.69)
    b(0x5c3321,s*5.06,-12.83,18.82,1.3,15.98,1.39)
    b(brass,s*5.55,-12.83,19.55,.19,15,.14)
    b(0xa95121,s*4.51,-13,16.6,.56,15.33,4.9)
    b(walnut,s*4.32,-17.73,16.6,.41,5.71,4.79)
    b(0x975523,s*4.22,-14.98,16.6,.47,.33,4.75)
  }
  // A recessed vestibule, amber interior transom and a woven runner.
  b(0x66301b,0,-13,14.39,8.96,15.45,.4)
  b(shadow,-.78,-14.13,14.73,5.81,12.86,.46)
  b(0x904222,-.78,-17.14,15,4.88,6.08,.25)
  for(const x of [-1.91,.35])for(const y of [-9.83,-12.49])light.block(0xd47c30,x,y,15,1.89,2.23,.18)
  b(walnut,0,-20.9,16.92,8.56,.85,5.47)
  b(0x813521,0,-20.45,17.06,5.58,.09,4.48)
  for(const x of [-2.49,2.49])b(brass,x,-20.39,17.06,.16,.04,4.49)
  b(0xbb8341,0,-20.57,19.62,8.52,.45,.71)
  b(0x633e2a,0,-20.91,22.24,8.25,.19,3.83)
  b(0x966635,0,-20.8,22.24,7.7,.1,3.28)
  const panel=(c,x,y,z,...size)=>{door.block(c,x,y,z,...size);if(z)door.block(c,x,y,-z,...size)}
  panel(oak,4.22,0,0,8.44,14.68,.69)
  for(const x of [2.28,6.16]){
    for(const y of [-3.2,3.2]){
      panel(shadow,x,y,.38,3.27,5.72,.15)
      panel(0x935232,x,y,.51,2.78,5.26,.26)
      panel(0x703619,x,y,.63,2.31,4.65,.18)
    }
  }
  for(const y of [-5.5,5.5])panel(0x30271e,.6,y,.92,1.48,.56,.35)
  panel(0x392615,7.3,-.32,.85,.76,2.03,.41)
  panel(brass,7.29,.02,1.16,.66,.63,.66)
  panel(brass,6.74,.02,1.53,1.64,.43,.42)
}

// The stone plinth has offset joints. Small ivy leaves follow the corners
// and fan out over the ledges without crossing the shutters or the door.
function planting(body,light){
  const b=body.block,shades=[0x58612c,0x374722,0x576332,0x203c26,0x819349]
  const stones=[0xab9270,0x92775a,0x85725c,0xb09577]
  let seed=83
  const pick=()=>((seed=seed*16807%2147483647)/2147483647)
  for(const side of [-1,1]){
    for(let j=0;j<3;j++){
      for(let k=0;k<5;k++){
        b(stones[(k+3*j)%4],side*(13.5+k*5.06+(j%2)*1.42),-24.54+j*1.65,14.52,4.99,1.62,.84)
      }
      for(let k=0;k<3;k++)b(stones[(k+j)%4],side*36.76,-24.54+j*1.65,(k-1)*9,.92,1.62,8.95)
    }
    b(stones[2],side*24,-20.59,14.24,26.3,.96,1.95)
    b(walnut,side*36,-4.43,13.89,1.37,12.24,1.33)
    b(shadow,side*6.7,-10.74,19.7,1.89,3.68,1.96)
    light.block(0xffd983,side*6.7,-10.74,19.76,2,2.34,2)
    for(let i=0;i<4;i++)b(brass,side*6.7+(i%2-.5)*1.88,-10.74,18.84+Math.floor(i/2)*1.86,.19,2.82,.19)
    b(brass,side*6.7,-9.24,19.7,2.34,.56,2.34)
    for(let j=0;j<6;j++){
      const x=side*(14.2+j*4.24),h=1.9+pick()*1.36
      for(let i=0;i<74;i++){
        const a=i*2.4,t=Math.sqrt(i/74),u=t*Math.cos(a),v=t*Math.sin(a)
        const tint=v<-.32?0x20341a:shades[Math.floor(pick()*5)]
        body.leaf(x+u*2.9,-24.06+h*(1+v),15.32+h*Math.sqrt(1-t*t)+pick(),.5+pick()*.83,a-1.57,tint)
      }
    }
    for(let i=0;i<77;i++){
      const y=-20+pick()*(side===1?14:19)
      const x=side*(34.1+Math.sin(y*.56)+pick()*2)
      body.leaf(x,y,15.6+pick()*.91,.51+pick()*.84,pick()*4,shades[i%5])
    }
  }
}
export function makeHouse(parent){
  const root=new T.Group()
  root.name='Farmhouse'
  parent.add(root)
  const body=assembly(),light=assembly(),door=assembly()
  walls(body,light)
  rooftops(body,light)
  planting(body,light)
  entrance(body,light,door)
  const finish=new T.MeshStandardMaterial({map:grain(),vertexColors:true,roughness:.76})
  const panes=grain(true)
  const glass=new T.MeshStandardMaterial({map:panes,vertexColors:true,roughness:.16,emissive:0xffca7a,emissiveMap:panes})
  body.build(root,finish)
  light.build(root,glass)
  const leaf=door.build(root,finish)
  leaf.position.set(-4.22,-13.05,19.52)
  function animate(focus,time){
    root.position.set(.45,2.4+focus*1.3,0)
    root.scale.setScalar(1.077)
    root.rotation.set(.34-.05*focus,-.37+.055*focus,0)
    leaf.rotation.y=-focus*1.59
    glass.emissiveIntensity=.13+focus*(1.24+.035*Math.sin(time*3.1))
  }
  animate(0,0)
  return animate
}
