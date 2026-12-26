import * as T from '/three/three.module.js'
import {joint,mesh} from './sculpt.js'
import {block,finish,contact} from './interior-craft.js'
import {oak,dark,bulb,halo,writingDesk,luggageSet} from './cabin-props.js'

const texel=4900/1983
const wallX=u=>(u-991.5)*texel
const wallY=v=>(793-v)*2.27
function crop(atlas,x,y,w,h){
  const t=atlas.clone()
  t.repeat.set(w/atlas.image.width,h/atlas.image.height)
  t.offset.set(x/atlas.image.width,1-(y+h)/atlas.image.height)
  t.needsUpdate=true
  return t
}
// Profiled panels: UVs stay in the joinery atlas while the mullions, sill,
// mantel, chimney and shelves each occupy their own depth in the room.
function architecture(group,atlas){
  const mat=new T.MeshLambertMaterial({map:atlas,emissiveMap:atlas,emissive:0xa19890})
  const glass=new T.MeshBasicMaterial({map:atlas,color:new T.Color(1.25,1.4,1.61)})
  const stone=finish('linen',0x685044)
  function panel(a,b,c,d,z,material=mat){
    const plane=new T.PlaneGeometry((c-a)*texel,(d-b)*2.27)
    const uv=plane.attributes.uv
    for(let i=0;i<4;i++)uv.setXY(i,(a+uv.getX(i)*(c-a))/1983,1-(d+uv.getY(i)*(b-d))/793)
    const node=mesh(group,plane,material,wallX((a+c)/2),wallY((b+d)/2),z)
    node.castShadow=false
    return node
  }
  function ledge(a,b,c,d,z,recess,coat=dark){
    block(group,coat,wallX((a+c)/2),wallY((b+d)/2),z-recess/2-1,(c-a)*texel,(d-b)*2.27,recess,2)
    panel(a,b,c,d,z)
  }
  panel(0,0,1983,793,-1725)
  ledge(0,0,650,793,-1492,232,stone)
  ledge(43,748,628,793,-1350,170,stone)
  ledge(31,354,636,405,-1370,125)
  ledge(149,44,544,319,-1459,37)
  ledge(675,582,1317,793,-1583,141)
  ledge(672,580,1320,597,-1491,108)
  panel(700,80,1286,564,-1720,glass)
  for(const [a,c] of [[690,705],[867,880],[1103,1116],[1281,1295]])ledge(a,72,c,577,-1668,54)
  for(const [b,d] of [[225,239],[389,404],[561,578]])ledge(700,b,1286,d,-1664,54)
  ledge(1354,0,1983,793,-1568,156)
  for(const b of [152,260,383,473,565])ledge(1374,b,1942,b+9,-1490,81)
  ledge(1661,45,1691,562,-1488,81)
  ledge(1370,565,1940,793,-1484,90)
  for(const [a,c] of [[0,53],[622,678],[1314,1374],[1941,1983]])ledge(a,0,c,793,-1462,260)
  block(group,dark,0,1910,-1540,4980,224,401,8)
  for(const x of [-1630,0,1640])contact(group,x,3,-1450,1500,490)
  const trim=new T.MeshLambertMaterial({map:crop(atlas,683,603,622,186),color:0xdaa780})
  const high=new T.MeshLambertMaterial({map:crop(atlas,1387,55,267,496),color:0xb78c6f})
  for(const s of [-1,1]){
    block(group,dark,2480*s,1080,544,110,2180,4590)
    for(let i=0;i<4;i++){
      for(const [height,y,material] of [[470,235,trim],[1540,1250,high]]){
        const face=mesh(group,new T.PlaneGeometry(1110,height),material,s*2417,y,-943+1096*i)
        face.rotation.y=-s*Math.PI/2
      }
      block(group,dark,s*2394,1060,-1493+1096*i,165,2180,144,9)
    }
    for(const y of [59,473,502])block(group,y===473?oak:dark,s*2390,y,530,125,40,4370,4)
  }
}
function rain(scene){
  const count=157,rain=new Float32Array(count*6)
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.BufferAttribute(rain,3))
  const lines=new T.LineSegments(geo,new T.LineBasicMaterial({color:0xbee1ff,transparent:true,opacity:.23,depthWrite:false}))
  lines.position.z=-1700;lines.frustumCulled=false;scene.add(lines)
  return t=>{
    for(let i=0;i<count;i++){
      const y=538+((i*841.514+t*(1040+625*Math.sin(i*41.73)))%1040)
      const x=706*Math.sin(41*i*i+20.8)+.04*y-41
      const k=i*6
      rain[k]=x;rain[k+1]=y;rain[k+2]=0
      rain[k+3]=x+1.5;rain[k+4]=y+10+i%19;rain[k+5]=0
    }
    geo.attributes.position.needsUpdate=true
  }
}
function hearth(scene){
  const fire=joint(scene,wallX(337),wallY(693),-1481)
  const material=new T.ShaderMaterial({
    uniforms:{time:{value:0}},blending:T.AdditiveBlending,transparent:true,depthWrite:false,
    vertexShader:'varying vec2 st;void main(){st=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`
      varying vec2 st;uniform float time;
      float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
      float noise(vec2 uv){
        vec2 a=floor(uv),b=fract(uv);b=b*b*(3.-2.*b);
        return mix(mix(hash(a),hash(a+vec2(1,0)),b.x),mix(hash(a+vec2(0,1)),hash(a+vec2(1)),b.x),b.y);
      }
      void main(){
        vec2 p=vec2((st.x-.5)*2.,st.y);
        float t=time*2.2;
        vec2 q=vec2(p.x*7.,p.y*2.7-t);
        q.x+=1.6*p.y*(noise(q*.56)-.5);
        float f=noise(q)*.62+noise(q*2.4)*.29+noise(q*5.3)*.09;
        float a=smoothstep(.34,.6,f-p.y*.37-.65*abs(p.x))*(1.-smoothstep(.63,1.,p.y))*smoothstep(0.,.26,p.y);
        gl_FragColor=vec4(1.,.29+.48*a,.031+.14*a,a);
      }`})
  mesh(fire,new T.PlaneGeometry(572,387),material,0,117,0).castShadow=false
  const flame=bulb(fire,0,120,175,0xff802b,723000,1720)
  halo(fire,0,85,30,1110,0xff741b,.52)
  for(const x of [91,115,604])halo(scene,wallX(x),wallY(x===91?211:236),-1466,212,0xffac53,.5)
  const shelf=bulb(scene,wallX(1763),wallY(335),-1360,0xffad52,145000,1060)
  halo(scene,shelf.position.x,shelf.position.y,-1557,473,0xff9d18,.5)
  return t=>{
    material.uniforms.time.value=t
    flame.intensity=650000+60000*Math.sin(t*11)+54000*Math.cos(t*5)+38000*Math.sin(t*7)
  }
}
function flooring(root,planks,inlay){
  planks.wrapS=planks.wrapT=T.RepeatWrapping
  planks.repeat.set(2.9,2.1);planks.anisotropy=8
  const floor=new T.MeshStandardMaterial({map:planks,bumpMap:planks,bumpScale:.55,color:0xffcf9c,roughness:.69})
  function plane(mat,w,d,y){
    const panel=mesh(root,new T.PlaneGeometry(w,d),mat,0,y,48)
    panel.rotation.x=-Math.PI/2;panel.castShadow=false
    return panel
  }
  plane(floor,6200,4670,0)
  const map=crop(inlay,0,0,1254,626)
  plane(new T.MeshStandardMaterial({map,roughness:1,bumpMap:map,bumpScale:.17}),2700,1730,3)
}
export async function lodge(scene){
  const loader=new T.TextureLoader()
  const [wall,planks,map,inlay]=await Promise.all(['cabin-lodge.png','wood.webp','valley.webp','cabin-inlay.png'].map(async key=>{
    const tex=await loader.loadAsync('/art/'+key)
    tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=8
    return tex
  }))
  const house=joint(scene)
  flooring(house,planks,inlay)
  architecture(house,wall)
  const streaks=rain(scene),fire=hearth(scene)
  writingDesk(house,map,crop(inlay,1,632,1252,619))
  const props=luggageSet(scene)
  house.traverse(o=>{
    if(o.material?.isMeshStandardMaterial)o.material.roughness=Math.max(.61,o.material.roughness)
  })
  const key=new T.DirectionalLight(0xffe2c3,1.21)
  key.position.set(-1680,3020,920)
  key.castShadow=true
  Object.assign(key.shadow.camera,{left:-3450,right:3450,bottom:-2850,top:2950,near:50,far:7900})
  key.shadow.camera.updateProjectionMatrix()
  key.shadow.mapSize.set(2048,2048)
  key.shadow.normalBias=3;key.shadow.bias=-.00012
  bulb(scene,0,1360,-1170,0x95c9ff,1560000,3390)
  scene.add(key,new T.HemisphereLight(0xd2e3ff,0xffc197,.75))
  return {props,tick(t){streaks(t);fire(t)}}
}
