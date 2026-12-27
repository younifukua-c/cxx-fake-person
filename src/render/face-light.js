import * as T from '/three/three.module.js'

// Sample the fitted mesh before posing, never the portrait photograph.
// One rig unit per cell. The front-most triangle wins at a nostril or
// folded eyelid. The same rasteriser projects the scalp from either side.
const width=192,height=300,mid=96,baseline=120
const rays=[[1,0],[0,1],[-1,0],[0,-1],[1,1],[-1,1],[-1,-1],[1,-1]]
const steps=[3,5,7,10,14,19,25,32]
function depthField(p,index){
  const depths=new Float32Array(width*height)
  for(let i=0;i<index.count;i+=3){
    const a=index.getX(i),b=index.getX(i+1),c=index.getX(i+2)
    const z=p.getZ(a),dz=p.getZ(b)-z,ez=p.getZ(c)-z
    if(Math.max(z,z+dz,z+ez)<0)continue
    const x=p.getX(a)+mid,y=p.getY(a)+baseline
    const dx=p.getX(b)-p.getX(a),dy=p.getY(b)-p.getY(a)
    const ex=p.getX(c)-p.getX(a),ey=p.getY(c)-p.getY(a)
    const det=dx*ey-dy*ex
    if(Math.abs(det)<1e-6)continue
    const x0=Math.max(0,Math.ceil(x+Math.min(0,dx,ex))),x1=Math.min(width-1,x+Math.max(0,dx,ex))
    const y0=Math.max(0,Math.ceil(y+Math.min(0,dy,ey))),y1=Math.min(height-1,y+Math.max(0,dy,ey))
    for(let row=y0;row<=y1;row++)for(let col=x0;col<=x1;col++){
      const u=((col-x)*ey-(row-y)*ex)/det,v=((row-y)*dx-(col-x)*dy)/det
      if(u<-.001||v<-.001||u+v>1.001)continue
      const k=row*width+col
      depths[k]=Math.max(depths[k],z+u*dz+v*ez)
    }
  }
  return depths
}

// Return the outer skin coordinate at a temple. Keep the two sides
// independent on an asymmetric head. Interpolate rather than quantising
// every nearby strand to the same pixel on the part.
export function templeSurface({attributes:{position:p},index}){
  const fields=[-1,1].map(sign=>depthField({
    getX:i=>p.getZ(i)+21,getY:i=>p.getY(i)-61,getZ:i=>sign*p.getX(i)
  },index))
  return (x,y,z)=>{
    const a=fields[+(x>=0)],col=z+21+mid,row=y-61+baseline
    if(row<0||col<0||row>=height-1||col>=width-1)return 0
    const k=Math.floor(row)*width+Math.floor(col)
    const {lerp}=T.MathUtils
    return lerp(lerp(a[k],a[k+1],col%1),lerp(a[k+width],a[k+width+1],col%1),row%1)
  }
}

// Eight azimuths, packed into eight bytes per vertex. UV seam duplicates
// have the same geometry and receive exactly the same horizons. A slope
// bias keeps tiny triangles on the lit side from shadowing themselves.
export function faceHorizons(geometry){
  const p=geometry.attributes.position
  if(!geometry.index||geometry.hasAttribute('cardinalSlope'))return
  const field=depthField(p,geometry.index)
  const packed=[new Uint8Array(4*p.count),new Uint8Array(4*p.count)]
  for(let i=0;i<p.count;i++){
    const x=Math.round(p.getX(i))+mid,y=Math.round(p.getY(i))+baseline,z=p.getZ(i)
    if(z<0||x<10||x>=width-10||y<12||y>=height-12)continue
    const origin=y*width+x
    const base=Math.max(z,field[origin]-.7)+1.6
    const jaw=1-T.MathUtils.smoothstep(y-baseline,-24,10)
    const strength=T.MathUtils.smoothstep(z,26-25*jaw,62-34*jaw)
    for(let j=0;j<8;j++){
      const [dx,dy]=rays[j]
      let slope=0
      for(const t of steps){
        if(x+dx*t<0||x+dx*t>=width||y+dy*t<0||y+dy*t>=height)break
        slope=Math.max(slope,(field[origin+t*(width*dy+dx)]-base)/t)
      }
      // The nearest occluder above a throat can be a chin several
      // centimetres away. Fade that long horizon towards the collar.
      if(jaw&&dy>0)for(const t of [40,49,59,70,82]){
        if(x+dx*t<0||x+dx*t>=width||y+t>=height)break
        slope=Math.max(slope,(field[origin+t*(width+dx)]-base)/t*jaw*(98-t)/66)
      }
      packed[j>>2][4*i+(j&3)]=Math.round(255*strength*Math.min(1,slope*(j<4?.5:.35355)))
    }
  }
  geometry.setAttribute('cardinalSlope',new T.Uint8BufferAttribute(packed[0],4,true))
  geometry.setAttribute('diagonalSlope',new T.Uint8BufferAttribute(packed[1],4,true))
}

