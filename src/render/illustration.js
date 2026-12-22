import {drawClock} from './clock.js'
import {lamp} from './sight.js'
import {assetFor} from '../languages.js'
import scenes from '../stories/scenes.json' with {type:'json'}
import {prepareLodge} from './lodge-style.js'
import {feet} from '../core/room.js'
import {W,H,shots,clamp} from './lens.js'

// Source coordinates are preserved at all zoom levels. Use full resolution
// plates for camera changes and a separate cel sheet for the keeper.
async function load(id){
  const image=new Image()
  const asset=assetFor(id)
  image.src='/art/'+asset+'.webp'
  try{await image.decode()}catch(error){
    if(asset===id)throw error
    image.src='/art/'+id+'.webp'
    await image.decode()
  }
  return [id,image]
}
// Depth masks for the cutaway. The framing never depends on the walk target.
const desk=new Path2D('M1080 511L1107 504L1106 474Q1121 456 1150 473L1149 503L1180 495L1314 564L1303 669L1228 688L1085 608Z')
const island=new Path2D('M660 250L795 218L848 243L831 323L660 345Z')
const dining=new Path2D('M734 299L925 269L959 310L927 347L770 379Z')
const chair=new Path2D('M493 454Q479 411 499 410Q588 383 601 399L608 427L648 441Q661 449 647 462L645 504L623 523L540 545L505 529L501 476Z')
const armrest=new Path2D('M495 457Q497 445 514 454L539 469Q548 474 546 490L544 537L537 541L506 518L503 475Z')
const coffee=new Path2D('M570 511L616 502L615 489L632 486L637 498L680 491L681 482L689 470L696 478L697 487L701 486L726 522L718 532L715 560L705 563L703 540L611 559L610 592L599 595L598 557L583 539L582 564L574 562Z')
const entryLeg=new Path2D('M1220 702L1250 697L1250 783L1220 783Z')
const divider=new Path2D('M849 365L1016 321L1065 316L1067 518L850 540Z')
const couch=new Path2D('M478 564Q488 548 508 561L525 583L546 577L538 556L546 551L578 568L753 527L765 494Q779 480 794 499L811 509Q834 513 832 539L817 554L813 619L562 676L514 662L495 604Z')
const storeWall=new Path2D('M312 527L422 507L526 650L550 662L593 713L632 750L636 804L410 799L341 627Z')
const entries=new Path2D('M1322 582L1473 448L1652 558L1619 590L1410 597L1379 811L1342 815L1343 604Z')
const windows={
  lodge:[[0,2,310,84],[1370,0,1670,158],[1568,181,1671,427],[1412,821,1672,936],[794,60,875,130]],
  gu:[[0,0,329,528],[1081,100,1490,367]],aside:[[0,0,329,528],[1081,100,1490,367]],
  rear:[[0,0,286,385],[1410,0,1670,625]],starboard:[[1182,0,1670,242],[28,0,508,385]],
  port:[[1463,0,1671,650],[1190,0,1455,335]],'gu-action':[[0,0,358,366],[1295,0,1466,456]],
  boots:[[1390,0,1671,360]],eyes:[[0,0,240,300]]
}
const lamps={lodge:[[434,442,106],[680,177,76],[779,109,67],[1499,632,112],[1128,504,54],[175,738,82],[1286,410,74]],
  gu:[[1627,660,305]],aside:[[1627,660,305]],counter:[[1635,243,284]],signing:[[1635,243,284]],
  rear:[[142,588,209],[1378,507,124]],port:[[1303,560,145]],starboard:[[34,530,207]],'gu-action':[[1589,643,240]]}
