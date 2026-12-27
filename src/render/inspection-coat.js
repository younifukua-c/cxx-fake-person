import * as T from '/three/three.module.js'
import {mesh,topology} from './sculpt.js'

// Copy the fitted lower jacket panels, including their UVs. The top edge
// is free, while the sides and bottom remain stitched to the same rings.
export function hipPocket(coat,sign){
  if(coat.userData.liftFlap)return amount=>coat.userData.liftFlap(sign,amount)
  const source=coat.geometry
  const ring=32,columns=7,rows=5
  const copy=[],faces=[],offsets=[]
  for(let row=0;row<rows;row++){
    for(let col=0;col<columns;col++){
      const k=copy.length
      copy.push(row*ring+(ring+sign*(1+col))%ring)
      // The pocket opens on the front quarter. Stop short of the side
      // seam, even on a long coat where the bottom row reaches the thigh.
      const welt=T.MathUtils.smoothstep(col,0,2)*(1-T.MathUtils.smoothstep(col,3,6))
      offsets.push(welt*[0,.03,.11,.79,1][row])
      if(!row||!col)continue
      const a=k-columns-1,b=k-columns
      faces.push(a,b,k-1,b,k,k-1)
    }
  }
  if(sign<0)faces.reverse()
  const geo=new T.BufferGeometry()
  geo.setIndex(faces)
  for(const [name,attr] of Object.entries(source.attributes)){
    const dst=new T.BufferAttribute(new Float32Array(copy.length*attr.itemSize),attr.itemSize)
    copy.forEach((j,i)=>dst.copyAt(i,attr,j))
    geo.setAttribute(name,dst)
  }
  const fabric=coat.material.clone()
  fabric.onBeforeCompile=coat.material.onBeforeCompile
  fabric.customProgramCacheKey=()=>coat.material.customProgramCacheKey()
  fabric.polygonOffset=true;fabric.polygonOffsetFactor=-1;fabric.polygonOffsetUnits=-1
  const flap=mesh(coat,geo,fabric)
  const p=geo.attributes.position,rest=source.attributes.position
  flap.visible=false
  return amount=>{
    flap.visible=amount>0
    if(!flap.visible)return
    copy.forEach((j,i)=>{
      const x=rest.getX(j),y=rest.getY(j),z=rest.getZ(j)
      const a=(1+i%columns)*Math.PI*2/ring
      const d=offsets[i]*amount
      p.setXYZ(i,x+sign*15*Math.sin(a)*d,y-3*d,z+19*Math.cos(a)*d)
    })
    p.needsUpdate=true
    geo.computeVertexNormals()
    geo.computeBoundingSphere()
  }
}