const varyings='varying vec4 faceAxes,faceDiagonals;\n'
const contact=`
  vec3 L=directLight.direction;
  vec3 localL=vec3(dot(L,normalize(normalMatrix[0])),dot(L,normalize(normalMatrix[1])),
    dot(L,normalize(normalMatrix[2])));
  vec2 along=abs(localL.xy);
  float lateral=length(along);
  float diagonal=min(along.x,along.y)/max(.001,max(along.x,along.y));
  vec2 axes=mix(faceAxes.zw,faceAxes.xy,step(vec2(0.),localL.xy));
  float across=along.x>along.y?axes.x:axes.y;
  vec2 corners=localL.y>0.?faceDiagonals.xy:faceDiagonals.wz;
  float slope=2.*mix(across,localL.x>0.?corners.x:corners.y,diagonal);
  float blocked=smoothstep(-.13,.28,slope*lateral-localL.z)*smoothstep(.025,.32,slope);
  vec3 visibility=vec3(1.)-blocked*vec3(.61,.73,.79);
  vec3 irradiance=dotNL*directLight.color*visibility;
`

// Keep Three's per-light colours, attenuation, shadow maps and GGX. A
// slightly wider red terminator scatters light through the thin dermis
// without adding a constant red glow in an unlit room.
const response=T.ShaderChunk.lights_physical_pars_fragment
  .replace('vec3 irradiance = dotNL * directLight.color;',contact)
  .replace('reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );',`
    vec3 wrap=vec3(.105,.047,.025);
    vec3 wrapped=max(vec3(0.),dot(geometryNormal,L)+wrap)/(1.+wrap);
    reflectedLight.directDiffuse+=directLight.color*wrapped*visibility*BRDF_Lambert(material.diffuseColor);
  `)

export function faceLight(shader){
  if(shader.vertexShader)shader.vertexShader='attribute vec4 cardinalSlope,diagonalSlope;\n'+varyings+shader.vertexShader
    .replace('#include <begin_vertex>','#include <begin_vertex>\nfaceAxes=cardinalSlope;faceDiagonals=diagonalSlope;')
  const matrix=shader.fragmentShader.includes('uniform mat3 normalMatrix;')?'':'uniform mat3 normalMatrix;\n'
  shader.fragmentShader=matrix+varyings+shader.fragmentShader
    .replace('#include <lights_physical_pars_fragment>',response)
    .replace('#include <lights_fragment_end>',`
      #include <lights_fragment_end>
      // Ambient sky favours the upper hemisphere. Use the mesh's broad
      // normal here, never the pore map. Submental planes and recesses
      // keep some reflected warmth from the floor even in full shade.
      float skyward=dot(nonPerturbedNormal,viewMatrix[1].xyz);
      float facingSky=smoothstep(-.86,.72,skyward);
      float roof=dot(faceDiagonals.xy,vec2(.24))+.52*faceAxes.y;
      float shelter=dot(faceAxes+faceDiagonals,vec4(.125));
      float occluded=min(.69,.96*shelter+.57*roof);
      reflectedLight.indirectDiffuse*=mix(vec3(.46,.40,.38),vec3(1.04),facingSky)*(1.-occluded);
      reflectedLight.indirectSpecular*=1.-occluded;
      reflectedLight.directDiffuse*=1.1;
    `)
}
