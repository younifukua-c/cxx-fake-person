import * as T from '/three/three.module.js'

// Front, side and back centre lines on the orthographic sheets, followed by
// calibrated portrait coordinates. Measurements use a 1254-unit reference.
export const fits={
  lin:{centres:[231,613,1024],height:1.68,face:[819,213,2.06,2.39],cuff:604,hem:582},
  gu:{centres:[228,615,1021],height:1.82,face:[830,194,2.08,2.39],cuff:623,hem:622},
  lu:{centres:[237,603,1020],height:1.76,face:[855,226,2.11,2.30],cuff:625,hem:644},
  sweater:{centres:[244,623,1010],cuff:613,hem:549},
}
const clamp=T.MathUtils.clamp
const cache=new Map()
export function sheet(id){
  if(cache.has(id))return cache.get(id)
  const img=new Image()
  const texture=new T.Texture()
  texture.colorSpace=T.SRGBColorSpace
  // Extend each UV island out to its boundary, so skin and clothing don't pick
  // up the sheet's chroma background when the renderer selects a smaller mip.
  img.onload=()=>{
    let source=img
    if(!fits[id]?.face || id.includes('-turn')){
      const c=document.createElement('canvas')
      c.width=c.height=1254
      const ctx=c.getContext('2d')
      ctx.drawImage(img,0,0,c.width,c.height)
      const garment=id.endsWith('-clothes')||id==='mom-turn'
      const data=ctx.getImageData(0,0,c.width,c.height),p=data.data
      for(let y=0;y<1254;y++){
        for(const [start,end] of [[0,450],[450,800],[800,1254]]){
          let last=-1
          for(let x=start;x<=end;x++){
            const index=(y*1254+x)*4
            if(x<end && (garment ? Math.min(p[index],p[index+2])-p[index+1]>47 : Math.min(p[index],p[index+2])-p[index+1]>7 || (p[index]>p[index+1]*1.4 && p[index+2]>p[index+1]*1.12)))continue
            const next=x===end?last:x
            for(let i=last<0?start:last+1;i<x;i++){
              const from=(y*1254+(last<0||i-last>x-i&&x!==end?next:last))*4
              const to=(y*1254+i)*4
              for(let k=0;k<3;k++)p[to+k]=p[from+k]||0
            }
            last=x
          }
        }
      }
      ctx.putImageData(data,0,0)
      source=c
    }
    texture.image=source
    texture.needsUpdate=true
  }
  texture.userData.source=img
  img.src='/art/'+id+'.webp'
  cache.set(id,texture)
  return texture
}

