import {sites} from '../core/grounds.js'

// Keep the well in the courtyard when the indoor furniture pass is unavailable.
export function drawWell(c,life,modeled){
  const [x,y]=sites.well.iconAt
  c.save()
  c.translate(x,y+72)
  const light=c.createRadialGradient(0,-40,5,0,-40,127)
  light.addColorStop(0,'#ffcb7355');light.addColorStop(1,'#ffb95900')
  c.fillStyle=light;c.fillRect(-130,-170,260,260)
  if(modeled){c.restore();return}
  function oval(x,y,a,b,color){
    c.fillStyle=color;c.beginPath();c.ellipse(x,y,a,b,0,0,Math.PI*2);c.fill()
  }
  oval(2,3,66,25,'#110d08a0')
  for(let row=0;row<=4;row++){
    const y=-row*11
    oval(0,y,53,22,'#28231e')
    oval(0,y-1,52,21,row%2?'#645343':'#766352')
    c.fillStyle='#362a20'
    for(let i=-2;i<=2;i++){
      const a=i*.57+(row%2)*.28
      c.fillRect(51*Math.sin(a),y+20*Math.cos(a)-10,1.7,10)
    }
  }
  oval(0,-51,56,24,'#a58b69');oval(0,-51,40,16,'#221911')
  oval(0,-47,33,10,'#283639')
  for(const sign of [-1,1]){
    c.fillStyle='#452515';c.fillRect(sign*44-6,-128,12,78)
    c.fillStyle='#875539';c.fillRect(sign*44-6,-128,4,77)
  }
  c.fillStyle='#9c6940';c.fillRect(-60,-97,120,9);c.fillRect(1,-94,2,48)
  c.fillStyle='#241c14'
  c.fill(new Path2D('M-72 -114L-49 -153L53 -166L78 -128L71 -120L-68 -107Z'))
  c.fillStyle='#55473c';c.fill(new Path2D('M-70 -115L-48 -153L52 -165L76 -128Z'))
  c.fillStyle='#897054'
  for(let i=0;i<5;i++)c.fillRect(-48-i*4,-152+i*8,96+i*9,1.8)
  if(life?.drinking)oval(58,-93,5,5,'#bd8648')
  c.restore()
}
