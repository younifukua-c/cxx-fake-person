import * as T from '/three/three.module.js'
import {mesh,topology,seam,batchParts,joint} from './sculpt.js'

const {sin,cos,PI,abs}=Math
const {smoothstep:step,lerp}=T.MathUtils
const bell=x=>Math.exp(-x*x)
const power=(v,p)=>Math.sign(v)*abs(v)**p

// 靴楦截面由下往上。单位与脚踝骨骼一致，+Z 朝脚尖。
// 高度、鞋头、后跟、前掌半宽、跟杯半宽。脚趾上方留平缓的容积，再往上收向足背。
const vamp=[
  [-85,136,-52,37,32],[-78,137,-53,38,33],[-69,135,-52,38,33],
  [-63,131,-51,37,33],[-59,124,-50,36,33],[-56,114,-49,35,32],
  [-53,101,-48,34,32],[-49,87,-47,33,32],[-43,76,-46,33,32],
  [-35,66,-45,32,32],[-24,55,-44,32,32],[-12,46,-43,32,32],
  [0,40,-41,32,32],[13,37,-39,32,32],[26,37,-39,33,33],
  [40,38,-40,34,34],[61,40,-42,35,35],[77,41,-43,36,36],[92,38,-39,33,33]
]
const soleRows=[
  [-108,136,-52,38,32],[-106,139,-55,41,35],[-101,140,-56,42,36],
  [-99,140,-56,42,36],[-98,139,-55,41,35],[-97,140,-56,42,36],
  [-92,141,-57,43,37],[-90,140,-56,42,36],[-89,139,-55,41,35]
]
const rimRows=[
  [-91,139,-55,41,35],[-90,141,-57,43,37],[-87,141,-57,43,37],
  [-86,140,-56,42,36],[-84,140,-56,42,36],[-82,139,-55,41,35],[-82,135,-51,37,31]
]

function interpolate(rows,t){
  const i=Math.floor(t),u=t-i
  if(!u)return rows[i]
  const a=rows[Math.max(0,i-1)],b=rows[i],c=rows[i+1],d=rows[Math.min(rows.length-1,i+2)]
  return b.map((v,k)=>lerp(v,c[k],u*u*(3-2*u))+
    .5*u*(1-u)*((1-u)*(c[k]-a[k])-u*(d[k]-v)))
}

function last(sign,tucked){
  return (rows,t,a)=>{
    const upper=rows===vamp
    const [h,front,back,fore,heel]=interpolate(rows,t)
    const s=sin(a),c=cos(a),inner=-sign*s
    const foot=1-step(h,-50,-3)
    const z=lerp(back,front,.5+.5*power(c,1-.14*foot))
    const waist=bell((z-25)/32)
    const radius=lerp(heel,fore,step(z,23,83))
    const width=radius*(1+foot*(.16*bell((z+23)/28)+.125*bell((z-106)/36)
      -(.105+.105*inner)*waist))
    // 大趾在内侧，外侧小趾较短。左右脚在相同局部轴上镜像。
    const x=width*power(s,1-.29*foot)-sign*foot*(8*step(z,89,141)-2*waist)
    const arch=(8+3*inner)*bell((z-27)/23)
    const rocker=10*step(z,94,145)+2*step(-z,43,57)
    const rise=(arch+rocker)*(1-step(h,-85,-55))
    if(!upper)return new T.Vector3(x,h+rise,z)
    const cuff=tucked?1-.28*step(h,-4,22):1-.15*step(h,39,72)
    const fold=(sin(.61*z+.073*x)+.41*sin(1.33*z-.13*x))*bell((z-82)/13)*step(h,-70,-49)
    const ankle=sin(h*.34+3*c+.04*x)*bell((h+4)/21)*(.8-.38*c)
    const flex=h+.23*z+.055*sign*x
    const wrinkle=(bell((flex+35)/4)-.72*bell((flex+29)/3))*step(z,0,34)*(1-step(z,58,90))
    const roll=1+ankle*.032+wrinkle*.027
    return new T.Vector3(x*cuff*roll,h+rise+fold*.87,z*cuff*roll)
  }
}

