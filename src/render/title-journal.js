import * as T from '/three/three.module.js'

function texture(w,h,paint){
  const c=document.createElement('canvas')
  c.width=w;c.height=h
  paint(c.getContext('2d',{willReadFrequently:true}))
  const map=new T.CanvasTexture(c)
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=4
  return map
}

function stroke(c,color,width,...points){
  c.strokeStyle=color;c.lineWidth=width
  c.beginPath();c.moveTo(points[0],points[1])
  for(let i=2;i<points.length;i+=2)c.lineTo(points[i],points[i+1])
  c.stroke()
}

function stamp(c,random){
  const leaf=c.createLinearGradient(184,75,304,448)
  for(const [n,color] of [[0,'#a36425'],[.24,'#ffdf92'],[.53,'#cd8d42'],[.63,'#ffe59f'],[1,'#ab6a27']])
    leaf.addColorStop(n,color)
  c.strokeStyle=leaf;c.lineWidth=3.5
  c.beginPath();c.roundRect(34,31,447,450,21);c.stroke()
  c.lineWidth=1.5;c.beginPath();c.roundRect(46,44,423,424,12);c.stroke()
  for(const x of [46,469])for(const y of [44,468]){
    stroke(c,leaf,4,x-12,y,x,y-12,x+12,y,x,y+12,x-12,y)
  }
  // Vary both the length and the fall of the boughs so the gilded edges catch light in broken tiers.
  c.translate(-25,0)
  c.lineCap='round'
  stroke(c,leaf,13,260,372,258,230)
  stroke(c,leaf,6,258,245,256,92)
  for(let i=0;i<11;i++)for(const side of [-1,1]){
    const y=102+20*i+random()*7,span=(17+i*8.8)*(.86+.24*random())
    stroke(c,leaf,7,257,y,257+side*span*.5,y+20,257+side*span,y+30)
    for(let j=0;j<=12;j++){
      const t=j/12,x=257+side*t*span,b=y+36*t
      stroke(c,leaf,4+random()*3,x,b-4,x+side*(5+i*1.5+random()*8),b+9+random()*18)
    }
  }
  stroke(c,leaf,5,173,397,234,397,256,385,278,397,341,397)
  stroke(c,leaf,3,252,411,256,415,260,411,256,407,252,411)
}

function leather(random){
  return texture(512,512,c=>{
    const dye=c.createRadialGradient(155,124,18,249,246,340)
    dye.addColorStop(0,'#a0643c');dye.addColorStop(.5,'#7a4228')
    dye.addColorStop(.8,'#572e1f');dye.addColorStop(1,'#351c13')
    c.fillStyle=dye;c.fillRect(0,0,512,512)
    // Layer scuffs at several scales. The broader changes survive the title strip's small footprint.
    for(let i=0;i<85;i++){
      const x=random()*512,y=random()*512
      const rub=c.createRadialGradient(x,y,0,x,y,random()*80+14)
      rub.addColorStop(0,random()<.5?'#170c092c':'#e6975223')
      rub.addColorStop(1,'#70371900')
      c.fillStyle=rub;c.fillRect(x-96,y-96,192,192)
    }
    for(let i=0;i<1400;i++){
      const x=random()*512,y=random()*512,len=1+random()**4*25
      stroke(c,random()<.5?'#1b0e0a22':'#eab58128',random()*1.8,x,y,x+len,y+(random()-.2)*len)
    }
    c.lineWidth=13;c.strokeStyle='#eaad6851'
    c.beginPath();c.roundRect(6,6,500,500,42);c.stroke()
    c.lineWidth=5;c.strokeStyle='#200e08bd'
    c.beginPath();c.roundRect(22,20,469,472,32);c.stroke()
    c.save();c.setLineDash([8,5]);c.strokeStyle='#d79b61';c.lineWidth=2;c.stroke();c.restore()
    stroke(c,'#32170a',7,10,0,10,512)
    stroke(c,'#dc9658',2,15,0,15,512)
    c.save();c.shadowColor='#210d04';c.shadowBlur=3;c.shadowOffsetY=4
    stamp(c,random)
    c.restore()
    const img=c.getImageData(0,0,512,512),pixels=img.data
    for(let y=0;y<512;y++)for(let x=0;x<512;x++){
      const k=(y*512+x)*4
      const edge=Math.min(x,y,511-x,511-y)
      const wear=edge<15&&random()>.5?3*(15-edge):0
      const flake=pixels[k+1]>126&&random()<.11?-.55:0
      const grain=(random()+random()-1)*36+wear
      for(let i=k;i<k+3;i++)pixels[i]=pixels[i]*(1+flake)+grain
    }
    c.putImageData(img,0,0)
  })
}

