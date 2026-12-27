import * as T from '/three/three.module.js'
import {mesh} from './sculpt.js'

// Pattern coordinates are arc length around the torso, height and relief,
// in rig units. Bind each fitting to one of the two triangles of a cell.
// This also follows a compressed lap, where height stops being monotonic.
export const radius=128

// On a cold entry the three channels can arrive in different frames.
// Keep the dye, vertex shading and geometric normals until each is ready.
export function scanPreview(shader,albedo){
  shader.fragmentShader=shader.fragmentShader
    .replace('#include <map_fragment>',`
      vec4 dyed=diffuseColor;
      #include <map_fragment>
      if(textureSize(map,0).x<=1) diffuseColor=dyed*vec4(${albedo},1.);
    `)
    .replace('#include <roughnessmap_fragment>',`
      #include <roughnessmap_fragment>
      if(textureSize(roughnessMap,0).x<=1) roughnessFactor=.82;
    `)
    .replace('#include <normal_fragment_maps>',`
      vec3 sewnNormal=normal;
      #include <normal_fragment_maps>
      if(textureSize(normalMap,0).x<=1) normal=sewnNormal;
    `)
}

export function tailoring(parent,columns){
  const p=parent.geometry.attributes.position
  const bins=new Map(),rows=p.count/columns
  const opening=[0,0]
  const height=Array.from({length:rows},(_,i)=>p.getY(i*columns))
  const hem=height[0],top=height.at(-1)
  function grid(mat,n,m,sample,front=0){
    if(!bins.has(mat))bins.set(mat,{index:[],weights:[],uv:[],shade:[],sides:[]})
    const {index,weights,uv,shade,sides}=bins.get(mat)
    for(let j=0;j<=m;j++)for(let i=0;i<=n;i++){
      const [x,y,lift,light=1,travel=0,rise=0]=sample(i/n,j/m)
      const angle=x/radius,around=columns*(1+angle/(2*Math.PI))
      const col=Math.floor(around)%columns,u=around%1
      let r=0
      while(r<rows-2&&height[r+1]<y)r++
      const v=T.MathUtils.clamp((y-height[r])/Math.max(.001,height[r+1]-height[r]),0,1)
      const a=r*columns+col,b=r*columns+(col+1)%columns
      const k=uv.length/2
      // Same diagonal as sculpt.form and tailorShell.
      if(u+v<=1)weights.push(a,b,a+columns,1-u-v,u,v)
      else weights.push(b,a+columns,b+columns,1-v,1-u,u+v-1)
      weights.push(lift*Math.sin(angle),lift*Math.cos(angle),travel,rise)
      sides.push(front)
      uv.push(x/360,y/360)
      shade.push(light,light,light)
      if(i&&j)index.push(k-n-2,k-n-1,k,k-n-2,k,k-1)
    }
  }
  // A round welt or a metal rod swept through pattern space.
  function cord(mat,path,width,segments=8,sides=6){
    const curve=new T.CatmullRomCurve3(path.map(a=>new T.Vector3(...a)))
    const {normals,binormals}=curve.computeFrenetFrames(segments,false)
    const centers=curve.getSpacedPoints(segments)
    grid(mat,sides,segments,(u,v)=>{
      const k=Math.round(v*segments),a=u*Math.PI*2
      return centers[k].clone().addScaledVector(normals[k],width*Math.cos(a))
        .addScaledVector(binormals[k],width*Math.sin(a)).toArray()
    })
  }
  function stitch(mat,length,path){
    const count=Math.max(1,Math.round(length/3.2))
    for(let i=0;i<count;i++){
      const a=path((i+.08)/count),b=path((i+.86)/count)
      const dx=b[0]-a[0],dy=b[1]-a[1],scale=.27/Math.hypot(dx,dy)
      grid(mat,2,2,(u,v)=>{
        const t=2*v-1,w=scale*(u===.5?1:.66)
        return [T.MathUtils.lerp(a[0],b[0],u)-dy*t*w,T.MathUtils.lerp(a[1],b[1],u)+dx*t*w,
          T.MathUtils.lerp(a[2],b[2],u)+(1-t*t)*.24,1,T.MathUtils.lerp(a[4]??0,b[4]??0,u),
          T.MathUtils.lerp(a[5]??0,b[5]??0,u)]
      })
    }
  }
  function finish(label,contact){
    const bound=[]
    for(const [material,{index,weights,uv,shade,sides}] of bins){
      const geo=new T.BufferGeometry()
      const position=new T.BufferAttribute(new Float32Array(shade.length),3)
      geo.setAttribute('position',position)
      geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
      geo.setAttribute('color',new T.Float32BufferAttribute(shade,3))
      if(sides.some(Boolean))geo.setAttribute('frontSide',new T.Int8BufferAttribute(sides,1))
      geo.setIndex(index)
      const piece=mesh(parent,geo,material)
      piece.name=label+'-'+material.name
      bound.push({geo,material,position,weights:new Float32Array(weights)})
    }
    bins.clear()
    let version=-1
    function fit(){
      if(version===p.version)return
      version=p.version
      const q=p.array
      contact?.sample()
      for(const {geo,material,position,weights:w} of bound){
        const dst=position.array
        for(let k=0,j=0;k<w.length;k+=10,j+=3){
          const a=3*w[k],b=3*w[k+1],c=3*w[k+2],u=w[k+3],v=w[k+4],t=w[k+5]
          const d=w[k+8]*opening[+(w[k+6]>0)]
          dst[j]=q[a]*u+q[b]*v+q[c]*t+w[k+6]+Math.sign(w[k+6])*d*.52
          dst[j+1]=q[a+1]*u+q[b+1]*v+q[c+1]*t+d*.28+w[k+9]
          dst[j+2]=q[a+2]*u+q[b+2]*v+q[c+2]*t+w[k+7]+d*.85
        }
        contact?.fit(material,position)
        position.needsUpdate=true
        geo.computeVertexNormals()
        geo.computeBoundingSphere()
      }
    }
    fit()
    parent.userData.fitTrim=fit
    parent.userData.liftFlap=(side,value)=>{
      if(opening[+(side>0)]===value)return
      opening[+(side>0)]=value
      version=-1
      fit()
    }
  }
  return {grid,cord,stitch,finish,hem,top}
}