// 胶底防滑齿。根部埋入中底，内外两排沿真实鞋底边缘裁切，齿面随足弓和翘头起伏。
function tread(point,xyz,indices){
  const [,tip,heel]=soleRows[0]
  const across=(z,f)=>{
    const a=Math.acos(power(2*(z-heel)/(tip-heel)-1,1/.86))
    return point(soleRows,0,-a).lerp(point(soleRows,0,a),f)
  }
  for(const [z0,z1] of [[-51,-40],[-38,-26],[-24,-12],[-10,3],[5,16],[19,31],
    [34,46],[48,61],[63,75],[77,89],[91,103],[105,117],[119,128],[130,135]]){
    for(const side of [-1,1]){
      const start=xyz.length/3
      const steps=5
      for(const [inset,lift] of [[.04,0],[0,1],[0,5.6]]){
        for(let k=0;k<2;k++)for(let i=0;i<=steps;i++){
          const f=lerp(.025+inset,.5-inset,i/steps)
          const z=lerp(z0,z1,k===0?inset:1-inset)+Math.min(2,z1-z0-4)*(.5-f)*1.55
          const p=across(z,.5+side*f)
          xyz.push(p.x,p.y+lift,p.z)
        }
      }
      const w=steps+1
      const quad=(a,b,c,d)=>{
        if(side<0)indices.push(a,c,b,a,d,c)
        else indices.push(a,b,c,a,c,d)
      }
      for(let i=start;i<start+steps;i++)quad(i,i+1,i+w+1,i+w)
      for(let k=0;k<2;k++){
        const b=start+2*w*k
        for(let i=b;i<b+steps;i++){
          quad(i,i+2*w,i+2*w+1,i+1)
          quad(i+w,i+w+1,i+3*w+1,i+3*w)
        }
        quad(b,b+w,b+3*w,b+2*w)
        quad(b+steps,b+steps+2*w,b+steps+3*w,b+steps+w)
      }
    }
  }
}

// 逐圈量取皮面弧长。接缝收在后跟，合并两侧法线，保留独立 UV。
function shell(root,point,rows,material,n,sub){
  const xyz=[],indices=[],uv=[],colors=[]
  const count=(rows.length-1)*sub,stride=n+1
  const upper=rows===vamp,above=[],distance=new Float32Array(stride)
  const lugs=rows===soleRows&&sub>1
  for(let j=0;j<=count;j++){
    const row=j/sub
    for(let i=0;i<=n;i++){
      const a=(2*i/n-1)*PI,k=j*stride+i
      const p=point(rows,row,a)
      if(lugs&&row<2)p.y+=4.4*(1-row/2)
      xyz.push(p.x,p.y,p.z)
      if(upper){
        if(j)distance[i]+=p.distanceTo(above[i])
        above[i]=p
        uv.push(3*i/n,distance[i]/124)
        const tongue=step(row,7.6,8.3)*(1-step(abs(a),.45,.56))
        const hemShade=step(row,12,14)
        const shade=(.36+.64*step(row,0,2))*(1-.63*tongue)*(1-.35*hemShade)
        colors.push(shade,shade,shade)
      }
      if(i<n&&j)indices.push(k-stride,k-stride+1,k,k-stride+1,k+1,k)
    }
  }
  // 沿截面逐条封底，避免凹足弓被一大片三角扇填平。
  for(let i=0;i<n/2;i++){
    const k=count*stride
    indices.push(i,n-i,i+1,n-i,n-i-1,i+1,k+i,k+i+1,k+n-i,k+n-i,k+i+1,k+n-i-1)
  }
  if(lugs)tread(point,xyz,indices)
  const geo=topology(xyz,indices)
  const normals=geo.attributes.normal,v=new T.Vector3(),w=new T.Vector3()
  for(let k=0;k<=count*stride;k+=stride){
    v.fromBufferAttribute(normals,k).add(w.fromBufferAttribute(normals,k+n)).normalize()
    normals.setXYZ(k,v.x,v.y,v.z);normals.setXYZ(k+n,v.x,v.y,v.z)
  }
  if(upper){
    geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
    geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  }
  return mesh(root,geo,material)
}

let hide
function leatherMaps(){
  if(!hide){
    const loader=new T.TextureLoader()
    const grain=kind=>{
      const m=loader.load('/art/garden/brown_leather-'+kind+'.webp')
      m.wrapS=m.wrapT=T.RepeatWrapping
      m.anisotropy=4
      return m
    }
    hide={map:grain('base'),normalMap:grain('normal')}
    hide.map.colorSpace=T.SRGBColorSpace
  }
  return hide
}

