import * as T from '/three/three.module.js'
import {form,oval} from './sculpt.js'

// Keep the original hand and finger joints so motion and the existing
// anatomy effect stay in charge. The close-up meshes belong to this view.
function handSkin(id){
  const color={dad:0xc99071,gu:0x825748,mom:0xd59778}[id]
  const skin=new T.MeshStandardMaterial({color,roughness:id==='gu'?.53:.64})
  skin.onBeforeCompile=shader=>{
    shader.uniforms.weathering={value:id==='dad'?.88:id==='mom'?.46:.72}
    shader.vertexShader='varying vec3 handPos;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nhandPos=position;')
    shader.fragmentShader='varying vec3 handPos; uniform float weathering;\n'+shader.fragmentShader
      .replace('#include <color_fragment>',`
        #include <color_fragment>
        vec3 q=handPos;
        float t=-q.y+.39*sin(q.z*1.3)+.72*sin(q.x*.7);
        float crease=exp(-pow(abs(t-13.),2.)*.46)+exp(-pow(abs(t-26.),2.)*.21);
        float pore=fract(156.17*sin(dot(floor(q*4.),vec3(5.97,13.44,27.66))));
        float fold=sin(t*6.+.46*sin(t*11.))*.13+.15;
        float vein=pow(abs(sin(.3*q.z+.055*q.y+.28*sin(q.y*.32))),18.);
        diffuseColor.rgb*=mix(vec3(1.),vec3(.78,.93,.98),vein*.7*weathering);
        float basin=exp(-pow(abs(t-43.),2.)*.018);
        float tendons=pow(.5+.5*cos(.43*q.z+.24*sin(t*.14)),4.);
        diffuseColor.rgb*=1.-weathering*(.29*pore+crease*fold+.28*basin*tendons);
        diffuseColor.rgb*=.69+.31*smoothstep(-9.,19.,t);
        diffuseColor.rgb*=mix(vec3(1.),vec3(.94,.75,.69),smoothstep(26.,43.,t));
      `)
  }
  return skin
}

export function detailHand({sign:s,hand,fingers},id){
  const skin=handSkin(id)
  const nail=new T.MeshStandardMaterial({color:id==='gu'?0xb58371:0xd9a18b,roughness:.37})
  const thumb=hand.children.find(c=>c.isGroup&&!fingers.includes(c))
  for(const o of [...hand.children])if(o.isMesh)hand.remove(o)
  const palm=form(hand,skin,[[-55,6,23],[-52,10,27],[-45,13,29],[-38,14,29],
    [-29,14,28],[-19,15,25],[-12,16,22],[-7,16,21],[-4,17,21],
    [1,16,20],[7,17,21],[17,18,22],[27,19,23],[34,19,23]],.019,48)
  const p=palm.geometry.attributes.position
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
    const tendon=Math.pow(.5+.5*Math.cos(.43*z+.24*Math.sin(y*.14)-Math.PI),4)
    const knuckle=Math.exp(-(((y+42)/8)**2))
    if(s*x>0)p.setX(i,x+s*tendon*(1+1.3*knuckle)*T.MathUtils.smoothstep(Math.abs(x),2,11))
  }
  palm.geometry.computeVertexNormals()
  for(const [i,finger] of fingers.entries()){
    finger.clear()
    const length=[49,54,51,41,37][i],w=[6.7,6.95,6.65,5.8,5.55][i]
    const row=(t,r,dx)=>[-length*t,r*w,r*w*.94,0,-s*dx]
    form(finger,skin,[row(1,.26,13),row(.975,.62,12.2),row(.93,.86,11.2),row(.85,.98,9),
      row(.74,.9,6.8),row(.7,.96,6.1),row(.64,.92,5),row(.56,.97,3.8),row(.5,1.08,3.1),
      row(.44,1.05,2.2),row(.33,.99,1.1),row(.22,1.03,.52),row(.08,1.09,0),
      row(.01,1.25,0),row(-.22,1.38,0)],.014,20)
    oval(finger,nail,-s*(9.1-w*.91),-length*.84,0,.94,length*.112,w*.62).rotation.z=-s*.45
  }
  if(thumb){
    thumb.clear()
    thumb.position.set(-s*6,-16,17)
    thumb.rotation.set(-.54,-s*.35,-s*.31)
    form(thumb,skin,[[-48,2],[-47,5],[-44,7.3],[-38,8.3],[-33,8.15],[-29,8.6],
      [-26,9],[-23,9.1],[-17,10],[-9,12],[0,13],[8,7]],.012,22)
    oval(thumb,nail,0,-39,7.4,5.3,6.7,1.15)
  }
}
