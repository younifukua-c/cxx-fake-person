import * as T from '/three/three.module.js'
import {mesh,topology} from './sculpt.js'

// The wearer already has a subdivided colour pass. The contact rigs
// need round fingertips and two knuckle transitions in the solver itself.
export function digitRows(l,i,s,subdivided){
  if(subdivided)return [[-l,3,3,0,-s*13],[-l+5,6.5,6.1,0,-s*10],
    [-l*.60,6,6,0,-s*3],[-l*.52,7,6.5,0,-s*2],[-13,6.5,6.5],[0,8,7.5],[7,8,7.2]]
  const r=[1,1.01,.98,.88,.84][i]
  const row=(y,w,d,c)=>[y,w*r,d*r,0,-s*c]
  return [row(-l,1.8,1.9,13),row(1-l,4,3.8,12.45),row(3-l,5.7,5.4,11.3),
    row(6-l,6.45,6,9.6),row(-l*.77,6.2,5.85,7.25),row(-l*.71,6.46,6.1,5.75),
    row(-l*.64,6.14,5.92,4),row(-l*.55,6.74,6.43,2.35),row(-l*.49,6.95,6.42,1.52),
    row(-13,6.5,6.32,.74),row(-6,7.2,6.83,.2),row(0,8,7.5,0),row(7,8,7.2,0)]
}

const finishes=new Map()
function finish(tone){
  if(finishes.has(tone))return finishes.get(tone)
  const material=new T.MeshStandardMaterial({color:tone,roughness:.46,side:T.DoubleSide})
  material.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec2 bedUV;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nbedUV=uv;')
    shader.fragmentShader='varying vec2 bedUV;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      {
        float edge=abs(bedUV.x), root=bedUV.y;
        float fold=max(smoothstep(.68,1.,edge),smoothstep(.81,1.,root));
        float tip=1.-smoothstep(.045,.115,root+.03*edge+.01*sin(10.*bedUV.x));
        float moon=smoothstep(.76,.83,root-.22*edge*edge);
        float ridge=sin(41.*bedUV.x+.38*root)*sin(82.*bedUV.x);
        diffuseColor.rgb*=1.-vec3(.25,.35,.32)*fold;
        diffuseColor.rgb*=1.+vec3(.10,.18,.20)*moon+.02*ridge;
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.78,.61,.48),.36*tip);
      }`).replace('#include <roughnessmap_fragment>',`
      #include <roughnessmap_fragment>
      {
        roughnessFactor+=.17*pow(abs(bedUV.x),3.)-.085*sin(3.14159*bedUV.y);
      }`)
  }
  finishes.set(tone,material)
  return material
}

// A rounded nail bed on the distal phalanx. Bind each point to a
// triangle of the pad, so it also follows asymmetric contact deformations.
export function nailBed(pad,sign,length,digit,tone,columns=10){
  const geo=pad.geometry,p=geo.attributes.position
  const bindings=[],uv=[],index=[],width=10,rows=8
  const thumb=digit===-1
  const span=thumb?12:Math.min(10.6,length*.215),radius=digit>2?.67:.74
  for(let j=0;j<=rows;j++)for(let i=0;i<=width;i++){
    const u=2*i/width-1,v=j/rows,k=bindings.length
    const side=u*radius*(.81+.19*Math.pow(Math.sin(v*Math.PI),.45))
    const arc=columns*((thumb?1:sign<0?.75:.25)+Math.asin(side)/(2*Math.PI))
    const a=Math.floor(arc),dx=arc-a
    const h=-length+2.55+span*v+u*u*(1.12-3.37*v)
    let ring=0
    while((ring+2)*columns<p.count&&p.getY((ring+1)*columns)<h)ring++
    const first=ring*columns,dy=(h-p.getY(first))/(p.getY(first+columns)-p.getY(first))
    const lift=.17+.56*(1-u*u)*(1-.76*v**4)-.18*(u**8+v**8)
    bindings.push({base:first+a%columns,next:first+(a+1)%columns,first,dx,dy,lift})
    uv.push(u,v)
    if(i&&j)index.push(k-width-2,k-width-1,k-1,k-width-1,k,k-1)
  }
  const shell=topology(new Float32Array(bindings.length*3),index)
  shell.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  const plate=mesh(thumb?pad:pad.parent,shell,finish(tone))
  const out=shell.attributes.position
  const pt=new T.Vector3(),axis=new T.Vector3(),tmp=new T.Vector3()
  function fit(){
    const curl=pad.morphTargetInfluences?.[0]||0
    const bent=geo.morphAttributes.position?.[0]
    function add(v,i,w){
      v.addScaledVector(tmp.fromBufferAttribute(p,i),w*(1-curl))
      if(curl)v.addScaledVector(tmp.fromBufferAttribute(bent,i),w*curl)
    }
    for(let k=0;k<bindings.length;k++){
      const {base,next,first,dx,dy,lift}=bindings[k]
      const split=Math.max(0,dx+dy-1)
      pt.set(0,0,0)
      add(pt,base,1-dx-dy+split)
      add(pt,next,dx-split)
      add(pt,base+columns,dy-split)
      add(pt,next+columns,split)
      axis.set(0,0,0)
      add(axis,first,(1-dy)*.5)
      add(axis,first+columns/2,(1-dy)*.5)
      add(axis,first+columns,dy*.5)
      add(axis,first+columns*1.5,dy*.5)
      pt.addScaledVector(axis.sub(pt).normalize(),-lift)
      out.setXYZ(k,pt.x,pt.y,pt.z)
    }
    out.needsUpdate=true
    shell.computeVertexNormals()
    shell.computeBoundingSphere()
  }
  pad.userData.fitNail=fit
  fit()
  return plate
}