function sheets(random){
  return texture(512,512,c=>{
    const shade=c.createLinearGradient(0,0,490,0)
    shade.addColorStop(0,'#69412b');shade.addColorStop(.79,'#d5b382');shade.addColorStop(1,'#fff2c7')
    c.fillStyle=shade;c.fillRect(0,0,512,384)
    for(let i=0;i<115;i++){
      const l=108+Math.floor(random()*26)
      c.fillStyle='rgb('+(106+l)+','+(81+l)+','+(36+l)+')'
      c.fillRect(0,384+i,512,1)
      if(i%5===0)stroke(c,'#7b4b28a6',1.2,0,385+i,512,384+i+random()*2)
    }
    stroke(c,'#714021',7,0,386,512,386)
    stroke(c,'#8f5938',5,0,499,512,499)
    c.fillStyle='#70472d63'
    for(let i=0;i<1600;i++)c.fillRect(random()*512,random()*510,1,.75)
  })
}

// One rounded solid per board and one for the cut paper. The cut edges occupy a separate UV strip.
function block(w,h,depth,bevel,paper=false){
  const shape=new T.Shape(),x=w/2-bevel,y=h/2-bevel,r=paper?4.4:6.5
  shape.moveTo(-x,-y);shape.lineTo(x-r,-y);shape.quadraticCurveTo(x,-y,x,-y+r)
  shape.lineTo(x,y-r);shape.quadraticCurveTo(x,y,x-r,y);shape.lineTo(-x,y);shape.closePath()
  const core=depth-2*bevel
  const g=new T.ExtrudeGeometry(shape,{depth:core,bevelThickness:bevel,bevelSize:bevel,bevelSegments:4,curveSegments:6})
  g.translate(0,0,-core/2)
  const {position:p,uv}=g.attributes,side=g.groups[1].start
  for(let i=0;i<p.count;i++){
    if(paper&&i>=side)uv.setXY(i,.5+(p.getX(i)+p.getY(i))/(w+h),.136-p.getZ(i)/depth*.22)
    else uv.setXY(i,.5+p.getX(i)/w,(.5+p.getY(i)/h)*(paper ? .72 : 1)+(paper ? .28 : 0))
  }
  return g
}

function binding(){
  const points=[],colors=[]
  for(const side of [-1,1]){
    const end=[[0,.25],[5.6,.25],[6,0],[6.65,0],[7.05,.55],[7.05,1.15],[6.55,1.55],[6.55,4],[6.66,4.1],[6.66,4.7],
      [6.6,4.8],[6.6,6],[7.25,6.7],[7.35,8],[7.25,9.3],[6.6,10],[6.6,11.3],[6.66,11.4],[6.66,12],[6.6,12.1],[6.6,13]]
    if(side>0)end.reverse()
    for(const [r,y] of end)points.push(new T.Vector2(r,(33-y)*side))
  }
  const geo=new T.LatheGeometry(points,32)
  const p=geo.attributes.position
  for(let i=0;i<p.count;i++){
    const y=33-Math.abs(p.getY(i))
    const gold=(y>4&&y<4.8)||(y>11.3&&y<12.1)
    const color=new T.Color(gold?0xe2ab61:y>6&&y<10?0x864a26:0x4b2717)
    colors.push(color.r,color.g,color.b)
  }
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  return geo
}

function ribbon(){
  const pos=[],tint=[],indices=[]
  const path=[[-18,4.99],[-29,4.99],[-30.8,4.95],[-32,4.03],[-33,2.3],[-34,-.6],[-36,-2],[-41,-3],[-46,-3.5]]
  const edge=[-1,-.86,-.72,0,.72,.86,1]
  path.forEach(([y,z],i)=>edge.forEach((t,j)=>{
    const k=pos.length/3
    pos.push(10+t*3.6+i*i*.058,y+(i===path.length-1?2.9*(1-Math.abs(t)):0),z+.15*(1-Math.abs(t)))
    const color=new T.Color(j===1||j===5?0xe5a362:j===3?0xc92823:0x7a1010)
    tint.push(color.r,color.g,color.b)
    if(i&&j)indices.push(k-8,k-1,k,k-8,k,k-7)
  }))
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  g.setAttribute('color',new T.Float32BufferAttribute(tint,3))
  g.setIndex(indices);g.computeVertexNormals()
  return g
}

function tabLeather(random){
  return texture(224,160,c=>{
    const grain=c.createLinearGradient(0,0,22,160)
    for(const [t,color] of [[0,'#301909'],[.14,'#a77044'],[.39,'#965834'],[.79,'#6d371c'],[1,'#371b0f']])
      grain.addColorStop(t,color)
    c.fillStyle=grain;c.fillRect(0,0,224,160)
    for(let i=0;i<3500;i++){
      c.fillStyle=random()<.5?'#2a10072e':'#ffcb8f33'
      c.fillRect(random()*224,random()*160,random()*5,random()*2)
    }
    c.beginPath();c.moveTo(224,17);c.lineTo(80,17)
    c.arc(80,80,63,-Math.PI/2,Math.PI/2,true);c.lineTo(224,143)
    c.lineWidth=9;c.strokeStyle='#452310';c.stroke()
    c.setLineDash([10,7]);c.lineWidth=4;c.strokeStyle='#e4ba79';c.stroke()
  })
}