function bootLeather(close){
  const leather=new T.MeshStandardMaterial({vertexColors:true,roughness:.58,
    ...(close?leatherMaps():{}),normalScale:new T.Vector2(.38,.38)})
  const cap={value:new T.Color()}
  leather.onBeforeCompile=shader=>{
    shader.uniforms.capTint=cap
    shader.vertexShader='varying vec3 bootPos;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nbootPos=position;')
    shader.fragmentShader='uniform vec3 capTint; varying vec3 bootPos;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
      float cap=bootPos.z + .006*bootPos.x*bootPos.x;
      diffuseColor.rgb=mix(diffuseColor.rgb,capTint,smoothstep(96.,97.,cap));
      diffuseColor.rgb*=1.-.41*(1.-smoothstep(.2,1.4,abs(cap-96.)));
      #ifdef USE_MAP
        vec3 grain=texture2D(map,vMapUv).rgb;
        float patina=texture2D(map,vMapUv*.23+.41).r;
        diffuseColor.rgb*=clamp(dot(grain,vec3(10.,12.,5.))-.47,.32,2.1);
        diffuseColor.rgb*=clamp(.17+7.5*patina,.54,1.42);
        float scuff=smoothstep(108.,135.,bootPos.z)+.38*smoothstep(35.,52.,-bootPos.z);
        diffuseColor.rgb+=vec3(.093,.055,.027)*scuff*smoothstep(.104,.16,grain.r);
        float crease=bootPos.z+.18*bootPos.x;
        float bent=sin(.63*crease+sin(.12*bootPos.x));
        diffuseColor.rgb*=1.-.32*smoothstep(.28,1.,bent)*(1.-smoothstep(2.,15.,abs(crease-82.)));
      #endif
    `)
  }
  leather.userData.cap=cap
  return leather
}

// 鞋眼和穿绳沿同一鞋面取点，鞋楦尺寸改变时不靠手调世界坐标。
function trim(parent,point,close,tucked,cord,thread){
  const root=joint(parent)
  const dark=new T.MeshStandardMaterial({color:0x201610,roughness:.88})
  const metal=new T.MeshStandardMaterial({color:0xb08454,metalness:.52,roughness:.42})
  const surface=(row,a,offset=0)=>{
    const p=point(vamp,row,a)
    const n=point(vamp,row,a+.005).sub(point(vamp,row,a-.005))
      .cross(point(vamp,row+.005,a).sub(point(vamp,row-.005,a))).normalize()
    return p.addScaledVector(n,offset)
  }
  const span=(n,at)=>Array.from({length:n+1},(_,i)=>at(i/n).toArray())
  const rings=[8.3,9.22,10.16,11.1,12.02]
  if(!tucked)rings.push(12.94,13.9,14.86,15.58)
  const angle=t=>.39+.1*step(t,8,13)
  const hook=(i,side,rise)=>surface(rings[i],side*angle(rings[i]),rise)
  const ring=new T.TorusGeometry(2.95,.69,6,14)
  const bore=new T.CircleGeometry(2.9,14)
  for(const side of [-1,1]){
    for(const [i,row] of rings.entries()){
      if(close){
        const center=hook(i,side,.66),facing=hook(i,side,2).sub(center).normalize()
        for(const [geometry,finish] of [[ring,metal],[bore,dark]]){
          const o=mesh(root,geometry,finish)
          o.position.copy(center)
          o.quaternion.setFromUnitVectors(new T.Vector3(0,0,1),facing)
        }
      }
      if(i===0&&side<0)continue
      const path=span(close?10:4,u=>{
        const t=lerp(rings[Math.max(0,i-1)],row,u)
        return surface(t,(2*u-1)*side*angle(t),1.05+sin(PI*u)*(side>0&&i?2.85:.1))
      })
      seam(root,cord,close?1.24:1.76,path)
    }
    if(!close)continue
    const edge=rings.at(-1)
    seam(root,dark,.86,span(22,t=>{
      const row=lerp(8,edge,t)
      return surface(row,side*(angle(row)-.135),.17)
    }))
    const quarter=t=>{
      const row=lerp(8,edge,t)
      return surface(row,side*(angle(row)+.18+.08*cos(t*PI)),.25)
    }
    seam(root,dark,.65,span(24,quarter))
    const wing=t=>surface(8-7.78*t,side*(.65+.95*t+.07*sin(t*PI)),.29)
    const heel=t=>surface(.2+9.7*sin(t*PI/2),side*lerp(1.95,PI,t),.28)
    seam(root,dark,.51,span(30,wing))
    seam(root,dark,.6,span(28,heel))
    for(let j=0;j<17;j++){
      seam(root,thread,.26,span(2,u=>quarter((j+u*.62)/17)))
    }
    for(const curve of [wing,heel]){
      for(let j=0;j<16;j++)seam(root,thread,.22,span(2,u=>curve((j+u*.56)/16)))
    }
  }
  if(close){
    // 沿鞋头包皮裁片交线缝合，曲面形状由楦决定。
    const cap=(t,offset=0)=>{
      const a=1.175*sin(PI*(t-.5))
      let lo=.08,hi=7
      for(let i=0;i<13;i++){
        const row=(lo+hi)/2,p=point(vamp,row,a)
        if(p.z+.006*p.x*p.x>96+offset)lo=row
        else hi=row
      }
      return surface(lo,a,.32)
    }
    seam(root,dark,.47,span(54,cap))
    for(let j=0;j<36;j++)seam(root,thread,.23,span(2,u=>cap((j+u*.6)/36,1.7)))
    const edge=span(96,t=>point(rimRows,4.5,t*PI*2))
    seam(root,dark,.46,edge)
    for(let j=0;j<110;j++){
      seam(root,thread,.35,span(2,u=>point(rimRows,5,(j+u*.62)*2*PI/110)))
    }
  }
  batchParts(root)
}

const up=new T.Vector3(0,1,0)
export function levelAnkle(thigh,shin,boot,yaw){
  boot.quaternion.copy(thigh.quaternion).multiply(shin.quaternion).invert()
  boot.rotateOnAxis(up,yaw)
}

export function soleHeight(sole,matrix){
  const m=matrix.elements
  let bottom=Infinity
  for(let i=0;i<sole.count;i++){
    bottom=Math.min(bottom,m[1]*sole.getX(i)+m[5]*sole.getY(i)+m[9]*sole.getZ(i)+m[13])
  }
  return bottom
}

// 观察时双脚踩在同一平面。换鞋码、腿长及站姿后从真实防滑齿重算落点。
export function fitBoot(thigh,shin,boot,ankle=1){
  const sole=boot.getObjectByName('outsole').geometry.attributes.position
  thigh.updateMatrix();shin.updateMatrix();boot.updateMatrix()
  const calf=thigh.matrix.clone().multiply(shin.matrix)
  const low=soleHeight(sole,calf.clone().multiply(boot.matrix))
  boot.position.y+=(standingFloor-standingHip-low)/calf.elements[5]
  boot.userData.fitShaft(boot,ankle/boot.scale.x,ankle/boot.scale.z)
}
export const standingFloor=-13,standingHip=648

// 足背随脚转动，靴筒逐渐跟随小腿。只更新脚踝上方的顶点，不碰落脚用的鞋底。
function bindShaft(boot,tucked){
  const end=tucked?20:54
  const bind=[]
  boot.traverse(o=>{
    if(!o.isMesh)return
    const {position,normal}=o.geometry.attributes,vertices=[]
    for(let i=0;i<position.count;i++){
      const y=position.getY(i)
      if(y<=-4)continue
      vertices.push({i,weight:step(y,-4,end),p:new T.Vector3().fromBufferAttribute(position,i),
        n:new T.Vector3().fromBufferAttribute(normal,i)})
    }
    if(vertices.length)bind.push({position,normal,vertices})
  })
  const turn=new T.Quaternion(),rest=new T.Quaternion(),p=new T.Vector3()
  const previous=new T.Quaternion()
  let prevX,prevZ
  return (ankle,sx=1,sz=1)=>{
    if(previous.equals(ankle.quaternion)&&prevX===sx&&prevZ===sz)return
    previous.copy(ankle.quaternion);prevX=sx;prevZ=sz
    turn.copy(ankle.quaternion).invert()
    for(const {vertices,position,normal} of bind){
      for(const v of vertices){
        rest.identity().slerp(turn,v.weight)
        p.copy(v.p).applyQuaternion(rest)
        position.setXYZ(v.i,p.x*lerp(1,sx,v.weight),p.y,p.z*lerp(1,sz,v.weight))
        p.copy(v.n).applyQuaternion(rest)
        normal.setXYZ(v.i,p.x,p.y,p.z)
      }
      position.needsUpdate=normal.needsUpdate=true
    }
  }
}

export function fieldBoot(boot,sign,close,tucked,color){
  const point=last(sign,tucked),n=close?80:28
  const leather=bootLeather(close)
  const rubber=new T.MeshStandardMaterial({roughness:.88})
  const rim=new T.MeshStandardMaterial({roughness:.68})
  const cord=new T.MeshStandardMaterial({roughness:.92})
  const thread=new T.MeshStandardMaterial({roughness:.83})
  const outsole=shell(boot,point,soleRows,rubber,n,close?2:1)
  outsole.name='outsole'
  shell(boot,point,rimRows,rim,n,1)
  shell(boot,point,vamp,leather,n,close?4:1)
  trim(boot,point,close,tucked,cord,thread)
  boot.userData.fitShaft=bindShaft(boot,tucked)
  const style=(id,dye)=>{
    const snow=id==='snow',wax=id==='black',sand=id==='suede',trail=id==='trail'
    leather.color.set(dye)
    leather.roughness=wax?.36:sand?.9:.58
    leather.normalScale.setScalar(sand?.58:wax?.23:.38)
    const cap=leather.userData.cap.value.copy(leather.color).multiplyScalar(id==='sienna'?.36:.84)
    if(snow)cap.set(0x302f30)
    rubber.color.set(id==='deck'?0x96643c:0x241f1c)
    rim.color.set(trail?0xc85f2a:sand?0x996944:snow||wax?0x333234:0x553421)
    cord.color.set(snow?0xa59174:sand?0x70503a:trail?0xad6333:wax?0x343336:0x452919)
    thread.color.set(wax?0x766959:0xb39062)
  }
  style('trek',color)
  if(close)boot.userData.styleBoot=style
  return outsole
}