// This surface exists only on the guest's inspection rig. The room shares
// the same tailoring guide but keeps its own inexpensive cloth material.
export function rainShell(root,tunic,amber){
  tunic.userData.trailShell=amber
  const original=tunic.material
  tunic.material=original.clone()
  tunic.material.onBeforeCompile=original.onBeforeCompile
  const fabrics=new Set()
  root.traverse(part=>{
    if(!part.geometry?.attributes.tailoring)return
    // The moving copy deforms in spine space. Keep the weave, droplets
    // and neckline in the original panel coordinates throughout the move.
    part.geometry.setAttribute('weavePoint',part.geometry.attributes.position)
    fabrics.add(part.material)
  })
  for(const mat of fabrics){
    const compose=mat.onBeforeCompile
    const body=mat===tunic.material
    mat.customProgramCacheKey=()=>(body?'ranger-jacket':'ranger-cloth')+(amber?'-amber':'')
    mat.onBeforeCompile=shader=>{
      compose(shader)
      shader.vertexShader='attribute vec3 weavePoint; varying vec3 coatPoint;\n'+shader.vertexShader
        .replace('#include <begin_vertex>','#include <begin_vertex>\ncoatPoint=weavePoint;')
      shader.fragmentShader='varying vec3 coatPoint;\n'+shader.fragmentShader
        .replace('#include <color_fragment>',`
          #include <color_fragment>
          // The raincoat's shoulder extends beyond the atlas silhouette.
          // Continue the orange weave across the contaminated edge.
          ${amber?`
          float shoulderEdge=smoothstep(.142,.38,diffuseColor.b/max(.01,diffuseColor.g+diffuseColor.r*.35))
            *smoothstep(.09,.33,diffuseColor.r)*smoothstep(.1,.7,diffuseColor.b/max(.01,diffuseColor.g))
            *smoothstep(.74,.79,vMapUv.y);
          vec3 weaveColor=texture2D(map,vec2(vMapUv.x,vMapUv.y-.046)).rgb;
          diffuseColor.rgb=mix(diffuseColor.rgb,weaveColor,shoulderEdge);
          `:''}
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
          // Continue the open placket around the base of the neck. The
          // original flat cut across the chest looked like a separate head.
          float cx=coatPoint.x,cy=coatPoint.y;
          float front=smoothstep(5.,40.,coatPoint.z);
          float seamLine=abs(cx+.049*(cy-330.))-.63*(cy-284.);
          float neckArea=smoothstep(312.,353.,cy)*(1.-smoothstep(65.,114.,abs(cx)));
          vec3 nap=vec3(.038,.039,.034)*(.77+.42*fiber+.09*thread);
          diffuseColor.rgb=mix(diffuseColor.rgb,nap,neckArea);
          float rim=cy-.009*cx*cx;
          float rib=cos(2.5*cx+.18*coatPoint.z);
          float welt=smoothstep(315.,317.,rim)*(1.-smoothstep(327.,329.,rim));
          vec3 jersey=nap*(.78+welt*(.3+.21*rib)-.22*smoothstep(327.,345.,rim));
          float flap=smoothstep(-1.,1.,seamLine)*(1.-smoothstep(9.,12.,seamLine));
          float hem=1.-smoothstep(.3,1.4,abs(seamLine-2.));
          vec3 binding=vec3(.078,.061,.046)*(.62+.37*fiber+.07*thread+.46*hem);
          diffuseColor.rgb=mix(diffuseColor.rgb,jersey,front*(1.-smoothstep(-1.,1.,seamLine)));
          diffuseColor.rgb=mix(diffuseColor.rgb,binding,front*flap*smoothstep(284.,301.,cy));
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
    [81,301,99],[78,309,94],[71,334,79],[68,351,62],
    [62,373,37],[57,385,-1],[46,389,-36],[22,390,-54]
  ]
  const ridge=[...profile.map(([x,...p])=>[-x,...p]),[0,390,amber?-71:-57],...profile.slice().reverse()]
  const curve=new T.CatmullRomCurve3(ridge.map(([x,y,z])=>new T.Vector3(x,y,z)))
  const frames=curve.computeFrenetFrames(steps,false)
  const fiber=new T.Color(amber?0x957c61:0x958165)
  for(let j=0;j<=steps;j++){
    const f=j/steps,c=curve.getPointAt(f)
    const end=Math.min(f,1-f),lapel=1-T.MathUtils.smoothstep(end,.066,.31)
    const size=amber?14+3*Math.sin(f*Math.PI):18+lapel*10
    const width=size*Math.min(1,.31+end*34)
    // Broad folded lapels turn into an upright roll at the nape.
    const across=new T.Vector3(1,0,0).lerp(new T.Vector3(0,1,0),T.MathUtils.smoothstep(f,.19,.41))
    const tangent=frames.tangents[j]
    across.addScaledVector(tangent,-across.dot(tangent)).normalize()
    const over=tangent.clone().cross(across).normalize()
    for(let k=0;k<cross;k++){
      const angle=2*Math.PI*k/cross
      const n=across.clone().multiplyScalar(Math.cos(angle)).addScaledVector(over,Math.sin(angle))
      const salt=Math.sin(43.8*k+32.11*j)*13914.1
      const moss=salt-Math.floor(salt)
      const nap=Math.sin(34.7*j+12.97*k)*.85+Math.cos(.96*j+.65*k)*.74
      const depth=width*(amber?.72:.85-.44*lapel)
      const v=c.clone().addScaledVector(across,Math.cos(angle)*width)
        .addScaledVector(over,Math.sin(angle)*depth).addScaledVector(n,moss*3.4+nap)
      points.push(...v.toArray())
      const light=.25+moss*.81+.14*n.y+.10*nap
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
  const wool=new T.MeshStandardMaterial({roughness:.96,vertexColors:true,side:T.DoubleSide})
  wool.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec3 fleece;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nfleece=position;')
    shader.fragmentShader='varying vec3 fleece;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec3 grain=floor(fleece*1.83);
      float loop=fract(sin(dot(grain,vec3(2.39,24.51,53.71)))*1565.4);
      diffuseColor.rgb*=.41+loop*1.03;
    `)
  }
  mesh(parent,geo,wool).userData.fleeceSection=cross
  const strands=new T.BufferGeometry()
  strands.setAttribute('position',new T.Float32BufferAttribute(curl,3))
  strands.setAttribute('color',new T.Float32BufferAttribute(shading,3))
  const fur=new T.LineSegments(strands,new T.LineBasicMaterial({vertexColors:true,transparent:true,opacity:.58,depthWrite:false}))
  // Hair and flyaway wool both blend without writing depth. Sorting by
  // bounding centres flips their order as the head nods. The opaque roll
  // still depth-tests every strand, while its fuzz resolves before hair.
  fur.renderOrder=-1
  fur.userData.fleeceSection=cross*10
  fur.raycast=()=>{}
  parent.add(fur)
}
