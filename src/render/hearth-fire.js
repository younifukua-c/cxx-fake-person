import * as T from '/three/three.module.js'
import {noise,paint} from './garden-craft.js'

// Flow a tiled field up three staggered, corrugated flame fronts. Firewood
// and the bars pass between them and occlude the translucent tips in depth.
function combustion(time){
  const rng=noise(389)
  const field=paint(128,(ctx,n)=>{
    const pixels=ctx.createImageData(n,n)
    for(let i=0;i<pixels.data.length;i+=4){
      pixels.data[i]=pixels.data[i+1]=pixels.data[i+2]=rng()*255
      pixels.data[i+3]=255
    }
    ctx.putImageData(pixels,0,0)
  })
  field.colorSpace=T.NoColorSpace
  field.wrapS=field.wrapT=T.RepeatWrapping
  const mat=new T.MeshBasicMaterial({map:field,transparent:true,depthWrite:false,side:T.DoubleSide})
  mat.forceSinglePass=true
  mat.name='Birch flame'
  mat.onBeforeCompile=program=>{
    program.uniforms.clockFire=time
    program.fragmentShader='uniform float clockFire;\n'+program.fragmentShader.replace('#include <map_fragment>',`
      vec2 q=vec2(fract(vMapUv.x),vMapUv.y);
      float lane=floor(vMapUv.x);
      float t=clockFire+lane*1.703;
      vec2 flow=vec2(q.x*.077,q.y*.03-t*.022);
      float a=texture2D(map,flow).r;
      float b=texture2D(map,flow*2.1+vec2(a*.009,-t*.004)).r;
      float c=texture2D(map,flow*5.2+vec2(b*.009,t*.01)).r;
      float sw=(a-.5)*.17+(b-.5)*.09;
      float u=q.x+q.y*sw;
      float skirt=1.-smoothstep(.26,.54,abs(u-.5));
      float tongue=.34+.14*sin(u*36.+sin(t*4.))+.14*sin(u*69.+a*5.-t*2.);
      float f=skirt*(tongue+a*.46)-q.y+.32*(b-.5)+.16*(c-.5);
      float heat=smoothstep(.03,.53,f);
      vec3 low=vec3(1.,.054,.004);
      vec3 high=mix(vec3(1.4,.32,.011),vec3(1.8,1.22,.38),heat*heat);
      diffuseColor.rgb=mix(low,high,smoothstep(-.03,.16,f));
      diffuseColor.a=smoothstep(-.04,.125,f)*(1.-smoothstep(.91,1.,q.y))*
        smoothstep(0.,.06,q.x)*(1.-smoothstep(.94,1.,q.x))*smoothstep(0.,.09,q.y)*.87;
    `)
  }
  return mat
}

function coalBed(a,p,rng){
  const {piece,oval,beam,rod}=a
  const log=new T.CylinderGeometry(.87,1,1,14,4)
  const pos=log.attributes.position
  for(let i=0;i<pos.count;i++){
    const r=.97+.075*Math.cos(pos.getX(i)*11+pos.getY(i)*8+pos.getZ(i)*7)
    pos.setXYZ(i,pos.getX(i)*r,pos.getY(i),pos.getZ(i)*r)
  }
  log.computeVertexNormals()
  for(let i=0;i<64;i++){
    const heat=rng()
    oval(p,heat>.5?'bulb':'stone',heat>.87?0xff9a28:heat>.5?0xbe310a:0x1c1716,
      rng()*91-45,10+rng()*3,23+rng()*33,2+rng()*4,1+rng()*1.5,2.3)
  }
  for(const [y,z,angle,size] of [[16,27,.02,7],[23,38,-.21,6],[16,48,.09,6],[26,51,.15,5]]){
    piece(p,log,'bark',0x33231e,1,y,z,size,82,size,.06,angle,Math.PI/2+angle)
    for(let i=0;i<13;i++){
      const x=rng()*70-35,dy=rng()*.95
      const h=y+x*angle+size*dy
      const d=z-x*angle+size*Math.sqrt(1-dy*dy)
      rod(p,'bulb',rng()<.5?0xb7370a:0xed630f,[x,h,d],[x+2+rng()*4,h+.3,d-.2],.35+rng()*.62)
    }
  }
  for(const s of [-1,1]){
    const x=s*45
    beam(p,'iron',0x2d2724,x,12,54,6,8,22)
    rod(p,'iron',0x35312f,[x,8,61],[x,44,61],3.8)
    oval(p,'brass',0xaa713b,x,46,61,3,3,3)
    for(const y of [15,24,39])oval(p,'iron',0x554638,x,y,61,3.5,1.5,3.5)
  }
  for(const y of [15,24])beam(p,'iron',0x332b26,0,y,61,92,2.3,3)
  for(let x=-39;x<=39;x+=6.5)rod(p,'iron',0x302823,[x,13,61],[x,27,61],1.42)
}

