import * as T from '/three/three.module.js'
import {mesh,topology,oval} from './sculpt.js'

// Circumference stations, from the hem through the waist to the shoulder
// yoke. Positive Z faces the button placket. Keep the back of the hem over
// the trouser waistband, even when the wearer leans forward.
export const shirtRows=[
  [-82,139,115,-3],[-72,140,115,-3],[-45,140,114,-3],[-17,139,113,-3],
  [8,138,111,-3],[35,136,108,-3],[48,134,106,-3],[67,130,101,-3],
  [84,127,100,-2],[103,124,98,-2],[130,121,96,-2],[156,121,95,-1],
  [177,122,95],[192,123,96],[210,126,96],[229,129,97],[247,131,98],
  [266,134,98],[283,137,95],[300,141,90],[316,143,85],
  [328,139,79],[342,122,74],[353,103,69],[364,82,64],[376,63,56],[384,50,48]
]
const ease=T.MathUtils.smoothstep
const bell=x=>Math.exp(-x*x)

function chest(shirt){
  const {position:p,uv}=shirt.geometry.attributes
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i),u=Math.abs(x)
    const front=ease(z,8,55),back=1-ease(z,-57,-14)
    const pec=bell((u-56)/63)*bell((y-249)/76)
    const clavi=bell((y-317+.002*x*x)/16)*bell((u-54)/50)
    const blade=bell((u-69)/45)*bell((y-280)/69)
    const sternum=bell(x/18)*bell((y-297)/56)
    const underarm=ease(u,77,129)*bell((y-228)/68)
    const fold=bell((y-182-.003*x*x)/15)*bell((u-67)/43)
    const dip=ease(y,292,388)*front*(1-ease(u,4,64))
    // A woven shirt bridges the sternum and falls past the lower ribs.
    // Suppress the paired domes of a skin-tight fit under the pocket.
    const fall=bell((y-256)/86)
    const depth=front*(3*pec+2*clavi-1.8*sternum-1.5*fold-4*underarm-10*fall+4*bell((y-152)/65))
      +back*(6*bell(x/21)*bell((y-250)/97)-7*blade)
    const tail=1-ease(y,-25,76)
    // Round both front corners over the thighs. The standing pose can
    // put either foot forward without pushing a knee through the hem.
    const drape=tail*(12*front-7*back)*bell((u-88)/35)
    p.setXYZ(i,x*(1-.052*underarm-.031*tail),y-dip*28+tail*ease(u,90,138)*10,z+depth-13*dip+drape)
    // Cloth falls from each collarbone and gathers at the armpit.
    uv.setXY(i,(x+.07*z+Math.sign(x)*(4*pec-5*underarm))/183,
      (y-1.5*pec+2*fold+5*Math.sin(.096*y+.038*u)*underarm+3*blade)/183)
  }
  shirt.geometry.computeVertexNormals()
}

// Bind every fitting to a specific triangle. Edits to girth, posture or
// shoulder width move the pocket, collar points and buttons with the cloth.
function tailor(geometry){
  const p=geometry.attributes.position,idx=geometry.index.array
  const a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3()
  return (x,y,offset)=>{
    const q=new T.Vector3(x,y,0),w=new T.Vector3()
    for(let i=0;i<idx.length;i+=3){
      const j=idx[i],k=idx[i+1],l=idx[i+2]
      if(p.getZ(j)<10||p.getZ(k)<10||p.getZ(l)<10)continue
      a.fromBufferAttribute(p,j).setZ(0)
      b.fromBufferAttribute(p,k).setZ(0)
      c.fromBufferAttribute(p,l).setZ(0)
      if(!T.Triangle.getBarycoord(q,a,b,c,w)||Math.min(w.x,w.y,w.z)<-.00001)continue
      return point=>{
        point.fromBufferAttribute(p,j).multiplyScalar(w.x)
          .addScaledVector(b.fromBufferAttribute(p,k),w.y)
          .addScaledVector(c.fromBufferAttribute(p,l),w.z)
        point.z+=offset
        return point
      }
    }
    throw Error('Shirt anchor outside the front panel: '+x+', '+y)
  }
}

