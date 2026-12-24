import * as T from '/three/three.module.js'

// In head-local millimetres the ear is a folded surface. Use the outermost
// depth on each side, spanning the concha rather than following its hollow.
// R8 + linear filtering works without floating point texture extensions.
const width=96,height=104,step=2,z0=-124,y0=-42,reach=56,curvature=40,margin=5.5
const cache=new WeakMap()
// A straight chord between sparse guide points can run through the rim
// even if both ends clear it. Subdivide only in the swept temple region.
export function earSteps(x,y,z,ex,ey,ez){
  if(Math.max(Math.abs(x),Math.abs(ex))<26||Math.min(y,ey)>129||Math.max(y,ey)<0||
     Math.max(z,ez)<-81||Math.min(z,ez)>28)return 1
  const d=(x-ex)**2+(y-ey)**2+(z-ez)**2
  return d<36?1:Math.ceil(Math.sqrt(d)/6)
}
export function earClearance(surface){
  const g=surface.geometry
  if(cache.has(g))return cache.get(g)
  const p=g.attributes.position,rest=g.attributes.rest??p
  // Bind once to neutral topology. The same position attribute is
  // sculpted in place, so never re-classify vertices as a slider moves.
  const marked=new Set(),rim=new Set()
  for(let i=0;i<rest.count;i++){
    const x=Math.abs(rest.getX(i)),y=rest.getY(i),z=rest.getZ(i)
    if(x>73&&y>18&&y<94&&z> -52&&z< -8){
      marked.add(i)
      if(x>84)rim.add(i)
    }
  }
  const ids=new Set(marked),index=g.index.array
  for(let i=0;i<index.length;i+=3){
    if(marked.has(index[i])||marked.has(index[i+1])||marked.has(index[i+2]))
      ids.add(index[i]).add(index[i+1]).add(index[i+2])
  }
  const pixels=new Uint8Array(width*height*2)
  const rows=new Float32Array(pixels.length)
  const map=new T.DataTexture(pixels,width,height*2,T.RedFormat)
  map.magFilter=map.minFilter=T.LinearFilter
  const ears=[new T.Vector4(),new T.Vector4()]
  const uniforms={earDepth:{value:map},earShape:{value:ears}}
  let last=-1
  function update(){
    if(last===p.version)return
    last=p.version
    rows.fill(0);pixels.fill(0)
    const bounds=ears.map(()=>new T.Box3()),v=new T.Vector3()
    for(const i of ids){
      v.fromBufferAttribute(p,i)
      const side=+(v.x>0),x=Math.abs(v.x)
      if(rim.has(i))bounds[side].expandByPoint(v)
      // A curved support at every sample lets neighbouring fibres flow
      // over the rim. Leave clearance for line chords between guide points.
      const cy=Math.round((v.y-y0)/step),cz=(v.z-z0)/step,r=reach/step
      if(cy<0||cy>=height)continue
      const row=(side*height+cy)*width
      for(let z=Math.max(0,Math.ceil(cz-r));z<=Math.min(width-1,cz+r);z++){
        rows[row+z]=Math.max(rows[row+z],x+margin-(z-cz)**2*step*step/curvature)
      }
    }
    // The quadratic support separates into two one-dimensional passes.
    for(let k=0;k<rows.length;k++){
      if(!rows[k])continue
      const y=Math.floor(k/width)%height
      for(let j=Math.max(-y,-reach/step);j<=Math.min(height-1-y,reach/step);j++){
        const depth=(rows[k]-j*j*step*step/curvature)*1.5
        if(depth>pixels[k+j*width])pixels[k+j*width]=Math.round(depth)
      }
    }
    for(const [i,{min,max}] of bounds.entries()){
      if(!Number.isFinite(min.y))ears[i].set(58,-30,35,19)
      else ears[i].set((min.y+max.y)/2,(min.z+max.z)/2,(max.y-min.y)/2+3,(max.z-min.z)/2+4)
    }
    map.needsUpdate=true
  }
  const contact={uniforms,update}
  cache.set(g,contact)
  g.addEventListener('dispose',()=>{map.dispose();cache.delete(g)})
  return contact
}

export const earShader=`
  uniform sampler2D earDepth;
  uniform vec4 earShape[2];
  vec3 aroundEar(vec3 p,float along){
    float x=abs(p.x);
    if(p.y< -32.||p.y>159.||p.z< -119.||p.z>59.)return p;
    // At the centre of the nape the nearest exit is behind the skull.
    // Fading a sideways push here leaves buried curls halfway through
    // an ear. Turn them around the back before sampling the side shell.
    float nape=(1.-smoothstep(30.,66.,x))*(1.-smoothstep(-8.,36.,p.z))*
      smoothstep(-32.,12.,p.y)*(1.-smoothstep(112.,159.,p.y));
    float behind=p.z+96.;
    p.z-=nape*.5*(behind+sqrt(behind*behind+36.));
    int side=p.x>0.?1:0;
    vec4 ear=earShape[side];
    vec2 d=(p.yz-ear.xy)/ear.zw;
    // Comb the short temple layer up and behind the helix. Loose outer
    // lengths can veil the ear, but must also stay outside its surface.
    float close=(1.-smoothstep(78.,101.,x))*smoothstep(40.,68.,x);
    float tuck=close*(1.-smoothstep(1.,2.1,abs(d.y)))*(1.-smoothstep(1.,1.85,abs(d.x)));
    float lift=smoothstep(-.26,.65,d.x);
    tuck*=1.-.75*smoothstep(.05,.57,along);
    p.y+=tuck*lift*max(0.,ear.z+4.-(p.y-ear.x))*.92;
    p.z+=tuck*(1.-lift*.81)*ear.w*.68*tanh(1.65*(d.y-.18));
    vec2 uv=(p.zy-vec2(${z0}.,${y0}.))/${step}.+.5;
    uv.y+=float(side)*${height}.;
    float shell=texture2D(earDepth,uv/vec2(${width}.,${height*2}.)).r*170.;
    float gap=shell-x;
    float push=.5*(gap+sqrt(gap*gap+16.));
    p.x+=sign(p.x)*smoothstep(12.,35.,x)*smoothstep(0.,30.,shell)*push;
    return p;
  }
`
