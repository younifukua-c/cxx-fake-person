import {inkBounds} from './estate-present.js'

// A brass mantel clock on the reception cabinet. Both hands use estate time.
export function drawClock(c,minute){
  inkBounds(c,1076,367,25,27)
  c.save()
  c.translate(1076,367)
  c.transform(.95,-.12,0,1,0,0)
  c.shadowColor='#150a03b0';c.shadowBlur=4;c.shadowOffsetY=3
  const disk=(r,paint)=>{
    c.fillStyle=paint;c.beginPath();c.arc(0,0,r,0,Math.PI*2);c.fill()
  }
  const brass=c.createLinearGradient(-20,-22,10,18)
  for(const [p,color] of [[0,'#5c381d'],[.25,'#ffdf8b'],[.48,'#a47345'],[.68,'#62371a'],[1,'#f3bc65']])brass.addColorStop(p,color)
  c.fillStyle='#251008';c.fillRect(-22,12,44,7)
  c.fillStyle=brass;c.fillRect(-21,13,42,3)
  disk(20,brass);c.shadowBlur=0;c.shadowOffsetY=0
  disk(17,'#4c2b12');disk(15,'#e7c88b')
  for(let i=0;i<12;i++){
    c.fillStyle='#69411f';c.fillRect(-.8,-14,1.6,3)
    c.rotate(Math.PI/6)
  }
  for(const [period,length] of [[720,8],[60,12]]){
    c.save();c.rotate(2*Math.PI*minute/period)
    c.fillStyle='#241811';c.fillRect(-.92,-length,1.84,length+2)
    c.restore()
  }
  disk(2,brass)
  c.restore()
}
