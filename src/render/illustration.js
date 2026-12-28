import {drawClock} from './clock.js'
import {releaseEstate,finishOverlay} from './estate-present.js'
import {releasePortrait} from './inspection-surface.js'
import {planPoint} from '../core/plan-angle.js'
import {drawWell} from './yard-well.js'
import {kitchenLayer,vapor} from './kitchen-heat.js'
import {lamp,estateSight} from './sight.js'
import {property,mapWidth,mapHeight} from './property.js'
import {yardOrigin,onEstate,gateDesk} from '../core/grounds.js'
import {assetFor} from '../languages.js'
import {prepareLodge} from './lodge-style.js'
import {feet} from '../core/room.js'
import {W,H,clamp,fitsNative8K} from './lens.js'
import {clipToRoom} from './lodge-occlusion.js'
import {height} from '../core/gait.js'
import {cushionPoint} from './actor-contacts.js'

// The room renderer never loads a character portrait or a dialogue shot.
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
const windows={
  lodge:[[0,2,310,84],[1370,0,1670,158],[1568,181,1671,427],[1412,821,1672,936],[794,60,875,130]],
}
const lamps={lodge:[[434,442,106],[680,177,76],[779,109,67],[1499,632,112],[175,738,82],[1286,410,74]]}
const paintedLamps=[...lamps.lodge,[1128,504,54]]

