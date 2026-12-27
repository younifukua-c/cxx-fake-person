import * as T from '/three/three.module.js'
import {surface} from './estate-surfaces.js'
import {hikingBelt} from './inspection-belt.js'
import {tailoring,radius,scanPreview} from './inspection-tailoring.js'

const {lerp,smoothstep}=T.MathUtils
const columns=32
const opening=2
const margin=opening*radius*2*Math.PI/columns

// Use the registered scan's albedo, normal and roughness. Construct the
// low-frequency gathering between seams in millimetre-scale panel space.
function canvas(name,dye,body=false){
  const mat=surface('flax',{tint:dye,normal:.86,rough:1,leaves:true})
  mat.name=name
  mat.vertexColors=!body
  mat.userData.dailyTailoring=true
  mat.customProgramCacheKey=()=>body?'shell-fitted':'shell-facing'
  mat.onBeforeCompile=shader=>{
    shader.fragmentShader='const float wovenWeight=1.;\n'+shader.fragmentShader
      .replace('#include <map_fragment>',`
        #include <map_fragment>
        vec2 q=vMapUv*360.;
        float x=q.x,y=q.y;
        float ripple=sin(y*.092+x*.038+sin(x*.081)*.84);
        float draw=cos(x*.168+y*.031+1.32*ripple);
        float crease=sin(y*.144+x*.087+draw*.54);
        float gather=sin(.27*y+.082*x+1.22*draw+.56*ripple);
        float bias=.65*draw+.49*crease+.42*ripple+.18*gather;
        float valley=smoothstep(.3,1.21,-bias);
        float patina=sin(x*.61+.14*y)*sin(.39*y-.17*x);
        diffuseColor.rgb*=vec3(1.21,1.06,.94)*(.97+.083*bias-.13*valley+.038*patina);
        float height=bias*1.31-.92*valley;
      `)
      .replace('#include <normal_fragment_maps>',`
        #include <normal_fragment_maps>
        vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition);
        vec3 curlX=cross(dy,normal),curlY=cross(normal,dx);
        float area=dot(dx,curlX);
        normal=normalize(normal-sign(area)*(curlX*dFdx(height)+curlY*dFdy(height))/max(.0001,abs(area)));
      `)
    scanPreview(shader,'.35,.31,.27')
  }
  return mat
}

function snap(grid,mats,x,y,lift,travel=0){
  function cap(mat,profile){
    grid(mat,20,profile.length-1,(u,v)=>{
      const a=u*Math.PI*2,[r,h]=profile[Math.round(v*(profile.length-1))]
      return [x+r*Math.cos(a),y+r*Math.sin(a),lift+h,1,travel]
    })
  }
  cap(mats.piping,[[5.9,0],[5.2,.66],[3,.8]])
  cap(mats.brass,[[4.7,.6],[4.45,1.65],[3.85,2.25],[3.17,2.03],[3,1.68],[2.52,2.14],[0,2.36]])
}

function bellows({grid,stitch,hem},mats,sign){
  const {cloth,edge,piping,thread}=mats
  const left=margin+9,right=129,top=78
  const bottom=hem+14
  const width=right-left
  function pouch(u,v){
    const x=lerp(left,right,u)
    const h=lerp(bottom+4*Math.cos(u*Math.PI*2),top-9-6*u,v)
    const roll=Math.sin(u*Math.PI)**.54*Math.sin(v*Math.PI*.89)**.58
    const gather=Math.sin(7*u+3*v)*Math.sin(8*v+2*u)
    return [sign*x,h,1.8+roll*(6.9+gather*1.9),.69+.33*roll]
  }
  grid(cloth,17,22,pouch)
  for(const v of [.03,.97])stitch(thread,width,t=>pouch(t,v))
  for(const u of [.05,.95])stitch(thread,top-bottom,t=>pouch(u,t*.94))
  // The lower corner and the stud travel as one when reaching inside.
  function flap(u,v){
    const corners=Math.max(0,Math.abs(u-.5)-.36)/.14
    const x=lerp(left-2,right+1,u)
    const h=top-5*u-(1-v)*(35-6*corners)
    const roll=Math.sin(Math.PI*u)
    const z=3+(1-v)*(8+1.6*roll)+2.4*Math.sin(v*Math.PI)+.9*Math.sin(7*u+v*3)
    const stitchLine=.7+.3*smoothstep(Math.min(u,v,1-u),0,.12)
    return [sign*x,h,z,stitchLine,(1-v)*20]
  }
  grid(edge,18,9,flap)
  grid(piping,18,2,(u,v)=>{
    const a=flap(u,0)
    a[2]-=(1-v)*3.1
    a[1]+=(1-v)*.74
    return a
  })
  for(const u of [0,1])grid(piping,2,9,(t,v)=>{
    const a=flap(u,v)
    a[2]-=t*2.8
    return a
  })
  for(const v of [.09,.9])stitch(thread,width,t=>flap(.04+t*.92,v))
  for(const u of [.045,.955])stitch(thread,31,t=>flap(u,.12+t*.75))
  for(const u of [.2,.8]){
    const [x,y,z,,travel]=flap(u,.32)
    snap(grid,mats,x,y,z+.25,travel)
  }
}

