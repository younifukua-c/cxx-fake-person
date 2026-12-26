// Each blanket has its own geometry. Refit the cloth while somebody
// settles in or gets up. Static beds cost no vertex updates between uses.
export function fitCover(quilt,id,width){
  const pos=quilt.attributes.position,base=pos.array.slice()
  const smooth=x=>{const t=Math.min(1,Math.max(0,x));return t*t*(3-2*t)}
  let last=''
  return (time,state,people)=>{
    const sleepers=people.filter(p=>p.bed?.id===id)
    const steps=sleepers.map(p=>smooth(((p.bedPose??1)-.49)*2))
    const key=sleepers.map((p,i)=>p.bed.offset+'/'+p.height+'/'+steps[i].toFixed(2)).join()
    if(last===key)return
    last=key
    const footExtension=12*Math.max(0,...steps)
    for(let i=0;i<pos.count;i++){
      const x=base[i*3],y=base[i*3+1],z=base[i*3+2]
      let height=0,tuck=0
      for(const [j,p] of sleepers.entries()){
        const d=Math.abs(x-p.bed.offset)
        const shoulder=1-smooth((z-76)/61)
        // The coat hem and both hands rest at the hips. Follow their length
        // independently of the foot of the bed, including on the shared bed.
        const waist=1-smooth((Math.abs(z-p.height*.56)-16)/30)
        const profile=1-smooth((d-20-10*shoulder-6*waist)/27)
        const toe=smooth((z-p.height+33)/34)
        const drop=1-smooth((Math.abs(x)-width*.5+2)/15)
        const amount=steps[j]*profile*drop
        // Leave the head above the collar and drape down over both boots.
        const foot=smooth((z-p.height-3)/20)
        height=Math.max(height,amount*(37+8*shoulder+5*waist+14*toe-59*foot))
        tuck=Math.max(tuck,amount*16*(1-smooth((z-49)/73)))
      }
      pos.setXYZ(i,x,y+height,z+tuck+smooth((z-185)/46)*footExtension)
    }
    pos.needsUpdate=true
    quilt.computeVertexNormals()
    quilt.computeBoundingSphere()
  }
}