// The snap is made of two parts. The socket travels with the tab, the stud with the front cover.
function snap(parent,x,z,stud){
  const profile=stud?[[2.6,0],[2.6,.18],[1.4,.23],[1.6,.58],[1.5,.72],[0,.8]]:
    [[3.8,0],[3.8,.26],[3.54,.53],[3.26,.48],[3.16,.26],[2.98,.48],[2.85,.79],[2.4,1.12],[1.52,1.39],[0,1.5]]
  const g=new T.LatheGeometry(profile.map(([r,h])=>new T.Vector2(r,h)),28)
  const p=g.attributes.position,colors=[]
  for(let i=0;i<p.count;i++){
    const h=p.getY(i)
    const col=new T.Color(h<.35?0x5e3514:h<.55?0xe2a652:h<1.04?0xad6c26:0xfada85)
    colors.push(col.r,col.g,col.b)
  }
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  const button=new T.Mesh(g,new T.MeshStandardMaterial({vertexColors:true,metalness:.46,roughness:.32}))
  button.rotation.x=Math.PI/2
  button.position.set(x,0,z)
  parent.add(button)
}

function clasp(book,cover,random){
  const loop=new T.Shape()
  loop.moveTo(28,-9.1);loop.lineTo(36,-9.1);loop.quadraticCurveTo(40.25,-9.1,40.25,-4.5)
  loop.lineTo(40.25,8.53);loop.lineTo(38.62,8.53);loop.lineTo(38.62,-4.5)
  loop.quadraticCurveTo(38.62,-7.58,36,-7.58);loop.lineTo(28,-7.58);loop.closePath()
  const edge={bevelSize:.22,bevelThickness:.25,bevelSegments:3,curveSegments:8}
  const strap=new T.ExtrudeGeometry(loop,{...edge,depth:12.5})
  strap.translate(0,0,-6.25);strap.rotateX(Math.PI/2)
  book.add(new T.Mesh(strap,new T.MeshStandardMaterial({color:0x784123,roughness:.55})))
  const tab=new T.Shape()
  tab.moveTo(0,6.5);tab.lineTo(-12.5,6.5);tab.absarc(-12.5,0,6.5,Math.PI/2,Math.PI*1.5)
  tab.lineTo(0,-6.5);tab.closePath()
  const g=new T.ExtrudeGeometry(tab,{...edge,depth:1.4})
  g.translate(0,0,-.7)
  const {position:p,uv}=g.attributes
  for(let i=0;i<p.count;i++)uv.setXY(i,1+p.getX(i)/19.3,.5+p.getY(i)/13.5)
  const map=tabLeather(random)
  const latch=new T.Mesh(g,new T.MeshStandardMaterial({map,bumpMap:map,bumpScale:.09,roughness:.53}))
  latch.position.set(39.42,0,8.48)
  book.add(latch)
  snap(latch,-12.5,.93,false)
  snap(cover,23.92,1.13,true)
  return latch
}

export function makeJournal(parent){
  let state=1439
  const random=()=>((state=(Math.imul(1664525,state)+1013904223)>>>0)/4294967296)
  const book=new T.Group(),hinge=new T.Group()
  book.name='LeatherJournal'
  parent.add(book);book.add(hinge)
  const map=leather(random)
  const hide=new T.MeshStandardMaterial({map,bumpMap:map,bumpScale:.12,roughness:.57})
  const paper=new T.MeshStandardMaterial({map:sheets(random),roughness:.89})
  const board=block(68,66,2.3,.85)
  const top=new T.Mesh(board,hide),back=new T.Mesh(board,hide)
  const leaves=new T.Mesh(block(66,62,9.8,.33,true),paper)
  const spine=new T.Mesh(binding(),new T.MeshStandardMaterial({vertexColors:true,roughness:.48}))
  const bookmark=new T.Mesh(ribbon(),new T.MeshStandardMaterial({vertexColors:true,roughness:.82,side:T.DoubleSide}))
  book.add(spine,leaves,back,bookmark);hinge.add(top)
  const latch=clasp(book,top,random)
  spine.position.x=-32
  leaves.position.x=2
  back.position.set(3,0,-6.05)
  hinge.position.set(-31,0,6.31);top.position.x=34
  book.rotation.set(-.64,-.22,-.19,'ZYX')
  return (focus,time)=>{
    latch.rotation.y=1.72*T.MathUtils.smoothstep(focus,0,.76)
    hinge.rotation.y=-T.MathUtils.smoothstep(focus,.61,1)*(.295+.009*Math.sin(time*2.1))
    book.position.y=focus*1.1
  }
}
