import * as T from '/three/three.module.js'
import {joint,mesh,topology,seam,form} from './sculpt.js'
import {packHandle} from './pack-handle.js'

// Seam centre on the front panel of gu-turn, in the 627-unit tailoring
// atlas. The olive shoulder belt is woven into this panel's texture.
export function satchelBelt(uv){
  if(!uv)return false
  const row=627*(1-uv.y)
  if(row<123||row>239)return false
  const centre=row<164?123+(164-row)*.65:123-(row-164)*.80
  return Math.abs(uv.x*627-centre)<8
}

// Match the leather flap and stamped disc to the back of the olive outfit.
export function satchel(pack,map){
  pack.clear()
  pack.position.set(-74,9,-107)
  pack.rotation.set(-.025,-2.87,.13)
  packHandle(pack,false)
  const hide=new T.MeshStandardMaterial({map,roughness:.83,side:T.DoubleSide})
  const pouch=form(pack,hide,[[-78,44,9],[-74,58,22],[-64,65,27],[-42,68,32],
    [-17,66,30],[9,68,35],[36,65,34],[53,62,26],[60,55,17],[62,46,12]],.042,56)
  const p=pouch.geometry.attributes.position,uv=[]
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i)
    uv.push((798-x*.66)/912,1-(397-y*.65)/912)
  }
  pouch.geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  const trim=new T.MeshStandardMaterial({color:0x332018,roughness:.71})
  seam(pack,trim,1.45,[[-63,8,12],[-38,.5,28],[-9,-3,34],[22,-2,33],[48,2,24],[63,9,12]])
}

// Curved, edge-stitched webbing. The centreline runs from the bottom
// attachment around the shoulder and back to the top of the pack.
function strap(pack,s,webbing,brass){
  const path=new T.CatmullRomCurve3([
    [105,54,-146],[137,134,-52],[140,166,16],[127,214,63],[108,273,83],
    [99,318,76],[101,346,46],[102,355,8],[102,351,-31],[96,337,-76],[89,282,-122]
  ].map(([x,y,z])=>new T.Vector3(s*x,y,z)))
  const pos=[],idx=[],uv=[],axis=new T.Vector3(1,0,0)
  const ticks=116
  for(let j=0;j<=ticks;j++){
    const t=j/ticks,c=path.getPointAt(t),tangent=path.getTangentAt(t)
    const out=axis.clone().cross(tangent).normalize().applyAxisAngle(tangent,s*.55*Math.sin(Math.PI*t))
    const across=tangent.clone().cross(out)
    const width=10+6*Math.sin(t*Math.PI)
    for(let k=0;k<16;k++){
      const theta=k*Math.PI/8
      const x=Math.sin(theta),z=Math.cos(theta)
      const v=c.clone().addScaledVector(across,width*Math.sign(x)*Math.abs(x)**.54)
        .addScaledVector(out,5*Math.sign(z)*Math.abs(z)**.61)
      pos.push(...v.toArray())
      uv.push(x,t*path.getLength())
      const i=j*16+k,l=j*16+(k+1)%16
      if(j)idx.push(i-16,l-16,i,l-16,l,i)
    }
  }
  const geo=topology(pos,idx)
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  mesh(pack,geo,webbing).userData.part='strap'
  const frame=joint(pack,s*108,273,87)
  frame.userData.part='strap'
  frame.rotation.set(.12,s*.53,s*.22)
  const corners=[[-17,-12],[17,-12],[20,-10],[20,10],[17,12],[-17,12],[-20,10],[-20,-10],[-17,-12]]
  seam(frame,brass,2,corners.map(([x,y])=>[x,y,2]))
  seam(frame,brass,2.5,[[-19,0,2],[0,0,4],[19,0,2]])
}

export function fieldPack(pack){
  for(const obj of [...pack.children])if(obj.isMesh)pack.remove(obj)
  const webbing=new T.MeshStandardMaterial({color:0x352923,roughness:.74,side:T.DoubleSide})
  webbing.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec2 web;\n'+shader.vertexShader.replace('#include <uv_vertex>','#include <uv_vertex>\n web=uv;')
    shader.fragmentShader='varying vec2 web;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      float wear=abs(web.x);
      float stitch=(1.-smoothstep(.026,.069,abs(wear-.77)))*smoothstep(-.9,-.03,cos(web.y*1.95));
      diffuseColor.rgb*=.92+.21*cos(web.y*4.)+.17*cos(web.x*73.)+.6*smoothstep(.84,1.,wear);
      diffuseColor.rgb+=vec3(.14,.089,.05)*stitch;
    `)
  }
  const brass=new T.MeshStandardMaterial({color:0xb49a68,roughness:.44,metalness:.58})
  for(const s of [-1,1])strap(pack,s,webbing,brass)
  const roll=pack.children[0].children.find(c=>c.isGroup&&c.rotation.z===Math.PI/2)
  if(!roll)return
  for(const piece of [...roll.children])if(piece.isGroup)roll.remove(piece)
  const cloth=new T.MeshStandardMaterial({color:0x443b2b,roughness:.94,side:T.DoubleSide})
  // Weave in bedroll space so the fibres and border travel with the bag.
  // Fade subpixel yarn at a distance to avoid shimmer while it swings.
  cloth.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec3 rollPoint;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n rollPoint=position;')
    shader.fragmentShader='varying vec3 rollPoint;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      float across=rollPoint.y+.28*sin(rollPoint.x*.27);
      float around=atan(rollPoint.x,rollPoint.z)*51.;
      vec2 thread=vec2(across,around);
      float detail=1.-smoothstep(.6,2.1,length(fwidth(thread)));
      float nap=fract(sin(dot(floor(thread*1.9),vec2(47.1,53.73)))*13829.);
      float rib=.5+.5*cos(around*2.7+sin(across*2.1));
      float slub=.07*sin(around*.58)+.05*sin(across*1.2+around*.32);
      float stripe=abs(abs(across)-60.);
      float hem=1.-smoothstep(2.1,3.,stripe);
      hem+=.65*(1.-smoothstep(.5,1.6,abs(stripe-6.)));
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.22,.136,.064),hem*.72);
      diffuseColor.rgb*=1.+slub+detail*(.52*(nap-.5)+.4*(rib-.5));
    `)
  }
  const wool=roll.children[0]
  wool.material=cloth
  const p=wool.geometry.attributes.position
  for(let i=0;i<p.count;i++){
    const a=Math.atan2(p.getZ(i),p.getX(i)),v=1+.022*Math.sin(13*a+.02*p.getY(i))
    p.setX(i,p.getX(i)*v);p.setZ(i,p.getZ(i)*v)
  }
  wool.geometry.computeVertexNormals()
  for(const s of [-1,1]){
    const edge=joint(roll,0,146*s,0)
    const path=Array.from({length:108},(_,j)=>{
      const a=j*.25,r=3+j*.36+1.4*Math.sin(3*a)+.7*Math.sin(5*a)
      return [Math.sin(a)*r,s*(.8*Math.sin(a*4)+.6),Math.cos(a)*r*.94]
    })
    seam(edge,cloth,3.2,path)
  }
}