export function shirtFront(shirt){
  chest(shirt)
  const pin=tailor(shirt.geometry),stitches=[]
  function panel(rows,bias){
    const anchors=[],indices=[],uv=[],columns=9
    for(const [left,right,y,tilt,lift] of rows){
      for(let i=0;i<columns;i++){
        const t=i/(columns-1),x=T.MathUtils.lerp(left,right,t),h=y+t*tilt
        anchors.push(pin(x,h,lift+Math.sin(t*Math.PI)*.65))
        uv.push((x+bias*h)/198,(h-bias*x)/198)
        const n=anchors.length-1
        if(n>=columns&&i)indices.push(n-columns-1,n-columns,n,n-columns-1,n,n-1)
      }
    }
    // Fold the entire fabric edge back into the shirt. At grazing angles
    // a detached single-sided patch leaves a strip of daylight.
    const rim=[],last=(rows.length-1)*columns
    for(let i=0;i<columns-1;i++)rim.push(i)
    for(let i=columns-1;i<last;i+=columns)rim.push(i)
    for(let i=columns-1;i>0;i--)rim.push(last+i)
    for(let i=last;i>0;i-=columns)rim.push(i)
    const edge=anchors.length
    for(const [i,k] of rim.entries()){
      const next=(i+1)%rim.length
      const lift=rows[Math.floor(k/columns)][4]+Math.sin(k%columns*Math.PI/(columns-1))*.65
      anchors.push(point=>{anchors[k](point);point.z-=lift+1})
      uv.push(uv[2*k],uv[2*k+1]-.012)
      indices.push(k,edge+i,edge+next,k,edge+next,rim[next])
    }
    if(rows[0][0]>rows[0][1])indices.reverse()
    const geo=topology(new Float32Array(anchors.length*3),indices)
    geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
    mesh(shirt,geo,shirt.material)
    const point=new T.Vector3(),pos=geo.attributes.position
    stitches.push(()=>{
      anchors.forEach((locate,i)=>{
        locate(point)
        pos.setXYZ(i,point.x,point.y,point.z)
      })
      pos.needsUpdate=true
      geo.computeVertexNormals()
      geo.computeBoundingSphere()
    })
  }
  for(const s of [-1,1]){
    panel([[46*s,51*s,289,1,7],[29*s,58*s,305,0,8],[15*s,64*s,319,5,7],
      [26*s,67*s,332,8,8],[38*s,64*s,345,5,8],[44*s,55*s,354,1,4]],s*.42)
  }
  panel([[-65,-51,178,0,1.6],[-87,-29,190,0,1.8],[-87,-29,211,0,2],
    [-87,-29,233,0,1.8],[-87,-29,255,0,1.5]],.46)
  panel([[-65,-51,231,0,4],[-89,-27,241,0,3.7],[-89,-27,255,0,3.4],[-89,-27,259,0,1.5]],.43)
  const hardware=new T.MeshStandardMaterial({color:0x98704b,roughness:.49,metalness:.35})
  function button(x,y,z){
    const locate=pin(x,y,z),stud=oval(shirt,hardware,0,0,0,5,5,1.9)
    stitches.push(()=>locate(stud.position))
  }
  for(let i=0;i<6;i++)button(0,32+49*i,1.7)
  button(-58,245,5.3)
  shirt.userData.fitButtons=()=>stitches.forEach(f=>f())
  shirt.material.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec3 placket;\n'+shader.vertexShader
      .replace('#include <begin_vertex>','#include <begin_vertex>\nplacket=position;')
    shader.fragmentShader='varying vec3 placket;\n'+shader.fragmentShader
      .replace('#include <color_fragment>',`
        #include <color_fragment>
        float panel=smoothstep(25.,60.,placket.z)*smoothstep(6.,15.,placket.y);
        float opening=max(0.,placket.y-283.)*.43;
        float seam=abs(placket.x)-opening-9.;
        float stitch=(1.-smoothstep(.24,.94,abs(seam+2.)))*smoothstep(.3,.8,cos(placket.y*1.42));
        float yoke=abs(placket.y-294.+.001*placket.x*placket.x);
        float rear=1.-smoothstep(-56.,-18.,placket.z);
        diffuseColor.rgb*=1.-rear*(.23*smoothstep(290.,297.,placket.y)+.66*exp(-.62*yoke*yoke));
        diffuseColor.rgb*=1.-panel*(.45*(1.-smoothstep(-1.,.5,seam))+.48*exp(-seam*seam));
        diffuseColor.rgb+=vec3(.093,.077,.057)*panel*stitch;
        float inlay=(1.-smoothstep(-1.,1.,seam+9.))*smoothstep(283.,292.,placket.y);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.022,.019,.017)*(.86+.11*cos(3.7*placket.x)),inlay*panel);
      `)
  }
}