export function skin(atlas,portrait){
  return new T.ShaderMaterial({
    uniforms:{atlas:{value:atlas},portrait:{value:portrait},anim:{value:new T.Vector3()}},
    side:T.DoubleSide,
    vertexShader:`
      attribute vec4 projectUV;
      attribute vec3 contour;
      attribute vec3 expression;
      uniform vec3 anim;
      varying vec4 views;
      varying vec3 direction;
      varying vec2 picture;
      varying float lighting;
      void main(){
        views=projectUV;
        picture=uv;
        direction=contour;
        vec3 p=position;
        p.y-=expression.x*anim.x+expression.y*anim.y;
        p.x+=expression.z*anim.z;
        vec3 n=normalize(normalMatrix*vec3(contour.x,0.,contour.y));
        lighting=.76+.34*max(0.,n.z)+.06*n.x;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
    fragmentShader:`
      uniform sampler2D atlas,portrait;
      varying vec4 views;
      varying vec3 direction;
      varying vec2 picture;
      varying float lighting;
      void main(){
        vec3 front=texture2D(atlas,vec2(views.x,views.w)).rgb;
        vec3 back=texture2D(atlas,vec2(views.z,views.w)).rgb;
        vec3 flank=texture2D(atlas,vec2(views.y,views.w)).rgb;
        vec3 face=texture2D(portrait,picture).rgb;
        front=mix(front,face,direction.z);
        vec3 c=mix(flank,direction.y>0.?front:back,smoothstep(.26,.71,abs(direction.y)));
        c.rb-=max(0.,min(c.r,c.b)-c.g)*.83;
        float rim=pow(1.-abs(direction.y),4.);
        gl_FragColor=vec4(c*lighting*vec3(.91,.97,1.04)+vec3(.004,.009,.014)*rim,1.);
        #include <colorspace_fragment>
      }`
  })
}
const gaussian=(x,y,w,h)=>Math.exp(-x*x/(w*w)-y*y/(h*h))

// Closed cross sections [height from crown, lateral centre, half width,
// anterior depth, posterior depth]. Each rigid part has its own pivot.
export function surface(rings,origin,fit,material,label,face=false) {
  const [front,side,back]=fit.centres
  const points=[],angles=[],projection=[],portrait=[],motion=[],indices=[]
  const N=fit.mini?20:face?112:40
  let row=0
  for(let j=1;j<rings.length;j++){
    const a=rings[j-1],b=rings[j]
    const count=Math.ceil((b[0]-a[0])/(fit.mini?20:face?1:7))
    for(let k=j===1?0:1;k<=count;k++,row++){
      const [y,cx,r,f,h]=a.map((v,i)=>T.MathUtils.lerp(v,b[i],k/count))
      for(let i=0;i<N;i++){
        const angle=i*2*Math.PI/N,s=Math.sin(angle),c=Math.cos(angle)
        const fold=['sleeve','coat','leg'].includes(label) ?
          (1.6*Math.sin(y*.1+Math.sin(angle*4)*1.9)+.98*Math.sin(y*.23+angle*3))*Math.min(r/24,1):0
        const x=cx+(r+fold)*s
        let z=(f+h)/2+(f-h)*c/2,lid=0,lip=0,eye=0,hi=0,px=0,py=0
        if(face){
          const [ox,oy,sx,sy]=fit.face
          const cheek=clamp((y-103)/40,0,1)*clamp((Math.abs(x)-24)/25,0,1)
          px=(ox+sx*x*(1-.23*cheek))/1672;py=1-(oy+(y-103)*sy)/941
          const faith=clamp((c-.03)/.43,0,1)
          hi=faith*clamp((y-17)/22,0,1)*clamp((188-y)/19,0,1)
          const dx=Math.abs(x)-23,tilt=fit===fits.lin?-.11:.05,dy=y-103-x*tilt
          const radius=Math.sqrt(Math.max(0,1-(dx/10)**2))
          z+=faith*(9*gaussian(x,y-119,8,20)+9*gaussian(x,y-130,10,7)
            -5*gaussian(dx,dy,14,8)+6*gaussian(dx,dy+10,17,5)
            +4*gaussian(dx-4,y-124,17,10)+5*gaussian(x,y-151,18,9))
          lid=faith*radius*(1.7-clamp(dy,-3.7,3.7)*.92)*clamp((9-Math.abs(dy))/4,0,1)
          lip=faith*clamp((y-148)/2.3,0,1)*gaussian(x,Math.max(0,y-155),18,14)
          eye=faith*gaussian(dx,dy,6,4)
        }
        z+=fold*c
        points.push(x-origin[0],origin[1]-y,z-origin[2])
        angles.push(s,c,hi)
        const edge=fit.mini?.94:label==='sleeve'? .93 : face?.76:1
        const flank=label==='sleeve'?side-z*.74+15:side-z
        if(fit.project){
          const [u,v,w]=fit.project(label,x,y,z,cx)
          projection.push(u/1254,v/1254,w/1254,1-y/1254)
        }else projection.push((front+x*edge)/1254,flank/1254,(back-x*edge)/1254,1-y/1254)
        portrait.push(px,py)
        motion.push(lid,lip,eye)
        if(row){
          const cur=row*N+i,next=row*N+(i+1)%N
          indices.push(cur-N,cur,next,next,next-N,cur-N)
        }
      }
    }
  }
  const geo=new T.BufferGeometry()
  for(const [attr,values,w] of [['position',points,3],['projectUV',projection,4],['uv',portrait,2],['contour',angles,3],['expression',motion,3]])
    geo.setAttribute(attr,new T.Float32BufferAttribute(values,w))
  geo.setIndex(indices)
  const part=new T.Mesh(geo,material)
  part.position.set(origin[0],1230-origin[1],origin[2])
  part.userData.zone=label
  return part
}
