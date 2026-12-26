import * as T from '/three/three.module.js'
import {paint,noise} from './garden-craft.js'
import {finishSurface,surface} from './estate-surfaces.js'

const walnut=0x75422a,edge=0xbd8249,brass=0xcb9855
const sides=[-1,1]
const lathe=profile=>new T.LatheGeometry(profile.map(([r,y])=>new T.Vector2(r,y)),18)

// A beam tapers from the burr into a crown. Grow the tines off the
// centreline of the beam so they share its curvature at their roots.
function antler(a,p,points,radius){
  const path=new T.CatmullRomCurve3(points.map(q=>new T.Vector3(...q)))
  const n=points.length*4,g=new T.TubeGeometry(path,n,1,12,false)
  const {position:v,uv}=g.attributes
  const stain=new T.BufferAttribute(new Float32Array(3*v.count),3)
  for(let j=0;j<=n;j++){
    const at=path.getPointAt(j/n)
    for(let k=0;k<=12;k++){
      const i=j*13+k,t=j/n
      const groove=Math.cos(k*Math.PI+j*.17)
      const r=.15+radius*(1-t**1.25)*(.95+.075*groove)
      const wear=.54+2.98*t**1.8+.22*groove
      stain.setXYZ(i,wear,wear*(.68+.49*t),wear*(.49+.76*t))
      const q=new T.Vector3().fromBufferAttribute(v,i).sub(at).multiplyScalar(r).add(at)
      v.setXYZ(i,q.x,q.y,q.z)
      uv.setXY(i,k/22,j/n)
    }
  }
  g.setAttribute('color',stain)
  g.computeVertexNormals()
  a.piece(p,g,'antler',0xd9b68a,0,0,0,1,1,1)
}

function trophy(a,p){
  const {piece,oval,beam,surfaces}=a
  surfaces.antler=finishSurface('plaster')
  surfaces.antler.normalScale.setScalar(.81)
  surfaces.antler.vertexColors=true
  surfaces.burr=finishSurface('plaster')
  const shape=new T.Shape()
  shape.moveTo(0,-28)
  for(const s of [1,-1]){
    if(s===1){
      shape.bezierCurveTo(25,-19,15,-5,23,16)
      shape.bezierCurveTo(11,18,13,23,0,27)
    }else{
      shape.bezierCurveTo(-13,23,-11,18,-23,16)
      shape.bezierCurveTo(-15,-5,-25,-19,0,-28)
    }
  }
  const plaque=new T.ExtrudeGeometry(shape,{depth:2,bevelThickness:1,bevelSize:1,bevelSegments:2,curveSegments:7})
  const {uv}=plaque.attributes
  for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)/60+.5,uv.getY(i)/60+.5)
  for(const [z,w,c] of [[3,1,0x623517],[6,.94,0xf1c180],[8,.896,0xab6337]])
    piece(p,plaque,'wood',new T.Color(c).multiplyScalar(2.25),0,199,z,w,w,.93)
  beam(p,'brass',0xb78951,0,184,11,17,5,.8)
  // The bronze strap spans the cut roots. Its rivet faces into the room.
  oval(p,'iron',0x38291e,0,200,16,8,5.25,4.1)
  piece(p,new T.TorusGeometry(3.6,.52,6,24),'brass',0xcb934a,0,200,20.2,1,1,1)
  oval(p,'brass',0xc6863e,0,200,20.6,1.55,1.55,.73)
  for(const s of sides){
    oval(p,'brass',0xffdc8f,s*7,184,11.7,.56,.56,.5)
    oval(p,'burr',0xa0794b,s*6,201,13,6,5,5)
    const branch=(arr,r)=>antler(a,p,arr.map(([x,y,z])=>[s*x,201+y+(s>0?.05*x:0),z]),r)
    branch([[5,-2,14],[15,1,20],[30,7,23],[43,17,21],[51,30,15],[52,36,12]],4.9)
    branch([[12,0,19],[15,6,22],[14,18,25],[10+s,26-3*s,28]],2.5)
    branch([[25,5,22],[29,11,24],[31,22,22],[27+3*s,34+2*s,19]],2.42)
    branch([[39,14,22],[42,20,24],[43,28,26],[41-2*s,36-2*s,24]],1.9)
    branch([[44,18,21],[53,24,23],[62+2*s,30-s,26]],1.66)
    for(let i=0;i<4;i++)oval(p,'burr',0xcdac77,s*(7+i*.89),200+i*.23,16+i*.51,2,4.7-i*.23,4,.22,.34,s*.48)
  }
}

