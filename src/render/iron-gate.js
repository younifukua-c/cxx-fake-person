// The two iron leaves turn around fixed posts. The road behind them is
// revealed only while the admitted guest is passing through the opening.
export function ironGate(c,land){
  const arch=new Path2D('M1277 690L1277 508L1292 490L1300 471L1313 455L1327 436L1343 413L1353 396L1360 368L1391 388L1425 391L1438 380L1438 606Z')
  const post=new Path2D('M1188 445L1241 430L1276 453L1279 704L1228 730L1194 692Z')
  let angle=0,previous=0
  function leaf(x,y,side){
    c.save()
    c.translate(x,y)
    const co=Math.cos(angle),sn=Math.sin(angle)
    c.transform(side*co-.57*sn,-.51*side*co-.46*sn,0,1,0,0)
    c.strokeStyle='#1b1511';c.lineWidth=5
    c.beginPath()
    for(let i=0;i<=8;i++){
      const z=10*i
      c.moveTo(z,0);c.lineTo(z,-204-31*Math.sin(i*.2))
    }
    for(const k of [-8,-32,-105,-186]){
      c.moveTo(0,k);c.lineTo(80,k)
    }
    c.stroke();c.translate(1,-1);c.lineWidth=1.1;c.strokeStyle='#aa8562';c.stroke()
    c.restore()
  }
  function open(guest,t){
    const dt=Math.min(.18,Math.max(0,t-previous));previous=t
    const target=guest?.arriving==='gate'?1.43:0
    angle+=Math.sign(target-angle)*Math.min(Math.abs(target-angle),dt*4.5)
    if(angle<.005)return
    c.save()
    c.clip(arch)
    c.drawImage(land,820,304,204,337,1252,361,204,337)
    const lit=c.createRadialGradient(1281,547,10,1281,547,180)
    lit.addColorStop(0,'#ffb24f40');lit.addColorStop(1,'#1a141244')
    c.fillStyle=lit;c.fillRect(1252,361,204,337)
    c.restore()
    leaf(1438,602,-1);leaf(1277,685,1)
  }
  function foreground(){
    c.save()
    c.clip(post)
    c.drawImage(land,0,0)
    c.restore()
  }
  return {open,foreground}
}