// A split-log rack rests on the wall beside the jamb, below the window.
function firewood(a,p){
  const {beam,piece,surfaces}=a,rng=noise(980)
  const rings=paint(256,(ctx,n)=>{
    ctx.fillStyle='#eac28c';ctx.fillRect(0,0,n,n)
    ctx.translate(135,116)
    for(let r=5;r<180;r+=3+rng()*7){
      ctx.beginPath()
      for(let j=0;j<=64;j++){
        const t=j*Math.PI/32,w=r+2*Math.sin(4*t+r*.06)+rng()*1.7
        ctx.lineTo(w*Math.sin(t),w*Math.cos(t))
      }
      ctx.lineWidth=.7+rng()*2;ctx.strokeStyle='#8752329a';ctx.stroke()
    }
    for(let j=0;j<5;j++){
      ctx.rotate(1+rng())
      ctx.beginPath();ctx.moveTo(18+rng()*76,0);ctx.lineTo(120,-5);ctx.lineTo(119,3)
      ctx.fillStyle='#442a19';ctx.fill()
    }
  })
  surfaces.logEnds=new T.MeshStandardMaterial({map:rings,roughness:.95})
  const bark=new T.CylinderGeometry(5.6,5.8,32,13)
  const cut=new T.CircleGeometry(4.85,13)
  for(const s of [-1,1]){
    beam(p,'iron',0x46342c,-127,2,25+s*10,39,4,2)
    beam(p,'iron',0x493934,-127+s*18,24,32,2,46,2)
  }
  for(let row=0;row<5;row++){
    const n=row%2||row===4?2:3
    for(let i=0;i<n;i++){
      const x=-127+11.35*(i-(n-1)/2),y=9.8+row*9.9,z=38+rng()*7,roll=rng()*6
      piece(p,bark,'bark',0x805637,x,y,z-16,1,1,1,Math.PI/2,0,roll)
      piece(p,cut,'logEnds',row%2?0xd9ab80:0xe1c599,x,y,z+.02,1,1,1,0,0,roll)
    }
  }
}

export function hearthFire(a,p){
  const rng=noise(7331),time={value:0}
  firewood(a,p)
  coalBed(a,p,rng)
  a.surfaces.birchFlame=combustion(time)
  // Separate meshes keep the rear and front flames in their own depth order.
  for(let k=0;k<3;k++){
    const g=new T.PlaneGeometry(1,1,24,8),{position:pos,uv:st}=g.attributes
    for(let i=0;i<pos.count;i++){
      const u=st.getX(i),h=st.getY(i)
      pos.setXYZ(i,(u-.5)*(1-.22*h),h,Math.sin(u*15+h*4+k)*.24)
      st.setX(i,k+u*.9999)
    }
    a.piece(p,g,'birchFlame',0xffffff,0,12,24+k*13,100,79-k*19,14)
  }
  const sparks=[]
  for(let i=0;i<2;i++){
    const cloud=new T.Group()
    p.add(cloud)
    for(let j=0;j<9;j++)a.oval(cloud,'bulb',j%2?0xff8e25:0xffcf76,rng()*80-40,24+rng()*43,31+rng()*12,.37,.8,.35)
    sparks.push(cloud)
  }
  return t=>{
    time.value=t
    sparks.forEach((o,k)=>{
      const v=(t*(k?.78:.97)+k*.47)%1
      o.position.set(Math.sin(t*3+k)*3,18*v,0)
      o.scale.setScalar(Math.sin(Math.PI*v)*.55+.43)
    })
  }
}
