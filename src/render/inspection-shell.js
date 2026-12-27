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
export function canvas(name,dye,body=false,weave='canvas',panel=name){
  const knit=weave==='rib'||weave==='wool'
  const sleeve=panel==='sleeves'
  const leg=panel==='trousers'
  const bib=panel.startsWith('apron')
  const cotton=weave==='poplin'||weave==='check'
  // Flax roughness averages .71. A woollen loop scatters light across a
  // wider lobe than waxed drill. Let the rain pass act on that dry finish.
  const mat=surface('flax',{tint:dye,normal:knit?.86:cotton?.46:.65,rough:1,leaves:true})
  mat.name=name
  mat.vertexColors=!body
  mat.userData.dailyTailoring=true
  mat.customProgramCacheKey=()=>'woven-'+weave+'-'+body+'-'+panel
  mat.onBeforeCompile=shader=>{
    shader.vertexShader='varying float panelUnit;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\npanelUnit=length(modelMatrix[1].xyz);')
    shader.fragmentShader='varying float panelUnit;const float wovenWeight=1.;\n'+shader.fragmentShader
      .replace('#include <map_fragment>',`
        #include <map_fragment>
        vec2 q=vMapUv*360.;
        float x=q.x,y=q.y;
        float ripple=sin(y*.092+x*.038+sin(x*.081)*.84);
        float draw=cos(x*.168+y*.031+1.32*ripple);
        float crease=sin(y*.144+x*.087+draw*.54);
        float gather=sin(.27*y+.082*x+1.22*draw+.56*ripple);
        float bias=.54*draw+.37*crease+.52*ripple+.18*gather;
        float valley=smoothstep(.32,1.28,-bias);
        float footprint=length(fwidth(q));
        // Compression fans originate at a joint, the sash or the side
        // seam. A crease has a bright roll, a pinched valley and a shadow.
        float turn=y+.17*x+6.8*sin(x*.047+.017*y)+2.2*draw;
        float roll=sin(turn*${knit?'.15':cotton?'.25':'.195'}+.86*sin(turn*.089)+.46*ripple);
        float line=exp(-5.*(roll+.91)*(roll+.91));
        float amount=${sleeve?'(.8*exp(-.00089*y*y)+.34*exp(-.00085*(y+144.)*(y+144.)))':
          leg?'(.52*exp(-.00043*(y+300.)*(y+300.))+.32*exp(-.00068*(y+491.)*(y+491.)))':
          bib?'(.46*exp(-.00054*(y-92.)*(y-92.))+.18)':
          body?'(.18+.67*exp(-.00036*(y-101.)*(y-101.))+.29*exp(-.0007*(y-211.)*(y-211.)))*smoothstep(4.,75.,abs(x))':'.13'};
        // The cloth only bunches at local pressure points. Break up the
        // repeated horizontal ridges between the buttons and the side seam.
        float tension=sin(.039*x+.023*y+.61*draw)*cos(.024*y-.032*x);
        amount*=(.43+.31*tension)*(1.-smoothstep(1.9,6.,footprint));
        bias+=amount*(roll*.88-.95*line);
        valley+=.92*amount*line;
        ${weave==='check'?`
        vec2 check=abs(mod(q,24.)-12.);
        vec2 band=1.-smoothstep(vec2(3.6),vec2(4.74),check);
        float pin=1.-smoothstep(.38,1.15,min(check.x,check.y));
        diffuseColor.rgb*=1.-.42*(band.x+band.y)+.19*band.x*band.y+.21*pin;
        `:''}
        ${weave==='twill'?`
        float stripe=cos(q.x*.485+.07*ripple);
        diffuseColor.rgb*=1.+(.04*stripe+.135*pow(max(0.,stripe),19.))*(1.-smoothstep(1.,5.,footprint));
        `:''}
        float patina=sin(x*.61+.14*y)*sin(.39*y-.17*x)*(1.-smoothstep(1.,4.,footprint));
        float ridges=0.;
        ${knit?`
        float wale=x*${weave==='rib'?'1.52':'1.86'}+.28*sin(y*.09)+.18*ripple;
        float loop=cos(wale+.44*sin(3.6*y)*sin(wale*.5));
        ridges=(loop-.24*cos(2.*wale))*(1.-smoothstep(.45,2.3,abs(fwidth(wale))));
        `:''}
        float fleck=fract(52.982*fract(.06711*floor(x*2.1)+.00584*floor(y*1.69)))-.5;
        fleck*=1.-smoothstep(.24,1.36,footprint);
        // Keep the coloured yarn in the recesses. The more exposed, worn
        // yarn scatters a little neutral light, especially on hems.
        float relief=.984+.047*bias-.077*valley+.028*patina+.149*ridges+.19*fleck;
        float wear=clamp(.031+.03*tension+.018*bias+.04*ridges+.034*fleck,0.,.14);
        float yarnLuma=dot(diffuseColor.rgb,vec3(.213,.715,.072));
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(yarnLuma*1.48),wear)*relief;
        float height=panelUnit*((bias*.79-.44*valley)*${weave==='rib'?'.24':body?'1.':'.52'}+.135*ridges);
      `)
      .replace('#include <roughnessmap_fragment>',`
        #include <roughnessmap_fragment>
        roughnessFactor=clamp(roughnessFactor+${knit?'.13':bib?'.09':cotton?'.045':'.0'}+.19*wear,.56,.97);
      `)
      .replace('#include <normal_fragment_maps>',`
        #include <normal_fragment_maps>
        vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition);
        vec3 curlX=cross(dy,normal),curlY=cross(normal,dx);
        float area=dot(dx,curlX);
        normal=normalize(normal-sign(area)*(curlX*dFdx(height)+curlY*dFdy(height))/max(.0001,abs(area)));
      `)
    // Both the base and detail flax scans average sRGB 165 on every
    // channel. Use that linear reflectance while the texture decodes.
    scanPreview(shader,'.379,.379,.379')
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

export function cutFabric(part,cloth,girth,offset=0,count=columns){
  const geo=part.geometry,p=geo.attributes.position
  if(!geo.attributes.uv)geo.setAttribute('uv',new T.BufferAttribute(new Float32Array(p.count*2),2))
  const uv=geo.attributes.uv
  for(let i=0;i<p.count;i++){
    const angle=(i%count)*2*Math.PI/count
    // Mirror around the side seams. The back row shares its last vertex
    // with the first, so a signed angle would streak across a whole scan.
    const arc=Math.asin(Math.sin(angle))*girth
    uv.setXY(i,(arc+offset)/360,p.getY(i)/360)
  }
  uv.needsUpdate=true
  part.material=cloth
}

export function trailCuff(lower,mats,sign){
  const cuff=tailoring(lower,columns)
  const span=Math.PI*radius
  cuff.grid(mats.edge,52,6,(u,v)=>[lerp(-span,span,u),cuff.hem+4+22*v,1+2.4*Math.sin(v*Math.PI)**.42,.77+.14*v])
  for(const h of [7,23])cuff.stitch(mats.thread,128,t=>[sign*lerp(-46,275,t),cuff.hem+h,3.45])
  snap(cuff.grid,mats,sign*144,cuff.hem+15,3.68)
  cuff.finish('cuff')
}

export function trailLeg(upper,mats,sign){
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

export function trailMaterials(){
  return {
    shell:canvas('shell',0xcd7646,true),arm:canvas('sleeves',0xcd7646,true),
    cloth:canvas('pouch',0xc37143),edge:canvas('binding',0xd38150),
    twill:canvas('twill',0xa28c6c),
    piping:new T.MeshStandardMaterial({name:'piping',color:0x4b2c1d,side:T.DoubleSide}),
    brass:new T.MeshStandardMaterial({name:'snaps',color:0xaa875e,roughness:.48,metalness:.57,side:T.DoubleSide}),
    thread:new T.MeshStandardMaterial({name:'sewing',color:0xac7446,roughness:.9,side:T.DoubleSide})
  }
}

export function trailFront(cut,mats){
  for(const sign of [-1,1]){
    bellows(cut,mats,sign)
    placket(cut,mats,sign)
  }
  cut.finish('shell')
}

export function trailShell(coat,shirt,limbs){
  coat.userData.opening=opening
  shirt.userData.underShell=true
  splitShell(coat.geometry)
  const mats=trailMaterials()
  cutFabric(coat,mats.shell,radius)
  trailFront(tailoring(coat,columns),mats)
  const khaki=canvas('trousers',mats.twill.color,true)
  const leg=node=>node.children.find(o=>o.geometry?.attributes.tailoring)
  const legs=limbs.map(({sleeve,sign,thigh,shin})=>{
    for(const piece of [sleeve.top,sleeve.lower])cutFabric(piece,mats.arm,43,sign*78)
    trailCuff(sleeve.lower,mats,sign)
    cutFabric(leg(thigh),khaki,66,sign*117)
    cutFabric(leg(shin),khaki,51,sign*117)
    return trailLeg(leg(thigh),mats,sign)
  })
  hikingBelt(shirt,mats.twill,legs)
  for(const part of [coat,shirt,...limbs.flatMap(l=>[l.sleeve.lower,l.thigh])]){
    part.traverse(node=>{
      if(node.material?.userData.dailyTailoring&&!node.geometry.attributes.tailoring)
        node.geometry.setAttribute('tailoring',node.geometry.attributes.position.clone())
    })
  }
}