export async function picture(canvas,campaign=false){
  const c=canvas.getContext('2d',{alpha:campaign})
  const params=new URLSearchParams(location.search)
  const style=params.get('style')
  const lodge=await prepareLodge(c,load,style,campaign)
  let grounds
  async function prepareBackdrop(){
    if(grounds)return
    const courtyard=new Image(),woods=new Image()
    courtyard.src='/art/homestead.png'
    woods.src='/art/woodland.png'
    await Promise.all([courtyard.decode(),woods.decode()])
    grounds=property(c,courtyard,woods)
  }
  if(!lodge.current.world)await prepareBackdrop()
  const coverNight=lamp()
  const drops=Array.from({length:155},()=>[Math.random(),Math.random(),.5+Math.random()*.7])
  function size(){
    const rect=canvas.getBoundingClientRect()
    const native=lodge.current.world||canvas.dataset.sculpt
    if(native&&(params.get('resolution')==='8k'||fitsNative8K(rect,devicePixelRatio))){
      if(canvas.width!==7680)canvas.width=7680
      if(canvas.height!==4320)canvas.height=4320
      c.imageSmoothingQuality='high'
      return
    }
    const scale=clamp(rect.width*devicePixelRatio/W,1,1.85)
    const width=Math.round(W*scale),height=Math.round(H*scale)
    if(canvas.width!==width)canvas.width=width
    if(canvas.height!==height)canvas.height=height
    c.imageSmoothingQuality='high'
  }
  size()
  new ResizeObserver(size).observe(canvas)
  // A classic room has a fixed backdrop but inspection is real 3D. Restore
  // the room's own buffer on exit, even if neither CSS dimension changed.
  if(!campaign)new MutationObserver(size).observe(canvas,{attributes:true,attributeFilter:['data-sculpt']})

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
    for(const [x,y,r] of lodge.current.models?lamps[id]:paintedLamps){
      const strength=.1+.037*Math.sin(8*t+x)+.015*Math.sin(18*t-y)+.014*Math.sin(4*t)
      c.globalAlpha=strength
      const pool=c.createRadialGradient(x,y,5,x,y,r)
      pool.addColorStop(0,'#ffcc60');pool.addColorStop(.44,'#f08019aa');pool.addColorStop(1,'#f3560000')
      c.fillStyle=pool;c.fillRect(x-r,y-r,r*2,r*2)
    }
    c.globalCompositeOperation='source-over';c.globalAlpha=1
  }
  function drawPeople(people,outdoors=false,heat,t,cups,props){
    const {actors,models}=lodge.current
    if(!outdoors)actors.frame(people,c.getTransform().a,cups,props)
    // A cup set down in front of a boot must also be in front of its shadow.
    const floor=cups?.filter(item=>item.place==='floor'&&item.zone===(outdoors?'yard':'hall'))||[]
    for(const p of [...people,...floor].sort((a,b)=>a.y-b.y)){
      if(p.place==='floor'){
        models.water.paintCup(c,p,cups)
        continue
      }
      if(p.absent||p.private||p.visibility===0&&!p.arriving||outdoors!==['outside','yard'].includes(p.zone))continue
      c.save()
      // Keep the arrival readable without granting sight or knowledge to the player.
      c.globalAlpha=p.arriving?Math.max(.72,p.visibility??1):p.visibility??1
      const {x}=p
      const h=height(p)
      if(!outdoors)clipToRoom(c,p,lodge.current.models)
      else if(p.y<430&&p.x<620){
        c.translate(-yardOrigin[0],-yardOrigin[1])
        clipToRoom(c,{...p,x:p.x+yardOrigin[0],y:p.y+yardOrigin[1]},lodge.current.models)
        c.translate(...yardOrigin)
      }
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
        c.translate(...cushionPoint(p))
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
      if(p.bowlRim&&heat?.portions[p.id]){
        vapor(c,p.x+p.bowlRim[0],feet(p)+p.bowlRim[1],t,heat.portions[p.id],p.task==='eat'?.58:.92)
      }
      c.restore()
    }
  }
  function footprints(f){
    c.save()
    c.fillStyle='rgba(22,12,5,.59)'
    for(const [x,y,r] of [[1344,693,1.18],[1316,718,1.36],[1269,710,1.41],[1225,732,1.21]]){
      c.save()
      if(f?.angle){
        const [u,v]=planPoint(f,x,y)
        c.translate((u-f.x)/f.scale,(v-f.y)/f.scale)
      }else c.translate(x,y)
      c.scale(1,.58);c.rotate(r+(f?.angle??0))
      c.beginPath();c.ellipse(0,-7,7,11,0,0,Math.PI*2);c.fill()
      c.fillRect(-6,7,12,8);c.restore()
    }
    c.restore()
  }
  function render(frame,t,person,facts,props,darkness=0){
    releasePortrait(canvas)
    const {scale,x,y}=frame.hall||frame
    c.setTransform(canvas.width/W,0,0,canvas.height/H,0,0)
    c.translate(x,y);c.scale(scale,scale)
    const observer=person.find(p=>p.id==='zhou')
    if(frame.hall&&lodge.current.world){
      if(!canvas.dataset.world)canvas.dataset.world='estate'
      lodge.current.world()(frame.hall,t,person,facts,props,darkness)
      if(props.eyes)return
      if(facts.has('printsInside'))footprints(frame.hall)
      const carried=lodge.current.furnishingsLayer.objects(props,person,t,frame.hall)
      if(carried===false&&!facts.has('printsInside'))finishOverlay(canvas)
      const [sx,sy]=planPoint(frame,observer.x,observer.y)
      const x=(sx-frame.hall.x)/scale,y=(sy-frame.hall.y)/scale
      // Keep the sight cone at walking scale, even kilometres from home.
      const left=Math.floor(-frame.hall.x/scale/256)*256,top=Math.floor(-frame.hall.y/scale/256)*256
      c.save()
      c.translate(left,top)
      const maskWidth=W/scale+257
      const gaze=(observer.gaze??observer.heading)+(frame.angle??0)
      const veil=estateSight(darkness,maskWidth,observer.zone,props.heat?.sun?.level)
      coverNight(c,{...observer,gaze,x:x-left,y:y-top},veil,maskWidth,H/scale+257)
      c.restore()
      return
    }
    if(canvas.dataset.world){
      releaseEstate(canvas)
      delete canvas.dataset.world
    }
    const water=lodge.current.models?.water
    const cups=water?.movingCups(props.life?.drinking?.cups,person)
    props.waterModels=!!water
    if(frame.hall){
      grounds.landscape(t,props.life)
      c.save();c.translate(...yardOrigin)
      drawWell(c,props.life,water)
      water?.paint(c,cups,'yard',person)
      c.restore()
      c.save();c.clip(grounds.hall)
    }
    lodge.current.furnishingsLayer.room(props.box,props.heat,person,t)
    water?.paint(c,cups,'hall')
    if(frame.hall)c.restore()
    if(facts.has('printsInside'))footprints()
    if(!lodge.current.models)kitchenLayer(c,props.heat,t,person,lodge.current.print)
    atmosphere('lodge',t)
    if(props.clock!=null)drawClock(c,props.clock)
    drawPeople(person,false,props.heat,t,cups,props)
    if(!frame.hall)lodge.current.stand()
    lodge.current.furnishingsLayer.objects(props,person,t)
    if(frame.hall){
      c.save()
      c.translate(...yardOrigin)
      grounds.gate.open(person.find(p=>p.arriving==='gate'),t)
      drawPeople(person,true,null,t,cups)
      grounds.gate.foreground()
      c.save()
      c.translate(gateDesk.x,gateDesk.y);c.scale(gateDesk.scale,gateDesk.scale);c.translate(-1470,-832)
      lodge.current.stand()
      c.restore()
      c.restore()
      const [x,y]=onEstate(observer.zone,observer.x,observer.y)
      coverNight(c,{...observer,x,y},darkness,mapWidth,mapHeight)
    }else coverNight(c,observer,darkness)
  }
  // A second projection of the current frame. Never tick the simulation,
  // change the room camera or expose anything outside the keeper's sight.
  render.inset=(target,subject,t,people,facts,props,darkness,projection)=>{
    // The live inset occupies 17.2% of the scene, including on an 8K stage.
    const units=clamp(Math.ceil(canvas.width*.172/16),32,84)
    if(target.width!==16*units){target.width=16*units;target.height=9*units}
    const h=height(subject),scale=projection?.scale??H/(h*1.55)
    const [x,y]=campaign?onEstate(subject.zone,subject.x,feet(subject)):[subject.x,feet(subject)]
    const view=projection??{scale,x:W/2-x*scale,y:H/2-(y-h*.45)*scale}
    const output=target.getContext('2d',{alpha:false})
    if(!lodge.current.world){
      render(campaign?{hall:view}:view,t,people,facts,props,darkness)
      output.drawImage(canvas,0,0,target.width,target.height)
      return
    }
    output.setTransform(target.width/W,0,0,target.height/H,0,0)
    output.translate(view.x,view.y)
    output.scale(scale,scale)
    lodge.current.world()(view,t,people,facts,{...props},darkness,output)
    const keeper=people.find(p=>p.id==='zhou')
    const [u,v]=onEstate(keeper.zone,keeper.x,keeper.y)
    const left=-view.x/scale,top=-view.y/scale
    output.translate(left,top)
    const veil=estateSight(darkness,W/scale,keeper.zone,props.heat?.sun?.level)
    coverNight(output,{...keeper,x:u-left,y:v-top},veil,W/scale,H/scale)
  }
  render.hiddenPlaces=observer=>lodge.current.world?.().hiddenPlaces(observer)
  render.prepare=(people,progress)=>lodge.current.world?.().prepare(people,progress)??lodge.current.actors.prepareCells?.(people)
  render.switchStyle=async people=>{
    if(lodge.current.world)await prepareBackdrop()
    const next=await lodge.switchStyle(people)
    // A style change can swap the backing resolution without a CSS resize.
    if(next)size()
    return next
  }
  render.portrait=p=>lodge.current.actors.portrait?.(p)
  return render
}