const mouth={mom:[782,436,49,-.34],dad:[649,355,43,.19],gu:[825,306,38,.04],aside:[810,344,38,.15],port:[960,480,25,.2],starboard:[707,377,33,-.02],eyes:[875,751,81,0]}
const eyes={mom:[[662,311,25,-.33],[804,258,24,-.32]],dad:[[618,211,22,.17],[738,235,24,.2]],gu:[[779,192,21,.11],[881,198,22,-.04]],aside:[[772,229,20,.15],[875,248,20,.14]],
  starboard:[[694,218,14,0]],port:[[1015,272,15,.15]]}

const visits=Object.values(scenes).flatMap(scene=>Object.values(scene.portraits))
for(const portrait of visits){
  const {shot}=portrait
  eyes[shot]=portrait.eyes
  mouth[shot]=portrait.mouth
  lamps[shot]=portrait.lamps
}

export async function picture(canvas){
  const c=canvas.getContext('2d',{alpha:false})
  const style=new URLSearchParams(location.search).get('style')
  const [plates,lodge]=await Promise.all([Promise.all(shots.map(load)),prepareLodge(c,load,style)])
  const art=Object.fromEntries(plates)
  const coverNight=lamp()
  const drops=Array.from({length:155},()=>[Math.random(),Math.random(),.5+Math.random()*.7])
  function size(){
    const rect=canvas.getBoundingClientRect()
    const scale=clamp(rect.width*devicePixelRatio/W,1,1.85)
    canvas.width=Math.round(W*scale)
    canvas.height=Math.round(H*scale)
    c.imageSmoothingQuality='high'
  }
  size()
  new ResizeObserver(size).observe(canvas)

  function atmosphere(id,t){
    for(const [l,top,r,b] of windows[id]||[]){
      c.strokeStyle='rgba(192,224,255,.30)'
      c.lineWidth=.87
      c.beginPath()
      for(const [u,v,speed] of drops){
        const x=l+u*(r-l),y=top+((v+t*speed*2)%1)*(b-top)
        c.moveTo(x,y);c.lineTo(x-2,y+speed*23)
      }
      c.stroke()
    }
    c.globalCompositeOperation='lighter'
    for(const [x,y,r] of lamps[id]||[]){
      const strength=.1+.037*Math.sin(8*t+x)+.015*Math.sin(18*t-y)+.014*Math.sin(4*t)
      c.globalAlpha=strength
      const pool=c.createRadialGradient(x,y,5,x,y,r)
      pool.addColorStop(0,'#ffcc60');pool.addColorStop(.44,'#f08019aa');pool.addColorStop(1,'#f3560000')
      c.fillStyle=pool;c.fillRect(x-r,y-r,r*2,r*2)
    }
    c.globalCompositeOperation='source-over';c.globalAlpha=1
  }
  function drawPeople(people){
    const {actors,furnishingsLayer}=lodge.current
    actors.frame(people,c.getTransform().a)
    const cover=shape=>{c.save();c.clip(shape);c.drawImage(furnishingsLayer.floor,0,0);c.restore()}
    for(const p of [...people].sort((a,b)=>a.y-b.y)){
      if(p.absent||p.visibility===0)continue
      c.save()
      c.globalAlpha=p.visibility??1
      const {x,y}=p
      const h=p.height+(y-627)*.104
      c.save()
      c.translate(x,feet(p))
      c.scale(1,.45)
      const ground=c.createRadialGradient(0,0,3,0,0,79)
      ground.addColorStop(0,'#100803cb');ground.addColorStop(1,'#10080300')
      c.fillStyle=ground;c.fillRect(-79,-79,158,158)
      if(p.id==='zhou'){
        c.strokeStyle='#fff0b9';c.lineWidth=2.3
        c.shadowColor='#feb349';c.shadowBlur=10
        c.beginPath();c.arc(0,0,49,0,Math.PI*2);c.stroke()
      }
      c.restore()
      if(p.gait?.seat){
        c.save()
        c.translate(x-50*Math.cos(p.heading),feet(p)-73)
        c.scale(1,.31)
        c.globalAlpha*=p.gait.seat
        const contact=c.createRadialGradient(0,0,7,0,0,55)
        contact.addColorStop(0,'#0b0402d0');contact.addColorStop(1,'#0b040200')
        c.fillStyle=contact;c.fillRect(-55,-55,110,110)
        c.restore()
      }
      if(p.gait){
        for(const leg of p.gait.legs){
          c.save()
          c.translate(leg.x,leg.y)
          c.scale(1,.46)
          c.rotate(leg.yaw)
          c.globalAlpha*=.53*(1-Math.min(1,leg.lift/104))
          c.scale(1,.52)
          const shade=c.createRadialGradient(6,0,0,6,0,27)
          shade.addColorStop(0,'#0c0500');shade.addColorStop(1,'#12040000')
          c.fillStyle=shade;c.fillRect(-22,-27,55,54)
          c.restore()
        }
      }
      actors.paint(c,{...p,y:feet(p)},h)
      if(x>1012&&y<587)cover(desk)
      if(y<445&&x>765&&x<1090)cover(divider)
      if(y<287&&x<895)cover(island)
      if(y<358&&x>708&&x<1000)cover(dining)
      if(x>407&&x<722&&y<497)cover(chair)
      else if(p.seat==='fireside')cover(armrest)
      if(x>500&&x<796&&y<585-.22*(x-610))cover(coffee)
      if(x>415&&x<902&&y<681-.245*(x-562))cover(couch)
      if(x<711&&y<768&&y>493)cover(storeWall)
      if(x>1240&&y<762)cover(entries)
      if(x>1160&&y<739)cover(entryLeg)
      c.restore()
    }
  }
  // New eyelids and lip shadows are drawn in the coordinates of each shot.
  // Subtitle duration drives articulation independently of ambience.
  function expression(id,t,articulation){
    const phase=(t+1.44)%5.83
    const blink=Math.max(0,1-Math.abs(phase-.116)/.116)
    if(blink>0)for(const [x,y,r,angle] of eyes[id]||[]){
      c.save();c.translate(x,y);c.rotate(angle)
      c.beginPath();c.moveTo(-r,0)
      c.quadraticCurveTo(0,-.65*r,r,0)
      c.quadraticCurveTo(0,(-.65+blink*1.3)*r,-r,0)
      const g=c.createLinearGradient(0,-r*.3,0,r*.3)
      g.addColorStop(0,'#2e1b13');g.addColorStop(.75,'#57372a');g.addColorStop(1,'#100d0c')
      c.fillStyle=g;c.fill();c.restore()
    }
    if(articulation>.02&&mouth[id]){
      const [x,y,r,a]=mouth[id]
      c.save();c.translate(x,y);c.rotate(a)
      c.fillStyle='rgba(20,9,7,.82)'
      c.beginPath();c.moveTo(-r,0);c.quadraticCurveTo(0,-r*.065,r,0)
      c.quadraticCurveTo(0,r*(.08+articulation*.28),-r,0);c.fill();c.restore()
    }
  }
  let glance=false,changeAt=3.1
  // Each close camera supplies a nail, knuckle and palm attachment in local
  // image coordinates. A sixth digit uses that hand's own light and texture.
  const anchors={
    palms:{
      edge:'M154 196 Q167 145 212 153 Q274 161 301 221 Q321 256 343 288 L402 356 Q431 400 391 419 C358 431 302 389 273 338 L230 277 Q177 247 154 196',
      origin:[202,188],pin:[165,202],stretch:[.84,.92],angle:.205,shade:.18
    },
    'dad-hands':{
      edge:'M137 111 Q164 64 214 81 Q249 90 262 128 Q282 166 317 220 C354 267 314 293 281 263 Q246 217 204 189 Q123 173 137 111',
      origin:[199,115],pin:[213,107],stretch:[.82,.85],angle:-.42,shade:.11
    },
    'mom-hands':{
      edge:'M219 253 Q245 210 277 250 Q306 280 317 309 Q322 333 294 329 Q273 323 249 291 Q218 288 219 253',
      origin:[250,255],pin:[251,243],stretch:[.91,.93],angle:-.51,shade:.14
    }
  }
  function extraDigit(id){
    const a=anchors[id]
    if(!a)return
    c.save()
    c.scale(W/836,H/470)
    c.translate(...a.pin);c.rotate(a.angle);c.scale(...a.stretch)
    c.translate(-a.origin[0],-a.origin[1])
    const path=new Path2D(a.edge)
    c.shadowColor='#130801cf';c.shadowBlur=12;c.shadowOffsetY=8
    c.fillStyle='#24120b';c.fill(path)
    c.shadowColor='transparent';c.clip(path)
    c.drawImage(art[id],0,0,836,470)
    const grad=c.createLinearGradient(0,a.origin[1]-30,0,a.origin[1]+60)
    grad.addColorStop(0,'#1f0d0880');grad.addColorStop(1,'rgba(32,11,4,'+a.shade+')')
    c.fillStyle=grad;c.fill(path)
    c.restore()
  }
  function render(frame,t,person,articulation,allowGlance,subject,facts,props,darkness=0){
    const {scale,x,y,shot}=frame
    c.setTransform(canvas.width/W,0,0,canvas.height/H,0,0)
    c.translate(x,y);c.scale(scale,scale)
    if(t>changeAt){
      glance=!glance
      changeAt=t+(glance?2.6:4.3)+Math.random()*1.5
    }
    const id=shot==='gu'&&glance&&allowGlance?'aside':shot
    if(id==='lodge')lodge.current.furnishingsLayer.room(props.box)
    else c.drawImage(art[id],0,0,W,H)
    const breathing=Math.sin(t*1.85)+.32*Math.sin(t*2.1)
    if(id==='lodge'){
      if(facts.has('printsInside')){
        c.save()
        c.fillStyle='rgba(22,12,5,.59)'
        for(const [x,y,r] of [[1344,693,1.18],[1316,718,1.36],[1269,710,1.41],[1225,732,1.21]]){
          c.save();c.translate(x,y);c.scale(1,.58);c.rotate(r)
          c.beginPath();c.ellipse(0,-7,7,11,0,0,Math.PI*2);c.fill()
          c.fillRect(-6,7,12,8);c.restore()
        }
        c.restore()
      }
      for(let n=0;n<6;n++){
        const p=(t*.31+n*.17)%1
        const x=680+Math.sin(6*p+n)*6,y=163-80*p
        const steam=c.createRadialGradient(x,y,1,x,y,8+12*p)
        steam.addColorStop(0,'rgba(251,229,196,'+(.12*(1-p))+')')
        steam.addColorStop(1,'rgba(248,224,202,0)')
        c.fillStyle=steam;c.fillRect(x-21,y-21,42,42)
      }
    }else if(['gu','aside','rear','mom','dad'].includes(id)){
      c.save()
      c.clip(new Path2D(id==='mom'||id==='dad'?'M310 0H1020V608H310Z':'M612 0H1022L1005 267L1192 402L1247 565L939 561L506 550L379 530L414 391L658 281Z'))
      c.drawImage(art[id],0,breathing*2,W,H)
      c.translate(0,breathing*2)
      expression(id,t,articulation)
      c.restore()
    }else expression(id,t,articulation)
    if(subject.effect.fingers===6&&id===subject.profile.appearance.hands)extraDigit(id)
    atmosphere(id,t)
    if(id==='lodge'){
      if(props.clock!=null)drawClock(c,props.clock)
      drawPeople(person)
      lodge.current.stand()
      lodge.current.furnishingsLayer.objects(props,person,t)
      coverNight(c,person.find(p=>p.id==='zhou'),darkness)
    }
  }
  render.switchStyle=lodge.switchStyle
  render.prepare=async shot=>{
    if(!art[shot]){
      const [,plate]=await load(shot)
      art[shot]=plate
    }
  }
  return render
}