function candles(a,p){
  const {piece,oval,rod,glow}=a,random=noise(57)
  const candlestick=lathe([[0,0],[7,0],[7,1.1],[6,1.4],[6,2],[4,2.2],[2,4],[3,5],[3,6],
    [1.4,7.2],[1.3,12],[2,13],[2,14],[4,15],[5.6,16],[5.8,17],[3.2,17],[3.1,20],[0,20]])
  const wax=lathe([[0,0],[2.6,0],[2.8,10],[2.55,16],[2,16.5],[1,15.5],[0,15]])
  const lights=[]
  for(const s of sides){
    const x=s*81
    for(const [d,z,stem,h] of [[0,31,1.11,21],[s*14,40,.58,13],[-s*11,40,.78,s===1?17:11]]){
      const base=159+19*stem,tip=base+h
      a.shade(p,x+d,z,24,25,159.12)
      piece(p,candlestick,'brass',brass,x+d,159,z,1,stem,1)
      piece(p,wax,'china',0xffe7b6,x+d,base,z,1,h/16,1)
      for(let j=0;j<4;j++){
        const a=random()*Math.PI,drop=h*(.08+random()*.4)
        oval(p,'china',0xf7d69a,x+d+Math.cos(a)*2.56,tip-drop*.5,z+Math.sin(a)*2.56,.52,drop*.56,.48)
      }
      rod(p,'matte',0x442219,[x+d,tip-1,z],[x+d+.42,tip+2,z],.59)
      oval(p,'bulb',0xffedab,x+d,tip+3.2,z,1.27,3.1,1.24,0,0,d*.007)
      glow(p,x+d,tip+4,z+4,46,0xff9629,.83)
    }
    const point=new T.PointLight(0xffad53,2500,96)
    point.position.set(x,195,27)
    p.add(point)
    lights.push(point)
  }
  return t=>lights.forEach((o,i)=>{o.intensity=2490+130*Math.sin(t*5.7+i)+72*Math.cos(t*10-i)})
}

export function mantel(a,p){
  const {beam,oval,piece,surfaces}=a
  // Recessed lime panel with local contact occlusion around timber and
  // shield. Lighting remains dynamic on the actual plaster and wood.
  const panel=surface('limewash',{normal:.68,rough:.98})
  panel.color.setRGB(4.3,4.95,5.8)
  // Take adjacent flake-free strips for the repaired wall above the cabinet.
  // Only the texture coordinates change. Keep the maps shared between walls.
  function plaster(kind,color,x,y,z,w,h,u,v,du,dv){
    const g=new T.PlaneGeometry(1,1)
    const uv=g.attributes.uv
    if(surfaces[kind].aoMap)g.setAttribute('uv1',uv.clone())
    for(let i=0;i<uv.count;i++)uv.setXY(i,u+du*uv.getX(i),v+dv*uv.getY(i))
    piece(p,g,kind,color,x,y,z,w,h,1)
  }
  surfaces.oldLime=panel.clone()
  plaster('oldLime',0xb69a78,186,148,.12,152,171,.752,.61,.292,.34)
  plaster('oldLime',0xb69a78,-127,148,.12,45,171,.81,.61,.087,.34)
  panel.aoMap=paint(512,(ctx,n)=>{
    ctx.fillStyle='#fff';ctx.fillRect(0,0,n,n)
    ctx.shadowColor='#111';ctx.shadowBlur=28;ctx.lineWidth=20
    ctx.strokeRect(0,0,n,n)
    ctx.save();ctx.translate(256,264);ctx.scale(1,2.65)
    const g=ctx.createRadialGradient(1,0,12,1,0,74)
    g.addColorStop(0,'#272727');g.addColorStop(1,'#fff')
    ctx.fillStyle=g;ctx.fillRect(-77,-74,154,148)
    ctx.restore()
  })
  panel.aoMap.colorSpace=T.NoColorSpace
  panel.aoMap.channel=1
  // Retain the soft indirect candle wash when either point light is
  // outside the shared room light budget. Direct highlights still flicker.
  panel.emissiveMap=paint(128,(ctx,n)=>{
    ctx.fillStyle='#000';ctx.fillRect(0,0,n,n)
    ctx.scale(1,2.53)
    for(const s of sides){
      const x=n/2+s*51
      const halo=ctx.createRadialGradient(x,29,1,x,29,29)
      halo.addColorStop(0,'#fff');halo.addColorStop(.42,'#aaa');halo.addColorStop(1,'#000')
      ctx.fillStyle=halo;ctx.fillRect(x-29,0,58,58)
    }
  })
  panel.emissiveMap.channel=1
  panel.emissive.setRGB(.111,.037,.006)
  surfaces.chimneyBreast=panel
  plaster('chimneyBreast',0xb8916d,0,198,2,203,80,.036,.16,.365,.142)
  for(const s of sides){
    for(const [x,z,w,d,c] of [[104,4,9,9,walnut],[99,4,2,4,edge],[96,3,1.3,2.6,walnut]])
      beam(p,'wood',c,s*x,197,z,w,80,d)
    for(const [x,z,w,d,c] of [[86,42,20,8,walnut],[86,47,14,5,edge],[86,50,11,4,walnut]]){
      beam(p,'wood',c,x*s,122,z,w,39,d)
    }
    for(let j=0;j<6;j++)beam(p,'wood',j%2?0x693719:0x97542a,s*86,117+j*4,51+j*.9,16+j*.95,5,5+j*1.7)
    oval(p,'brass',brass,s*86,111,54,3.8,3.8,1.3)
  }
  for(const [y,h,w,d,c] of [[140,9,201,52,walnut],[144,3,211,56,edge],[147,4,217,59,walnut],
    [150,2,220,62,0x4c2917],[153,5,223,64,walnut],[157,4,226,66,0x965837],
    [234,3,203,9,walnut],[237,3,212,12,edge]])
    beam(p,'wood',c,0,y,d/2,w,h,d)
  for(let i=-9;i<=9;i++)beam(p,'wood',0xad6a39,i*8,138,51,4.7,6,6)
  trophy(a,p)
  return candles(a,p)
}
