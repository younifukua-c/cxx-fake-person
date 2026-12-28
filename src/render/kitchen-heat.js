import {inkBounds} from './estate-present.js'

// A column of rising, spreading wisps. The simulation supplies intensity;
// phase only moves the air and never determines the temperature of the food.
export function vapor(c,x,y,t,level,size=1,speed=0){
  if(!(level>.015))return
  inkBounds(c,x,y-35*size,52*size,60*size)
  c.save()
  c.translate(x,y);c.scale(size,size)
  const alpha=c.globalAlpha
  const pull=speed*.5
  c.globalCompositeOperation='screen'
  for(let i=0;i<3;i++){
    const phase=i*2.47
    for(let j=0;j<12;j++){
      const age=(j/12+t*(.43+i*.048+speed*.17)+i*.39)%1
      const v=age*(.56+.44*level)
      const wave=phase+age*6.7-t*1.9
      const u=((i-1)*7+v*10*Math.sin(wave)+v*v*10*Math.sin(t*.66+phase))*(1-pull*v)
      const h=-(70-30*pull)*v
      const r=4+v*(11+3*Math.sin(wave))*(1-.72*pull)
      const a=alpha*level*(1-age)**(1.05+pull)*Math.min(1,age*18)*(.43+.13*Math.cos(wave))
      const mist=c.createRadialGradient(u,h,0,u,h,r)
      mist.addColorStop(0,'#f8f5ea');mist.addColorStop(.46,'#f3f3e679');mist.addColorStop(1,'#f8f7e000')
      c.globalAlpha=a;c.fillStyle=mist
      c.fillRect(u-r,h-r,r*2,r*2)
    }
  }
  c.restore()
}
function oval(c,x,y,a,b,fill){
  c.fillStyle=fill;c.beginPath();c.ellipse(x,y,a,b,0,0,Math.PI*2);c.fill()
}

// The original painted backsplash includes a plume over the stove.
// Cover just that patch with a small copper splash guard and utensil rail.
export function stoveBack(c){
  c.save()
  c.translate(678,165);c.transform(1,-.066,0,1,0,0)
  const copper=c.createLinearGradient(-31,0,29,0)
  for(const [offset,color] of [[0,'#281910'],[.2,'#4d2c1b'],[.66,'#75452b'],[1,'#482516']])copper.addColorStop(offset,color)
  c.shadowColor='#150801d0';c.shadowBlur=8;c.shadowOffsetY=3
  c.fillStyle=copper;c.beginPath();c.roundRect(-30,-96,61,91,[8,8,1,1]);c.fill()
  c.shadowColor='transparent'
  c.lineWidth=1.2;c.strokeStyle='#9e6642';c.stroke()
  for(const x of [-25,26])for(const y of [-90,-16])oval(c,x,y,1.5,1.5,'#cf8955')
  c.fillStyle='#301c12';c.fillRect(-34,-82,71,4)
  c.fillStyle='#b87544';c.fillRect(-34,-82,71,1)
  for(const x of [-16,-2,14]){
    c.fillStyle='#281609';c.fillRect(x-2,-79,4,35+x*.3)
    c.fillStyle='#be8151';c.fillRect(x-1,-79,1,32+x*.3)
    oval(c,x,-43+x*.3,5,8,'#28150e')
    oval(c,x,-44+x*.3,4.5,7.2,x===-2?'#865432':'#a56737')
    oval(c,x-1,-45+x*.3,3,6,'#653516')
  }
  c.restore()
}
export function kitchenLayer(c,heat,t,people,print){
  const hot=heat?.pot??0
  c.save()
  if(!print){
    oval(c,678,166,17.7,5.2,'#3a2011')
    if(heat?.cooking){
      oval(c,678,166,16,3.7,'#ac6326')
      for(let i=0;i<10;i++){
        const f=(i*.37+t*1.65)%1
        oval(c,678+13*Math.cos(i*2.4),166+2*Math.sin(i*4),.55+hot*f*1.4,.7,'#efb96d')
      }
    }else{
      oval(c,678,165,19,5,'#ba8254');oval(c,678,164,18,4,'#674635')
      oval(c,678,161,4.3,2.5,'#281912')
    }
    if(hot>.1){
      const g=c.createRadialGradient(678,186,1,678,186,30)
      g.addColorStop(0,'#ff9a3d88');g.addColorStop(1,'#ff840000')
      c.fillStyle=g;c.fillRect(648,156,60,60)
    }
  }
  vapor(c,678,161,t,hot,1.22,heat?.extraction)
  // Two colour-coded pairs are hung beside the folded cloth.
  c.save();c.translate(738,128);c.rotate(-.06)
  c.fillStyle='#402514';c.fillRect(-8,-2,55,4)
  c.fillStyle='#e09a50';c.fillRect(-8,-2,55,1)
  for(const [x,id,color] of [[0,'amber','#b95528'],[15,'blue','#49727b'],[32,'towel','#e8d2a9']]){
    oval(c,x,0,1.7,1.7,'#e4b263')
    if(people.some(p=>p.heatGear===id))continue
    c.save()
    c.translate(x,3)
    c.shadowColor='#100902';c.shadowBlur=3;c.shadowOffsetY=2
    c.fillStyle=color;c.beginPath()
    if(id==='towel')c.roundRect(-5,0,12,21,1)
    else{c.roundRect(-4,0,9,15,3);c.roundRect(-6,5,5,7,2)}
    c.fill()
    c.shadowColor='transparent'
    c.fillStyle=id==='towel'?'#994826':'#e0bc89'
    c.fillRect(-4,id==='towel'?16:2,9,1.4)
    c.restore()
  }
  c.restore()
  if(heat?.served){
    const x=884,y=300
    c.save();c.translate(x,y)
    oval(c,1,3,25,8,'#1e100dbc');oval(c,0,0,24,7,'#ad7840')
    oval(c,0,0,22,6,'#593624')
    const enamel=c.createLinearGradient(-20,0,20,0)
    enamel.addColorStop(0,'#604938');enamel.addColorStop(.36,'#f6e0b1');enamel.addColorStop(1,'#705339')
    oval(c,0,-7,20,11,enamel);oval(c,0,-11,20,7,'#292e29')
    oval(c,0,-11,18.5,6.5,'#f8e4be');oval(c,0,-10,17,5,'#b96128')
    for(const i of [-10,-3,4,7,12])oval(c,i,-10+2*Math.cos(i),2,1,i%2?'#f8d780':'#617239')
    c.restore()
    vapor(c,x,y-15,t,heat.table)
  }
  c.restore()
}
