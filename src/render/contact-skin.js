import * as T from '/three/three.module.js'

// In rig units, before the grip solver bends the pads. Keeping the shade
// on the original vertices lets it travel with the fingers and wrist.
// Retain the original double-sided pads. In a reverse grip the local
// seam winding flips while the pad curls around the far edge of a prop.
function contactSurface(shader){
  shader.uniforms.skinWear??={value:0}
  shader.vertexShader='attribute vec4 handRest;varying vec4 handPoint;\n'+shader.vertexShader
    .replace('#include <begin_vertex>','#include <begin_vertex>\nhandPoint=handRest;')
  shader.fragmentShader='uniform float skinWear;varying vec4 handPoint;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
    #include <color_fragment>
    {
      vec3 q=handPoint.xyz;
      float grain=1.-smoothstep(.18,1.24,length(fwidth(q)));
      vec3 cell=fract(floor(q*4.9)*vec3(.1031,.1030,.0973));
      cell+=dot(cell,cell.yzx+33.33);
      float pore=fract((cell.x+cell.y)*cell.z)-.5;
      float flush=sin(q.x*.35+.7*sin(q.z*.51))*cos(.31*q.y+.9*sin(.27*q.x));
      float d=-q.y+.22*sin(.82*q.z)+.11*sin(1.7*q.x);
      float crease=0.;
      if(handPoint.w>0.){
        float distal=d-.71*handPoint.w-.023*q.z*q.z;
        float middle=d-.48*handPoint.w+.018*q.z*q.z;
        crease=exp(-abs(distal)*1.9)+exp(-abs(middle)*1.4)+.47*exp(-abs(middle-1.85)*2.);
        float flank=smoothstep(3.,6.5,abs(q.z))*smoothstep(1.,13.,handPoint.w-d);
        diffuseColor.rgb*=1.-vec3(.18,.27,.25)*flank;
      }else if(handPoint.w==0.){
        float tendon=smoothstep(6.,16.,abs(q.x))*smoothstep(1.,34.,d);
        diffuseColor.rgb*=1.+.068*cos((q.z+.06*q.y)*.45)*tendon;
        crease=.48*exp(-abs(d-34.+.012*q.z*q.z));
      }
      diffuseColor.rgb*=1.+vec3(.023,.035,.046)*flush*(1.+1.34*skinWear)+(.162+.119*skinWear)*pore*grain;
      diffuseColor.rgb*=1.-vec3(.25,.34,.36)*crease*(.57+.43*grain)*(.81+.72*skinWear);
    }`)
}
const neckTones={gu:0xa86f56,dad:0xae735a,mom:0xb77e64}
function tone(node,skin,base,grade,length=0){
  const geom=node.geometry,p=geom.attributes.position
  const rgb=new Float32Array(3*p.count)
  const rest=new T.BufferAttribute(new Float32Array(4*p.count),4)
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
    rest.setXYZW(i,x,y,z,length)
    const [light,warm]=grade(x,y,z)
    const value=light*(1+.021*Math.sin(.54*x+.33*y)*Math.cos(.26*z-.25*y))
    rgb[3*i]=base.r*value*(1+warm*.11)
    rgb[3*i+1]=base.g*value*(1-warm*.09)
    rgb[3*i+2]=base.b*value*(1-warm*.03)
  }
  geom.setAttribute('color',new T.BufferAttribute(rgb,3))
  geom.setAttribute('handRest',rest)
  node.material=skin
}

export function contactSkin(id,{cuff,palm,thenar,lower,digits}){
  const base=neckTones[id]?new T.Color(neckTones[id]):palm.material.color
  // Each person has a private uniform. The two palms still share one
  // program, including when the delayed high-detail hands are unavailable.
  const skin=new T.MeshStandardMaterial({vertexColors:true,roughness:.61,side:T.DoubleSide})
  skin.onBeforeCompile=contactSurface
  for(const part of cuff)if(part!==lower&&!part.geometry.attributes.tailoring)
    tone(part,skin,base,(x,y)=>[1-.43*T.MathUtils.smoothstep(y,-193,-168),.12],-1)
  tone(palm,skin,base,(x,y,z)=>[.89+.11*T.MathUtils.smoothstep(y,-55,-22),.19+.35*Math.abs(z)/33])
  tone(thenar,skin,base,(x,y)=>[.78+.24*T.MathUtils.smoothstep(-y,2,29),.5],46)
  for(const {pad,length} of digits){
    tone(pad,skin,base,(_,y)=>{
      const u=-y/length
      const joint=Math.exp(-((u-.55)**2)*140)
      return [.88+.16*T.MathUtils.smoothstep(u,-.06,.41)-.06*joint,.28+.42*joint+.32*u]
    },length)
  }
}
