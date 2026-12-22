import * as T from '/three/three.module.js'
import {mesh,topology} from './sculpt.js'

// This surface exists only on the guest's inspection rig. The room shares
// the same tailoring guide but keeps its own inexpensive cloth material.
export function rainShell(root,tunic){
  const original=tunic.material
  tunic.material=original.clone()
  tunic.material.onBeforeCompile=original.onBeforeCompile
  const fabrics=new Set()
  root.traverse(part=>{
    if(part.geometry?.attributes.tailoring)fabrics.add(part.material)
  })
  for(const mat of fabrics){
    const compose=mat.onBeforeCompile
    const body=mat===tunic.material
    mat.customProgramCacheKey=()=>body?'ranger-jacket':'ranger-cloth'
    mat.onBeforeCompile=shader=>{
      compose(shader)
      shader.vertexShader='varying vec3 coatPoint;\n'+shader.vertexShader
        .replace('#include <begin_vertex>','#include <begin_vertex>\ncoatPoint=position;')
      shader.fragmentShader='varying vec3 coatPoint;\n'+shader.fragmentShader
        .replace('#include <color_fragment>',`
          #include <color_fragment>
          // Remove spill from the chroma matte at the outer trouser seam.
          float fringe=smoothstep(.008,.043,min(diffuseColor.r,diffuseColor.b)-diffuseColor.g);
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.073,.056,.034),fringe);
          vec2 clothUV=vec2(coatPoint.x+.59*coatPoint.z,coatPoint.y);
          vec2 square=clothUV/vec2(6.,7.);
          vec2 tile=floor(square);
          vec2 salt=fract(sin(vec2(dot(tile,vec2(43.,91.7)),dot(tile,vec2(24.4,9.7))))*7234.);
          vec2 beadUV=fract(square)-(.18+.64*salt);
          float beadRadius=.045+.087*salt.y;
          float bead=(1.-smoothstep(beadRadius*.65,beadRadius,length(beadUV)))*step(.57,salt.x);
          float thread=cos(5.4*clothUV.x+2.*clothUV.y)*cos(6.1*clothUV.y);
          float detail=1.-smoothstep(.36,1.6,length(fwidth(clothUV)));
          float fiber=fract(sin(dot(floor(coatPoint*2.7),vec3(4.7,2.45,61.2)))*3174.);
          diffuseColor.rgb*=.78+.16*fiber+detail*(.067*thread-.46*bead);
          ${body?`
          float v=coatPoint.y-abs(coatPoint.x)*1.14;
          float knit=smoothstep(287.,299.,v)*(1.-smoothstep(325.,339.,coatPoint.y))*smoothstep(17.,37.,coatPoint.z);
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.042,.039,.036)*(.7+.26*thread+.57*fiber),knit);
          `:''}
          float glint=1.-smoothstep(.01,.045,length(beadUV-vec2(.018,.033)));
          diffuseColor.rgb+=detail*glint*bead*vec3(.53,.63,.68);
        `)
        .replace('#include <normal_fragment_maps>',`
          #include <normal_fragment_maps>
          normal=normalize(normal+vec3(beadUV*bead*4.,0.)+.046*(fiber-.5));
        `)
    }
  }
}

// The two lapels turn into a single shearling roll under the hairline.
// Their nap is attached to the garment and comes off with it.
export function shearling(parent,amber){
  const points=[],indices=[],colors=[],curl=[],shading=[]
  const cross=44,steps=157
  const profile=amber?[
    [74,318,83,7],[75,339,71,14],[73,354,58,16],[70,369,42,15],
    [67,380,20,16],[63,387,-6,17],[54,391,-45,16],[26,395,-68,15]
  ]:[
    [85,299,95,7],[82,310,89,24],[75,338,75,27],[69,353,55,22],
    [65,380,29,18],[59,390,-5,17],[47,395,-45,16],[22,396,-68,15]
  ]
  const ridge=[...profile.map(([x,...p])=>[-x,...p]),[0,396,-71,15],...profile.slice().reverse()]
  const curve=new T.CatmullRomCurve3(ridge.map(([x,y,z])=>new T.Vector3(x,y,z)))
  const frames=curve.computeFrenetFrames(steps,false)
  const fiber=new T.Color(amber?0x957c61:0xa98f6d)
  for(let j=0;j<=steps;j++){
    const f=j/steps,c=curve.getPointAt(f)
    const size=amber?14+3*Math.sin(f*Math.PI):14+5*Math.exp(-(((Math.min(f,1-f)-.104)/.092)**2))
    const width=size*Math.min(1,.18+Math.min(f,1-f)*46)
    for(let k=0;k<cross;k++){
      const angle=2*Math.PI*k/cross
      const n=frames.normals[j].clone().multiplyScalar(Math.cos(angle))
        .addScaledVector(frames.binormals[j],Math.sin(angle))
      const salt=Math.sin(43.8*k+32.11*j)*13914.1
      const moss=salt-Math.floor(salt)
      const v=c.clone().addScaledVector(n,width+moss*2.9)
      points.push(...v.toArray())
      const light=.28+moss*.71+.16*n.y+.12*Math.sin(k*.5)
      const color=fiber.clone().multiplyScalar(light)
      colors.push(...color.toArray())
      const i=j*cross+k,l=j*cross+(k+1)%cross
      if(j)indices.push(i-cross,l-cross,i,l-cross,l,i)
      for(let t=0;t<5;t++){
        const offset=Math.sin(t*57+j*7+k)*2.1
        const a=v.clone().addScaledVector(frames.tangents[j],offset)
        const b=a.clone().addScaledVector(n,.8+moss*1.9).addScaledVector(frames.tangents[j],Math.sin(j*8+t*13+k)*2)
        curl.push(...a.toArray(),...b.toArray())
        const dim=color.clone().multiplyScalar(.38+.27*n.y)
        shading.push(...dim.toArray(),...color.clone().multiplyScalar(.8+.17*n.x).toArray())
      }
    }
  }
  const geo=topology(points,indices)
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  mesh(parent,geo,new T.MeshStandardMaterial({roughness:.96,vertexColors:true,side:T.DoubleSide}))
  const strands=new T.BufferGeometry()
  strands.setAttribute('position',new T.Float32BufferAttribute(curl,3))
  strands.setAttribute('color',new T.Float32BufferAttribute(shading,3))
  const fur=new T.LineSegments(strands,new T.LineBasicMaterial({vertexColors:true,transparent:true,opacity:.58,depthWrite:false}))
  fur.raycast=()=>{}
  parent.add(fur)
}
