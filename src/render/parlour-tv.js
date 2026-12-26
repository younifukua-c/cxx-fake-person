import * as T from '/three/three.module.js'
import {ground} from './estate-craft.js'
import {television} from '../core/estate-layout.js'
import {finishedWood} from './interior-wood.js'

// Curved CRT glass reflects a small section of a divided window. Sample the
// reflected view direction on the dome so the highlight rolls off at the rim.
function pictureTube(){
  const glass=new T.MeshStandardMaterial({color:0x203334,roughness:.22,metalness:.13})
  glass.name='Curved smoked glass'
  glass.onBeforeCompile=s=>{
    s.fragmentShader=s.fragmentShader.replace('#include <opaque_fragment>',`
      vec3 ray=reflect(vec3(0.,0.,-1.),normal);
      vec2 glassUV=mat2(.98,-.19,.19,.98)*(ray.xy-vec2(.14,-.81));
      vec2 q=(glassUV-vec2(.24,.14))*vec2(3.5,5.6);
      vec2 pane=smoothstep(vec2(.01),vec2(.21),abs(fract(q*vec2(1.5,1.))-.5));
      float window=(1.-smoothstep(.65,1.05,max(abs(q.x),abs(q.y))))*(.16+.84*pane.x*pane.y);
      outgoingLight+=vec3(.041,.069,.096)*window+vec3(.031,.044,.059)*smoothstep(-.17,.35,glassUV.y);
      vec2 fire=glassUV-vec2(-.47,-.07);
      outgoingLight+=vec3(.24,.079,.022)*exp(-42.*dot(fire,fire));
      #include <opaque_fragment>
    `)
  }
  return glass
}

function controls(a,tv,h){
  const {beam,rod,piece,oval}=a
  const ring=new T.TorusGeometry(6.82,.54,7,32)
  const knob=new T.CylinderGeometry(4.5,5.2,3,24)
  beam(tv,'brass',0xa78456,32,h,20.7,18,54,3.2)
  beam(tv,'matte',0x241b18,32,h,22.4,17,53,.7)
  for(const y of [h+17,h+.5]){
    piece(tv,ring,'brass',0xbe975b,32,y,23,1,1,1)
    piece(tv,knob,'brass',0xae8554,32,y,24.6,1,1,1,Math.PI/2)
    piece(tv,knob,'iron',0x3c3430,32,y,25.45,.83,.88,.83,Math.PI/2)
    for(let i=-5;i<=5;i++){
      const q=i*.5
      beam(tv,'brass',0xedd6a2,32+5.89*Math.sin(q),y+5.89*Math.cos(q),23.35,.48,i%2?.75:1.24,.6,0,0,-q)
    }
    beam(tv,'brass',0xefd096,32,y,27.2,1.53,7.9,1.1,0,0,y>h+1?.56:-.36)
    oval(tv,'brass',0xe5bc75,32,y,27.85,.79,.79,.35)
  }
  for(let i=0;i<9;i++)rod(tv,'brass',0xb08b56,[25,h-10.2-1.6*i,23],[39,h-10.2-1.6*i,23],.66)
}

export function parlourTV(a){
  const {scene,beam,rod,piece,shade,surfaces}=a
  const tv=ground(scene,...television.base),h=television.height
  tv.name='ParlourTV'
  tv.rotation.y=television.yaw
  shade(tv,-6,1,142,83)
  const oak=0xa56a3c,walnut=0x63321d,iron=0x2a211e
  const shelf=h-34
  const box=(x,y,z,w,height,d,c)=>beam(tv,'tvVeneer',c,x,y,z,w,height,d)
  surfaces.tvVeneer=finishedWood(0xffffff,1.06)
  for(const s of [-1,1]){
    for(const z of [-13,13]){
      rod(tv,'wood',walnut,[-6+s*29,0,z],[-6+s*26,22,z],7)
      rod(tv,'brass',0xb58048,[-6+s*29,0,z],[-6+s*28.7,3,z],7.4)
    }
    box(-6+s*32,(shelf+16)/2,0,5,shelf-16,34,walnut)
    const x=-6+s*15
    box(x,53,16,29,61,4,walnut)
    box(x,53,18,24,55,3,oak)
    box(x,53,19.6,21,51,2,walnut)
    rod(tv,'brass',0xb0854b,[-6+s*6,67,19],[-6+s*6,67,24],3.8)
  }
  box(-6,shelf/2+6,-16,63,shelf-17,4,walnut)
  for(const y of [18,86,shelf])box(-6,y,0,72,6,37,oak)
  beam(tv,'matte',iron,-6,(shelf+86)/2,14,59,shelf-90,3)
  for(let k=-8;k<=8;k++)box(-6+k*3.3,(shelf+86)/2,17,1.9,shelf-90,3,walnut)
  box(0,h,-1,88,63,39,walnut)
  for(const s of [-1,1]){
    box(0,h+s*31,0,92,4,43,oak)
    box(s*43,h,0,4,60,42,oak)
    for(const z of [21.6,22.6])beam(tv,'brass',0xd5a267,0,h+s*28,z,84,.9,.7)
  }
  beam(tv,'matte',iron,-9,h,20,64,55,4)
  surfaces.crt=pictureTube()
  const glass=new T.PlaneGeometry(1,1,44,32)
  const pos=glass.attributes.position
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i)*2,y=pos.getY(i)*2
    pos.setXYZ(i,x*29*(1-.127*y**6),y*23*(1-.167*x**6),5*(1-x*x)*(1-y*y))
  }
  glass.computeVertexNormals()
  for(const [z,scale,k,c] of [[22.4,1.078,'brass',0x937349],[23,1.045,'iron',0x0e0e0e],[23.5,1,'crt',0xffffff]])
    piece(tv,glass,k,c,-9,h,z,scale,scale,1)
  controls(a,tv,h)
  for(let i=-6;i<=6;i++)beam(tv,'matte',iron,i*3.3,h+33.1,-6,1.34,.5,13)
}
