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

function coalBed(a,p,rng,embers){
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
    oval(heat>.5?embers:p,heat>.5?'bulb':'stone',heat>.87?0xff9a28:heat>.5?0xbe310a:0x1c1716,
      rng()*91-45,10+rng()*3,23+rng()*33,2+rng()*4,1+rng()*1.5,2.3)
  }
  for(const [y,z,angle,size] of [[16,27,.02,7],[23,38,-.21,6],[16,48,.09,6],[26,51,.15,5]]){
    piece(p,log,'bark',0x33231e,1,y,z,size,82,size,.06,angle,Math.PI/2+angle)
    for(let i=0;i<13;i++){
      const x=rng()*70-35,dy=rng()*.95
      const h=y+x*angle+size*dy
      const d=z-x*angle+size*Math.sqrt(1-dy*dy)
      rod(embers,'bulb',rng()<.5?0xb7370a:0xed630f,[x,h,d],[x+2+rng()*4,h+.3,d-.2],.35+rng()*.62)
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
  const rings=paint(768,(ctx,n)=>{
    const dim=n/3
    for(let i=0;i<9;i++){
      ctx.save()
      ctx.translate((i%3)*dim,Math.floor(i/3)*dim)
      ctx.beginPath()
      ctx.rect(0,0,dim,dim)
      ctx.clip()
      ctx.fillStyle=['#dcb583','#d5ab77','#e8c79c'][i%3]
      ctx.fillRect(0,0,dim,dim)
      ctx.translate(76+rng()*104,75+rng()*107)
      const phase=6.28*rng(),squash=.68+.45*rng()
      for(let r=3;r<355;r+=2+rng()*4.4){
        ctx.beginPath()
        for(let j=0;j<=100;j++){
          const t=j*Math.PI/50,w=r+1.72*Math.sin(4*t+r*.041+phase)+rng()*1.28
          ctx.lineTo(w*Math.sin(t),w*Math.cos(t)*squash)
        }
        ctx.lineWidth=.7+rng()*1.65;ctx.strokeStyle='#6e3d195a';ctx.stroke()
      }
      const cracks=1+Math.floor(rng()*3)
      for(let j=0;j<cracks;j++){
        ctx.rotate(1.5+1.77*rng())
        ctx.beginPath()
        const from=6+rng()*72
        ctx.moveTo(from,0)
        for(let d=from;d<160;d+=11)ctx.lineTo(d,rng()*4-2)
        ctx.lineWidth=.85+rng()*1.9;ctx.strokeStyle='#502911b8';ctx.stroke()
      }
      ctx.restore()
    }
    const grain=ctx.getImageData(0,0,n,n)
    for(let k=0;k<grain.data.length;k+=4){
      const speckle=(rng()+rng()-1)*28
      for(let j=0;j<3;j++)grain.data[k+j]+=speckle
    }
    ctx.putImageData(grain,0,0)
  })
  surfaces.logEnds=new T.MeshStandardMaterial({map:rings,bumpMap:rings,bumpScale:.23,
    roughness:.95,vertexColors:true})
  surfaces.splitBark=surfaces.bark.clone()
  surfaces.splitBark.vertexColors=true
  const center=-127
  a.shade(p,center,25,65,61,.43)
  for(const side of [-1,1]){
    const x=center+side*18
    beam(p,'iron',0x493934,x,25,27,1.8,42,2)
    for(const dz of [-11,11]){
      beam(p,'iron',0x443632,x,2.4,25+dz,2.8,4.8,3.4)
      beam(p,'iron',0x534036,x,22,25+dz,1.91,38,1.9)
    }
    for(const y of [4.7,40.8])beam(p,'iron',0x473631,x,y,25,2.35,2.18,26)
    a.oval(p,'brass',0x9d693f,x,46,27,1.96,2.07,1.96)
    beam(p,'iron',0x523f32,center,4.37,25+side*11,39,2.88,3.5)
  }
  // Adjacent wedges share a split line. Chamfer the corners, leave bark
  // on the outer edge and vary the pith and length with each billet.
  const sides=[],ends=[]
  function face(target,points,color){
    for(const [x,y,z,u,v] of points)target.push(x,y,z,u,v,color.r,color.g,color.b)
  }
  function split(left,right,y,h,row,index,count){
    const bevel=1.12+rng()*.74
    const fx=rng()-.5,fy=rng()-.5
    const z=40+6*rng(),w=right-left,lean=row%2?1.52:-1.89
    const l=index?lean:.18,r=index<count-1?lean:-.14,shift=(l+r)*.5
    const points=[[bevel,0],[w-bevel,0],[w-.21,bevel],[w+r-.31,h-bevel],
      [w+r-bevel,h],[l+bevel,h],[l+.13,h-bevel],[.23,bevel]]
    const side=new T.Color(0x986748).multiplyScalar(.8+rng()*.54)
    const cut=new T.Color(0xf0d0ad).multiplyScalar(.68+rng()*.44)
    const u=(row+index)%3+.5+fy*.18,v=(row+2*index)%3+.5+fx*.17
    const tip=points.map(([x,t])=>[x+left,t+y,z+fx*x*.47+fy*t*.51,
      (u+(x-w/2)*.047)/3,(v+(t-h/2)*.059)/3])
    const middle=[left+(w+shift)*.5,y+h*.5,z+(fx*(w+shift)*.47+fy*h*.51)*.5,
      (u+shift*.0235)/3,v/3]
    const grainU=rng()*.48
    for(let i=0;i<tip.length;i++){
      const j=(i+1)%tip.length
      face(ends,[middle,tip[i],tip[j]],cut)
      const [x1,y1,z1]=tip[i],[x2,y2,z2]=tip[j]
      const u=grainU+i*.064,v=.1
      const a=[x1,y1,z1,u,v],b=[x2,y2,z2,u+.064,v]
      const c=[x1,y1,9,u,v+.79],d=[x2,y2,9,u+.064,v+.79]
      face(sides,[a,c,b,b,c,d],i===4&&index%2?cut:side)
    }
  }
  let y=5.81
  for(const [row,widths] of [[10,13,10],[13,9,11],[8,12,13],[11,12,10],[12,9]].entries()){
    let x=center-(row===4?10.5:16.5)
    const height=8.1+rng()*1.84
    for(const [i,w] of widths.entries()){
      split(x+.1,x+w-.1,y,row===4?height*(.67+rng()*.57):height,row,i,widths.length)
      x+=w
    }
    y+=height
  }
  for(const [data,key] of [[ends,'logEnds'],[sides,'splitBark']]){
    const geometry=new T.BufferGeometry(),packed=new T.InterleavedBuffer(new Float32Array(data),8)
    for(const [attr,size,start] of [['position',3,0],['uv',2,3],['color',3,5]])
      geometry.setAttribute(attr,new T.InterleavedBufferAttribute(packed,size,start))
    geometry.computeVertexNormals()
    piece(p,geometry,key,0xffffff,0,0,0,1,1,1)
  }
}

export function hearthFire(a,p){
  const rng=noise(7331),time={value:0}
  firewood(a,p)
  const embers=new T.Group()
  embers.name='Hearth embers'
  p.add(embers)
  coalBed(a,p,rng,embers)
  a.surfaces.birchFlame=combustion(time)
  // Separate meshes keep the rear and front flames in their own depth order.
  for(let k=0;k<3;k++){
    const g=new T.PlaneGeometry(1,1,24,8),{position:pos,uv:st}=g.attributes
    for(let i=0;i<pos.count;i++){
      const u=st.getX(i),h=st.getY(i)
      pos.setXYZ(i,(u-.5)*(1-.22*h),h,Math.sin(u*15+h*4+k)*.24)
      st.setX(i,k+u*.9999)
    }
    a.piece(embers,g,'birchFlame',0xffffff,0,12,24+k*13,100,79-k*19,14)
  }
  const sparks=[]
  for(let i=0;i<2;i++){
    const cloud=new T.Group()
    embers.add(cloud)
    for(let j=0;j<9;j++)a.oval(cloud,'bulb',j%2?0xff8e25:0xffcf76,rng()*80-40,24+rng()*43,31+rng()*12,.37,.8,.35)
    sparks.push(cloud)
  }
  return (t,lit=true)=>{
    embers.visible=lit
    if(!lit)return
    time.value=t
    sparks.forEach((o,k)=>{
      const v=(t*(k?.78:.97)+k*.47)%1
      o.position.set(Math.sin(t*3+k)*3,18*v,0)
      o.scale.setScalar(Math.sin(Math.PI*v)*.55+.43)
    })
  }
}
