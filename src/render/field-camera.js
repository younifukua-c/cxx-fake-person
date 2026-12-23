import * as T from '/three/three.module.js'

// Orthographic backplate in 180 × 116 units. The LCD and controls in the HUD
// lie in the same coordinates. Only a turn of the device costs 3D frames.
export function fieldCamera(canvas){
  const renderer=new T.WebGLRenderer({alpha:true,antialias:true,canvas,powerPreference:'low-power'})
  renderer.setSize(900,580,false)
  const scene=new T.Scene(),eye=new T.OrthographicCamera(-90,90,58,-58,.1,640)
  eye.position.z=300
  const casework=new T.Group(),front=new T.Group()
  front.rotation.y=Math.PI
  scene.add(casework)
  casework.add(front)
  const metal=(color,shine=45,specular=0x55514e)=>new T.MeshPhongMaterial({color,shininess:shine,specular})
  const enamel=metal(0x242a2b,50),black=metal(0x090b0d,72,0x292a2c)
  const gunmetal=metal(0x55595a,60),brass=metal(0xd0a268,45,0xffedb3)
  const darkGold=metal(0x825730,34,0xb6a987),red=metal(0xb6311e,48)
  const trim=metal(0xaaa597,65,0xeee5d2)
  function texture(w,h,paint){
    const image=document.createElement('canvas')
    image.width=w;image.height=h
    paint(image.getContext('2d'),w,h)
    const map=new T.CanvasTexture(image)
    map.colorSpace=T.SRGBColorSpace
    return map
  }
  const grain=texture(256,256,(c,w,h)=>{
    const data=c.createImageData(w,h)
    let n=157
    for(let i=0;i<data.data.length;i+=4){
      n=n*16807%2147483647
      const value=24+n%40
      data.data.set([value,value-2,value-3,255],i)
    }
    c.putImageData(data,0,0)
  })
  grain.wrapS=grain.wrapT=T.RepeatWrapping
  grain.repeat.set(.032,.032)
  const leather=new T.MeshPhongMaterial({map:grain,bumpMap:grain,bumpScale:.28,shininess:12,specular:0x151310})
  function mesh(parent,shape,coat,x,y,z){
    const m=new T.Mesh(shape,coat)
    m.position.set(x,y,z)
    parent.add(m)
    return m
  }
  function shell(parent,coat,w,h,d,x,y,z,r=1,b=.42){
    const a=w/2-b,k=h/2-b,s=new T.Shape()
    r=Math.min(r,a,k)
    s.moveTo(-a+r,-k);s.lineTo(a-r,-k);s.quadraticCurveTo(a,-k,a,-k+r)
    s.lineTo(a,k-r);s.quadraticCurveTo(a,k,a-r,k)
    s.lineTo(-a+r,k);s.quadraticCurveTo(-a,k,-a,k-r)
    s.lineTo(-a,-k+r);s.quadraticCurveTo(-a,-k,-a+r,-k)
    const geo=new T.ExtrudeGeometry(s,{depth:d,bevelThickness:b,bevelSize:b,bevelSegments:3,curveSegments:6})
    return mesh(parent,geo,coat,x,y,z-d/2)
  }
  function disc(parent,coat,r,h,x,y,z,up=false){
    const m=mesh(parent,new T.CylinderGeometry(r,r,h,64),coat,x,y,z)
    if(!up)m.rotation.x=Math.PI/2
    return m
  }
  function decal(parent,map,w,h,x,y,z){
    return mesh(parent,new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map,transparent:true}),x,y,z)
  }
  function screw(parent,x,y,z){
    disc(parent,black,1.45,.5,x,y,z)
    disc(parent,trim,1.11,.45,x,y,z+.34)
    mesh(parent,new T.BoxGeometry(1.72,.33,.16),black,x,y,z+.59).rotation.z=.43*x
  }
  function ridges(parent,x,y,z,r,h,n,up=false){
    const ring=new T.Group()
    ring.position.set(x,y,z)
    if(!up)ring.rotation.x=Math.PI/2
    parent.add(ring)
    const grooves=new T.InstancedMesh(new T.BoxGeometry(.64,h,.47),gunmetal,n)
    const pose=new T.Object3D()
    for(let i=0;i<n;i++){
      const a=2*Math.PI*i/n
      pose.position.set(r*Math.sin(a),0,r*Math.cos(a))
      pose.rotation.y=a;pose.updateMatrix()
      grooves.setMatrixAt(i,pose.matrix)
    }
    ring.add(grooves)
  }

  // Magnesium shell, stitched-grain wrap, shouldered dials and shutter release.
  shell(casework,enamel,156,87,31,0,-3,0,8,2)
  shell(casework,leather,157,63,33,0,-10,0,6,1.6)
  shell(casework,darkGold,157.4,2.2,34,0,21,0,1,.35)
  shell(casework,gunmetal,157,18,33,0,31,0,4,1.5)
  shell(casework,black,156,5,34,0,-43,0,2,.65)
  shell(casework,brass,150,.9,34.5,0,-40.8,0,.4,.18)
  for(const x of [-56,55]){
    disc(casework,black,13,3,x,42,0,true)
    disc(casework,brass,12,1.5,x,43,0,true)
    disc(casework,enamel,11.7,6,x,46,0,true)
    ridges(casework,x,46,0,11.8,5,46,true)
    disc(casework,gunmetal,10.8,1,x,49,0,true)
    disc(casework,black,7,.9,x,49.8,0,true)
    disc(casework,x>0?brass:enamel,5.9,1.4,x,50.5,0,true)
    const side=x<0?-1:1
    mesh(casework,new T.TorusGeometry(4.1,.93,10,28),brass,80*side,22,0)
    for(const m of [front,casework])screw(m,side*72,-35.5,18.3)
  }
  shell(casework,black,29,3.8,20,0,42,0)
  for(const x of [-12,12])shell(casework,trim,2,4,20,x,43,0)
  shell(front,leather,32,67,15,-61,-11,20,6,2.6)
  for(const x of [-69,-66,-63])shell(front,black,.68,52,.34,x,-11,30.1,.24,.12)
  shell(front,black,32,13,3,-53,31,18,2)
  shell(front,trim,29,10,1,-53,31,20,1)
  for(let x=-65;x<-40;x+=2.3)shell(front,gunmetal,.48,8.5,.4,x,31,20.93,.2,.12)
  shell(front,black,19,13,4,57,31,18,3)
  shell(front,metal(0x204044),15,9,1,57,31,21,2)
  decal(front,texture(480,90,c=>{
    c.fillStyle='#ffe7b1';c.font='bold 71px Georgia';c.fillText('PINEVEIL',12,74)
  }),49,9,-5,31,18.4)
  disc(front,red,2.2,1,37,31,19)
  // Nested lens barrels, two focusing collars, retaining ring and coated glass.
  for(const [r,z,h,coat] of [[35,19,5,black],[33.5,22,2,brass],[33,26,6,enamel],
    [32,30,2,black],[31,32,2,trim],[30,36,7,enamel],[30.5,40,1.1,brass],[29,41,1.8,black],
    [24,42,1.5,gunmetal],[23,43,1,black],[21,44,.9,darkGold],[20.4,45,.9,black]]){
    disc(front,coat,r,h,6,-7,z)
  }
  ridges(front,6,-7,26,33,5,112)
  ridges(front,6,-7,36,30,5.5,100)
  const optic=texture(512,512,c=>{
    c.translate(256,256)
    c.fillStyle='#f7dcaa';c.font='bold 19px sans-serif';c.textAlign='center'
    const legend='P I N E V E I L     •     1 : 2 . 8     3 5  m m      ✦      M C     •     Ø 4 6'
    for(const [i,char] of [...legend].entries()){
      c.save();c.rotate(i*2*Math.PI/legend.length-1.09);c.fillText(char,0,-223);c.restore()
    }
    const glass=c.createRadialGradient(0,0,26,0,0,168)
    for(const [p,col] of [[0,'#020609'],[.47,'#0a1a24'],[.6,'#174245'],[.74,'#0a1b22'],[1,'#03080b']])glass.addColorStop(p,col)
    c.fillStyle=glass;c.beginPath();c.arc(0,0,174,0,7);c.fill()
    c.rotate(-.53)
    for(const [x,y,w,h,color] of [[-24,-107,106,42,'#8fcedf66'],[-42,-69,18,28,'#fffbedcf'],[28,112,91,24,'#f2a86655']]){
      c.fillStyle=color;c.beginPath();c.ellipse(x,y,w,h,0,0,7);c.fill()
    }
  })
  decal(front,optic,58,58,6,-7,45.6)

  // Rear LCD with a separate optical finder, brass shutter and recessed REC.
  shell(casework,black,110,65,4,-19,-7,19,3)
  shell(casework,gunmetal,103.6,60.5,1,-19,-6.5,21.4,2)
  shell(casework,black,102,59,1,-19,-6.5,22.1,1.6)
  shell(casework,black,25,16,5,-60,33,20,4)
  shell(casework,gunmetal,18,11,2,-60,33,23,2)
  shell(casework,metal(0x233941),15,8,1,-60,33,24.6,1)
  shell(casework,black,84,13,1,-1,32.5,18,2)
  for(const x of [46,66]){
    for(const y of [10,-18]){
      disc(casework,black,9.9,2.9,x,y,19)
      disc(casework,y>0&&x===46?brass:gunmetal,9.1,1.8,x,y,21)
      disc(casework,y>0&&x===46?darkGold:enamel,7.8,1.3,x,y,22.4)
    }
  }
  for(let i=0;i<5;i++)shell(casework,black,1.25,6,.5,46+i*2.45,32,18,.6,.3)
  disc(casework,black,6.3,2,67,32,19)
  for(const x of [-75,74])screw(casework,x,25,18.5)
  scene.add(new T.HemisphereLight(0xfff3df,0x8e8580,1.35))
  for(const [x,y,z,power,color] of [[-3,4,4,2.4,0xffe1b7],[3,2,1,1.3,0xb3dcff],[-4,1,-3,3.3,0xffbd67]]){
    const light=new T.DirectionalLight(color,power)
    light.position.set(x,y,z);scene.add(light)
  }
  return (fraction,yaw=0,pitch=0)=>{
    const closed=1-fraction
    casework.rotation.set(.21*closed+pitch,(Math.PI-.32)*closed+yaw,-.075*closed,'XYZ')
    renderer.render(scene,eye)
  }
}
