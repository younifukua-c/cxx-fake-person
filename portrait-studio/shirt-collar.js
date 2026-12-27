import * as T from '/three/three.module.js'
import {mesh,topology,seam} from '/src/render/sculpt.js'

// The front points tuck into the placket. At the back, the collar curves
// over the nape. Both surfaces rotate with the jacket, not the jaw.
export function shirtCollar(parent){
 const group=new T.Group()
 group.name='shirt-collar'
 parent.add(group)
 const cloth=new T.MeshStandardMaterial({side:T.DoubleSide,roughness:.86})
 const edge=new T.MeshStandardMaterial({roughness:.84})
 const checks={value:0}
 cloth.onBeforeCompile=shader=>{
   shader.uniforms.checks=checks
   shader.vertexShader='varying vec3 neckPoint;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nneckPoint=position;')
   shader.fragmentShader='varying vec3 neckPoint;uniform float checks;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
     #include <color_fragment>
     vec2 uv=vec2(atan(neckPoint.x,neckPoint.z)*58.,neckPoint.y);
     vec2 a=abs(mod(uv,24.)-12.);
     float dye=1.-.52*checks*(1.-smoothstep(3.6,4.7,min(a.x,a.y)));
     float nap=fract(sin(dot(floor(neckPoint*2.),vec3(14.7,42.,17.)))*5277.);
     diffuseColor.rgb*=dye*(.82+.33*nap+.04*sin(uv.y*2.9+uv.x*1.7));
   `)
 }
 for(const side of [-1,1]){
   const vertices=[],triangles=[],rim=[]
   const steps=64
   for(let j=0;j<=steps;j++){
     const t=j/steps,flare=Math.exp(-t*11),a=.27+t*(Math.PI-.26)
     const s=Math.sin(a),c=Math.cos(a),y=361-16*c-23*flare
     // Turn the facing inward above the knit neckline. Dropping it
     // straight down leaves the cardigan protruding inside the collar
     // when a narrow neck turns. Keep both front points tucked in.
     const turn=T.MathUtils.smoothstep(t,.035,.22)
     const row=[
       [(41-9*turn)*s,y-41+35*turn,(46-8*turn)*c+11],
       [(47-3*turn)*s,y-4+4*turn,(57-3*turn)*c+9],
       [52*s,y+4,60*c+10],
       [57*s,y+2,63*c+10],
       [(64+6*flare)*s,y-13,70*c+10],
       [(77+22*flare)*s,y-37-20*flare,78*c+10+11*flare],
       [(76+22*flare)*s,y-39-20*flare,77*c+10+11*flare]
     ]
     for(const [k,[x,b,z]] of row.entries()){
       const n=vertices.length/3
       vertices.push(side*x,b,z)
       if(j&&k)triangles.push(n-8,n-7,n,n-8,n,n-1)
     }
     const [x,b,z]=row[5]
     rim.push([side*x,b+1,z])
   }
   if(side===1)triangles.reverse()
   mesh(group,topology(vertices,triangles),cloth)
   seam(group,edge,.87,rim).name='collar-edge'
 }
 return id=>{
   group.visible=id==='hearth'||id==='plum'
   cloth.color.setHex(id==='hearth'?0x793e35:0x632842)
   edge.color.copy(cloth.color).multiplyScalar(.65)
   checks.value=+(id==='hearth')
 }
}
