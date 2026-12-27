import {closeStrands,strandShader} from './inspection-person-strands.js'
import {strandFrames} from './inspection-hair-motion.js'
import {BufferAttribute,ShaderMaterial} from '/three/three.module.js'
import {roomLights} from './portrait-lights.js'
import {templeSurface} from './face-light.js'

// The radial profile is least reliable near the temples. Seat the side
// sweeps on the actual fitted skull before the live ear and collar solve.
function fitTemples(geometry,guides){
  const surface=geometry.index&&templeSurface(geometry)
  const {position:p,lockPhase:phase}=guides.attributes
  // Preserve the daily ribbon centres. Only the near pass reads the fitted X.
  const fittedX=new Float32Array(p.count)
  const ease=(v,lo,hi)=>{const t=Math.max(0,Math.min(1,(v-lo)/(hi-lo)));return t*t*(3-2*t)}
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
    fittedX[i]=x
    const strength=ease(Math.abs(x),38,61)*ease(y,96,120)*(1-ease(z,22,65))
    if(!surface||strength<=0)continue
    const layer=-1+(4+3.4*phase.getY(i))*ease(phase.getX(i),0,.24)
    const push=surface(x,y,z)+layer-Math.abs(x)
    fittedX[i]=x+Math.sign(x)*strength*.5*(push+Math.sqrt(push*push+4))
  }
  guides.setAttribute('templeX',new BufferAttribute(fittedX,1))
}

// The short styles were sampled on a different cranium. Measure the
// restored occipital surface after fitting, in the guides' local frame.
// Rows sweep from nape to crown. Four samples run from midline to ear.
const rows=13,half=(rows-1)/2
function crownProfile(skull){
  const radius=new Float32Array(rows*4),weights=new Float32Array(radius.length)
  for(let i=0;i<skull.count;i++){
    const x=skull.getX(i),y=skull.getY(i)-102,z=skull.getZ(i)+12
    if(y-z<12||y< -55||z>47)continue
    const axis=Math.sqrt(y*y+z*z),r=Math.sqrt(axis*axis+x*x)
    const u=Math.abs(x)*4/r,v=half+half*(y+z)*Math.SQRT1_2/axis
    if(u>3.36||r<55)continue
    for(let j=Math.floor(v);j<=Math.min(rows-1,Math.ceil(v));j++){
      for(let k=Math.floor(u);k<=Math.min(3,Math.ceil(u));k++){
        const w=(1-Math.abs(u-k))*(1-Math.abs(v-j))
        radius[4*j+k]+=w*r
        weights[4*j+k]+=w
      }
    }
  }
  for(let i=0;i<radius.length;i++){
    if(weights[i]<.001)return null
    radius[i]/=weights[i]
  }
  return radius
}

// Keep the root just below skin, let the shaft emerge in uneven layers,
// and leave the original fringe, ear clearance and collar drape intact.
const crownFit=`
  uniform vec4 crownRadius[${rows}];
  vec3 liftCrown(vec3 point,float t,float seed){
    vec3 q=point-vec3(0.,102.,-12.);
    float r=max(length(q),.001);
    float u=abs(q.x)*4./r;
    float weight=(1.-smoothstep(2.22,3.1,u))*smoothstep(-48.,1.,q.y)*(1.-smoothstep(14.,48.,q.z));
    if(weight<.001)return point;
    float v=${half}.*(1.+.70710678*(q.y+q.z)/max(.001,length(q.yz)));
    int j=clamp(int(v),0,${rows-2}),k=min(int(u),2);
    vec4 row=mix(crownRadius[j],crownRadius[j+1],clamp(v-float(j),0.,1.));
    float radius=mix(row[k],row[k+1],min(1.,u-float(k)));
    float layer=-1.2+(3.5+5.2*seed+1.75*sin(3.6*t))*smoothstep(0.,.26,t);
    float d=radius+layer-r;
    return point+q*(.5*weight*(d+sqrt(d*d+8.))/r);
  }
`
export function fitObservationScalp(face,id,wet){
  const lines=face?.parent?.children.filter(o=>o.visible&&o.isLineSegments)
  const hair=lines?.find(o=>o.material.uniforms?.curve||o.material.uniforms?.hairWater)??
    lines?.find(o=>o.material.isLineBasicMaterial&&o.geometry.attributes.color)
  if(!hair||hair.material.uniforms?.hairWater)return
  // A local installation may lack the studio strand pack. The original
  // scan then supplies line geometry and no studio spring or ear uniforms.
  if(hair.material.isLineBasicMaterial){
    const frames=strandFrames(face.parent,face)
    hair.material.dispose()
    hair.material=new ShaderMaterial({
      uniforms:frames.uniforms,transparent:true,depthWrite:false,
      fragmentShader:`varying vec4 strand;
        void main(){
          gl_FragColor=strand;
          #include <colorspace_fragment>
        }`
    })
    hair.onBeforeRender=frames.update
    hair.frustumCulled=false
  }
  const mat=hair.material,profile=crownProfile(face.geometry.attributes.position)
  const guides=closeStrands(id)
  fitTemples(face.geometry,guides)
  hair.geometry.dispose()
  hair.geometry=guides
  // Far-side locks must not draw over a nearer part, especially silver
  // streaks crossing a dark temple. Fine tips still blend into the skin.
  mat.depthWrite=true
  mat.uniforms.hairWater=wet
  mat.uniforms.hairGrey={value:0}
  if(profile)mat.uniforms.crownRadius={value:profile}
  const fit=profile?crownFit:'vec3 liftCrown(vec3 p,float t,float seed){return p;}\n'
  mat.vertexShader=fit+strandShader
  roomLights(mat)
  mat.needsUpdate=true
}
