// Bake diffuse visibility into each fitted head offline. The Fibonacci
// directions are fixed and independent from the game's simulation.
export function ambient(vertices,indices){
  const size=768,n=vertices.length/3
  const depth=new Float32Array(size*size)
  const x=new Float32Array(n),y=new Float32Array(n),z=new Float32Array(n)
  const amount=new Float32Array(n),area=new Float32Array(n)
  const samples=112
  for(let s=0;s<samples;s++){
    const a=s*2.39996322972865,c=Math.cos(a),d=Math.sin(a)
    const v=2*(s+.5)/samples-1,h=Math.sqrt(1-v*v)
    for(let i=0;i<n;i++){
      const px=vertices[i*3]/100,py=vertices[i*3+1]/100-59,pz=vertices[i*3+2]/100
      const w=d*px+c*pz
      x[i]=size*.5+1.96*(c*px-d*pz)
      y[i]=size*.5+1.96*(h*py-v*w)
      z[i]=v*py+h*w
    }
    depth.fill(-1000)
    for(let k=0;k<indices.length;k+=3){
      const i=indices[k],j=indices[k+1],l=indices[k+2]
      const ax=x[i],ay=y[i],bx=x[j]-ax,by=y[j]-ay,cx=x[l]-ax,cy=y[l]-ay
      const cross=bx*cy-cx*by
      if(cross<=0)continue
      const minX=Math.max(0,Math.ceil(Math.min(ax,x[j],x[l]))),maxX=Math.min(size-1,Math.max(ax,x[j],x[l]))
      const minY=Math.max(0,Math.ceil(Math.min(ay,y[j],y[l]))),maxY=Math.min(size-1,Math.max(ay,y[j],y[l]))
      for(let sy=minY;sy<=maxY;sy++)for(let sx=minX;sx<=maxX;sx++){
        const u=((sx-ax)*cy-(sy-ay)*cx)/cross
        const w=(bx*(sy-ay)-by*(sx-ax))/cross
        if(u<0||w<0||u+w>1)continue
        const offset=sy*size+sx
        depth[offset]=Math.max(depth[offset],z[i]+u*(z[j]-z[i])+w*(z[l]-z[i]))
      }
    }
    for(let k=0;k<indices.length;k+=3){
      const i=indices[k],j=indices[k+1],l=indices[k+2]
      const cross=(x[j]-x[i])*(y[l]-y[i])-(x[l]-x[i])*(y[j]-y[i])
      if(cross<=0)continue
      for(let t=k;t<k+3;t++){
        const u=indices[t],difference=depth[Math.round(y[u])*size+Math.round(x[u])]-z[u]
        area[u]+=cross
        if(difference>1.04)amount[u]+=cross*Math.min(1,(difference-1.04)*.85)
      }
    }
  }
  const light=amount.map((a,i)=>1-a/Math.max(.01,area[i]))
  const weight=new Float32Array(n),blur=new Float32Array(n)
  for(let step=0;step<2;step++){
    weight.fill(0);blur.fill(0)
    for(let k=0;k<indices.length;k+=3){
      const mean=(light[indices[k]]+light[indices[k+1]]+light[indices[k+2]])/3
      for(let i=k;i<k+3;i++){blur[indices[i]]+=mean;weight[indices[i]]++}
    }
    light.forEach((v,i)=>{if(weight[i])light[i]=blur[i]/weight[i]})
  }
  return Buffer.from(light.map(v=>Math.round(255*v))).toString('base64')
}
