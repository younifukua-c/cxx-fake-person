import * as T from '/three/three.module.js'
import {mesh,topology} from './sculpt.js'

// Art cache only. Keys come from the existing appearance. No gameplay state
// or random number channel participates in loading or posing these meshes.
let shared
const words=(data,Type)=>new Type(Uint8Array.from(atob(data),c=>c.charCodeAt(0)).buffer)
async function load(key){
  const response=await fetch('/art/inspect-'+key+'.json')
  if(!response.ok)throw Error('Missing head data '+key)
  return response.json()
}
async function indices(){
  const {skin,shell,eyes}=await load('topology')
  return {skin,shell:words(shell,Uint16Array),eyes:words(eyes,Uint16Array).map(i=>i-skin)}
}
export async function faceMesh(id){
  shared??=indices().catch(error=>{shared=null;throw error})
  const [data,index]=await Promise.all([load(id),shared])
  if(data.model!==id||!data.origin||data.marks.length!==79)throw Error('Invalid head data '+id)
  const xyz=Float32Array.from(words(data.xyz,Int16Array),v=>v/100)
  return {index,points:xyz.subarray(0,index.skin*3),eyes:xyz.subarray(index.skin*3),
    ao:words(data.ao,Uint8Array),centers:data.eyes,marks:data.marks,origin:data.origin}
}

// The two eye surfaces share a shader. Local pupil offsets move inside
// the socket, independently of the head turn. The lids occlude both eyes.
export function eyes(parent,face,id){
  const geo=topology(face.eyes,Array.from(face.index.eyes))
  const v=geo.attributes.position,coords=[]
  for(let i=0;i<v.count;i++){
    const x=v.getX(i),center=face.centers[+(x<0)]
    const magnification=id==='gu'?.94:1
    coords.push((x-center[0])*magnification,(v.getY(i)-center[1])*magnification)
  }
  geo.setAttribute('optical',new T.Float32BufferAttribute(coords,2))
  const lid={value:0}
  const aim=new T.Vector2()
  const mat=new T.ShaderMaterial({
    uniforms:{lid,aim:{value:aim},iris:{value:new T.Color(id==='dad'?0x584231:0x432d21)}},
    vertexShader:`
      attribute vec2 optical;
      varying vec2 coord;
      void main(){
        coord=optical;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec2 coord;
      uniform vec2 aim;
      uniform float lid;
      uniform vec3 iris;
      void main(){
        vec2 p=coord-aim;
        float r=length(p),angle=atan(p.y,p.x);
        float fiber=.9+.14*sin(angle*71.+r*.4)+.1*sin(angle*39.+r*.9);
        float lateral=abs(coord.x)/15.;
        float height=coord.y+.022*coord.x*coord.x+lid*7.;
        float shadow=(1.-.87*smoothstep(-4.4,3.,height))*(1.-.73*smoothstep(.4,.94,lateral));
        vec3 white=mix(vec3(.19,.145,.128),vec3(.126,.056,.037),smoothstep(.56,.96,lateral));
        vec3 lens=mix(vec3(.003,.002,.001),iris*fiber,smoothstep(2.95,3.55,r));
        lens*=.14+1.04*(1.-smoothstep(4.75,6.22,r))-.1*clamp(p.y/6.,-1.,1.);
        vec3 eye=mix(lens,white,smoothstep(6.1,6.95,r))*shadow;
        eye+=vec3(.009,.012,.015)*exp(-.17*pow(abs(p.y-.7+.04*p.x*p.x),2.))*(1.-smoothstep(4.,7.,r));
        eye+=vec3(.74,.57,.36)*(1.-smoothstep(.15,.85,length(p-vec2(2.1,.75))));
        eye+=vec3(.17,.25,.32)*(1.-smoothstep(.03,.64,length(p-vec2(-2.,.9))));
        eye+=vec3(.035,.02,.018)*exp(-5.*abs(coord.y+5.-.009*p.x*p.x));
        gl_FragColor=vec4(eye,1.);
        #include <colorspace_fragment>
      }`
  })
  mesh(parent,geo,mat).userData.part='face'
  return (t,blink,down=0,side=0)=>{
    lid.value=blink
    const glance=.94*Math.tanh(6*Math.sin(t*1.05))+.38*Math.sin(t*.94)
    aim.set(glance*(1-down)+side*2.4,-.42+.58*Math.tanh(6*Math.cos(t*.69))*(1-down)-down*3.9)
  }
}