function placket({grid,stitch,hem,top},mats,sign){
  // Roll the edge in toward the lining. The hardware lies entirely
  // outside the split so no fastener bridges both sides while undressing.
  function seam(u,v){
    const y=lerp(hem+.4,top-.4,v)
    const sweep=3.8*Math.sin(y*.024+sign*.24)+smoothstep(y,226,315)*11
    const x=margin-17+sweep+u*(23-sweep)
    const roll=smoothstep(u,0,.1)*(1-smoothstep(u,.87,1))
    return [sign*x,y,.45+3.3*roll+.6*Math.sin(y*.12+u*2),.69+.35*roll]
  }
  grid(mats.edge,9,78,seam)
  grid(mats.piping,3,78,(u,v)=>{
    const a=seam(0,v)
    a[2]-=6*u
    a[0]+=sign*u*3
    return a
  })
  for(const u of [.15,.83])stitch(mats.thread,top-hem,t=>seam(u,t))
  for(let y=hem+16;y<285;y+=77){
    const [x,,z]=seam(.49,(y-hem)/(top-hem))
    snap(grid,mats,x,y,z+.3)
  }
  grid(mats.edge,34,4,(u,v)=>[sign*lerp(margin,202,u),hem+v*9,.7+1.2*Math.sin(v*Math.PI),.8+.16*v])
  stitch(mats.thread,145,t=>[sign*lerp(margin+6,200,t),hem+6,2.65])
}

function splitShell(geometry){
  const indices=[]
  for(let i=columns;i<geometry.attributes.position.count;i++){
    const col=i%columns
    if(col<opening||col>=columns-opening)continue
    indices.push(i-columns,i+1-columns,i,i+1-columns,i+1,i)
  }
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
}

function cutFabric(part,cloth,girth,offset=0){
  const geo=part.geometry,p=geo.attributes.position
  const uv=geo.attributes.uv
  for(let i=0;i<p.count;i++){
    const angle=(i%columns)*2*Math.PI/columns
    // Mirror around the side seams. The back row shares its last vertex
    // with the first, so a signed angle would streak across a whole scan.
    const arc=Math.asin(Math.sin(angle))*girth
    uv.setXY(i,(arc+offset)/360,p.getY(i)/360)
  }
  uv.needsUpdate=true
  part.material=cloth
}

function outerLayers(limb,mats,khaki){
  const {sleeve,sign,thigh,shin}=limb
  const arm=canvas('sleeves',0xf78246,true)
  for(const piece of [sleeve.top,sleeve.lower])cutFabric(piece,arm,43,sign*78)
  const cuff=tailoring(sleeve.lower,columns)
  const span=Math.PI*radius
  cuff.grid(mats.edge,52,6,(u,v)=>[lerp(-span,span,u),cuff.hem+4+22*v,1+2.4*Math.sin(v*Math.PI)**.42,.77+.14*v])
  for(const h of [7,23])cuff.stitch(mats.thread,128,t=>[sign*lerp(-46,275,t),cuff.hem+h,3.45])
  snap(cuff.grid,mats,sign*144,cuff.hem+15,3.68)
  cuff.finish('cuff')
  const leg=node=>node.children.find(o=>o.geometry?.attributes.tailoring)
  const upper=leg(thigh)
  cutFabric(upper,khaki,66,sign*117)
  cutFabric(leg(shin),khaki,51,sign*117)
  // Slant entry and double-felled outside seam on the walking trousers.
  const out=tailoring(upper,columns)
  if(sign>0){
    const centre=-Math.PI*radius/4
    const rise=(u,v)=>[centre+15*u,lerp(-21,39,v),1.2+1.8*Math.sin(Math.PI*u),.76+.2*u]
    out.grid(mats.twill,6,14,rise)
    out.stitch(mats.thread,64,t=>rise(.81*t**.38,t))
  }
  out.grid(mats.twill,12,13,(u,v)=>[sign*(83+110*u),-170+70*v-15*u,
    1.4+Math.sin(u*Math.PI)*Math.sin(v*Math.PI)*3,.78+.25*Math.sin(u*Math.PI)])
  out.grid(mats.twill,14,7,(u,v)=>[sign*(81+114*u),-122+29*v-15*u,
    2.4+(1-v)*4.4,.77+.18*Math.sin(v*Math.PI)])
  out.stitch(mats.thread,56,u=>[sign*(84+108*u),-119-15*u,6.65])
  out.stitch(mats.thread,211,t=>[sign*204,-260+211*t,1.25])
  out.stitch(mats.thread,211,t=>[sign*210,-260+211*t,1.25])
  out.finish('leg')
  return {leg:upper,sign}
}

export function trailShell(coat,shirt,limbs){
  coat.userData.opening=opening
  shirt.userData.underShell=true
  splitShell(coat.geometry)
  cutFabric(coat,canvas('shell',0xf78246,true),radius)
  const mats={
    cloth:canvas('pouch',0xf17a40),edge:canvas('binding',0xff8544),
    twill:canvas('twill',0xb09975),
    piping:new T.MeshStandardMaterial({name:'piping',color:0x552510,side:T.DoubleSide}),
    brass:new T.MeshStandardMaterial({name:'snaps',color:0xb59266,roughness:.43,metalness:.57,side:T.DoubleSide}),
    thread:new T.MeshStandardMaterial({name:'sewing',color:0xc58449,roughness:.9,side:T.DoubleSide})
  }
  const cut=tailoring(coat,columns)
  for(const sign of [-1,1]){
    bellows(cut,mats,sign)
    placket(cut,mats,sign)
  }
  cut.finish('shell')
  const khaki=canvas('trousers',mats.twill.color,true)
  const legs=limbs.map(limb=>outerLayers(limb,mats,khaki))
  hikingBelt(shirt,mats.twill,legs)
  for(const part of [coat,shirt,...limbs.flatMap(l=>[l.sleeve.lower,l.thigh])]){
    part.traverse(node=>{
      if(node.material?.userData.dailyTailoring&&!node.geometry.attributes.tailoring)
        node.geometry.setAttribute('tailoring',node.geometry.attributes.position.clone())
    })
  }
}
