import * as T from '/three/three.module.js'
import {clamp,H,W} from './lens.js'
import {inspectionPerson} from './inspection-person.js'

// Stable orbit, fixed horizon. Pan and dolly are lens shifts in the focal
// plane so the cursor stays anchored at any angle without crossing the face.
export function orbit(){
  let yaw,pitch,zoom,dx,dy
  function cut(rear=false){
    yaw=rear===true?Math.PI:.11;pitch=-.035;zoom=1;dx=dy=0
  }
  cut()
  function pan(x,y){
    dx=clamp(dx+x,-W*zoom*.65,W*zoom*.65)
    dy=clamp(dy+y,-H*zoom*2.3,H*zoom*.86)
  }
  function rotate(x,y){
    yaw+=x*.005
    pitch=clamp(pitch+y*.0039,-1.16,1.25)
  }
  function apply(camera){
    const span=492/zoom
    const lift=dy*span/H-423*T.MathUtils.smoothstep(1-zoom,.08,.63)
    const center=new T.Vector3(0,1042+lift,0)
    const distance=1390
    camera.position.setFromSphericalCoords(distance,Math.PI/2-pitch,yaw).add(center)
    camera.lookAt(center)
    camera.fov=2*Math.atan(span/(2*distance))*180/Math.PI
    camera.setViewOffset(W,H,-dx,0,W,H)
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
  }
  return {cut,rotate,pan,apply,point:(u,v)=>[u,v],
    frame:()=>({shot:'orbit',scale:zoom,x:dx,y:dy,yaw,pitch}),
    zoom(factor,u,v){
      const next=clamp(zoom*factor,.37,4.6)
      const ratio=next/zoom
      zoom=next
      pan((dx+W/2-u)*(ratio-1),(dy+H/2-v)*(ratio-1))
      if(ratio<1&&zoom<.86){
        const follow=(zoom-.37)/(zoom/ratio-.37)
        dx*=follow;dy*=follow
      }
    }}
}

// Empty portions of the corresponding room plate, excluding the portrait.
const settings={
  'gu-barn':[.003,.26,.25], 'gu-washroom':[.001,.055,.29],
  'gu-hearth':[.003,.18,.365], 'gu-dinner':[.746,.10,.25],
  dad:[.041,.286,.445],mom:[.255,0,.408],gu:[0,0,1]
}
async function setting(id,place){
  const img=new Image()
  img.src='/art/'+(place||(id==='gu'?'porch':'interior'))+'.webp'
  await img.decode()
  const plate=document.createElement('canvas')
  plate.width=1960;plate.height=1104
  const pen=plate.getContext('2d')
  pen.filter='blur(10px) brightness(.67)'
  const [x,y,w]=settings[place||id]
  pen.drawImage(img,x*img.width,Math.max(0,y)*img.height,w*img.width,w*img.height,-27,-27,2014,1158)
  return plate
}

export function inspectionStage(canvas){
  const c=canvas.getContext('2d')
  const lens=orbit(),scene=new T.Scene(),camera=new T.PerspectiveCamera(28,W/H,2,8000)
  const renderer=new T.WebGLRenderer({antialias:true,alpha:true,powerPreference:'high-performance'})
  const ambient=new T.HemisphereLight(0xfff7ef,0x946858,1.12)
  const key=new T.DirectionalLight(0xffdeb2,2.34),fill=new T.DirectionalLight(0xa0cfff,.96)
  const rim=new T.DirectionalLight(0xffbd74,2.8)
  key.position.set(2,1.4,2.4)
  fill.position.set(-2,.6,1.2)
  rim.position.set(-1,1,-1.55)
  scene.add(ambient,key,fill,rim)
  const cache=new Map(),rooms=new Map(),rays=new T.Raycaster()
  let current=null,revision=0
  const amber=new URLSearchParams(location.search).get('figures')!=='olive'
  async function show(id,rear,place){
    const ticket=++revision
    if(!cache.has(id))cache.set(id,inspectionPerson(id,amber))
    const keyId=place||id
    if(!rooms.has(keyId))rooms.set(keyId,setting(id,place))
    const [person,back]=await Promise.all([cache.get(id),rooms.get(keyId)])
    if(ticket!==revision)return false
    if(current)scene.remove(current.person.root)
    current={id,person,back,porch:id==='gu'&&!place,first:true}
    scene.add(person.root)
    key.position.x=id==='dad'?-2:2
    fill.position.x=-key.position.x
    rim.position.x=id==='dad'?1.3:-1.3
    rim.color.setHex(current.porch||place==='gu-washroom'?0x8fcfff:0xffad53)
    lens.cut(rear)
    return true
  }
  function hit(u,v){
    if(!current)return
    rays.setFromCamera(new T.Vector2(2*u/W-1,1-2*v/H),camera)
    for(const {object} of rays.intersectObject(current.person.root,true)){
      let visible=true,part
      for(let node=object;node;node=node.parent){
        if(!node.visible){visible=false;break}
        part??=node.userData.part
      }
      if(visible)return part||'body'
    }
  }
  function paint(p,t,talking,removed,progress){
    const frame=lens.frame()
    const {id,person,back}=current
    if(renderer.domElement.width!==canvas.width||renderer.domElement.height!==canvas.height){
      renderer.setSize(canvas.width,canvas.height,false)
    }
    person.pose(p,t,talking,removed,progress,Math.sin(frame.yaw))
    lens.apply(camera)
    if(current.first){
      renderer.render(scene,camera)
      current.first=false
    }
    renderer.render(scene,camera)
    c.setTransform(canvas.width/W,0,0,canvas.height/H,0,0)
    c.drawImage(back,-144+100*Math.sin(frame.yaw),-82+60*frame.pitch)
    if(current.porch){
      c.strokeStyle='rgba(195,219,228,.19)'
      c.lineWidth=1.2;c.beginPath()
      for(let i=0;i<220;i++){
        const y=(i*83+t*(480+i%7*50))%980
        const x=((i*811)%1780)-y*.11
        c.moveTo(x,y);c.lineTo(x-2,y+16+i%14)
      }
      c.stroke()
    }
    c.drawImage(renderer.domElement,0,0,W,H)
    const vignette=c.createRadialGradient(W/2,H*.45,264,W/2,H*.45,1000)
    vignette.addColorStop(0,'rgba(9,8,8,0)');vignette.addColorStop(1,'rgba(0,4,7,.64)')
    c.fillStyle=vignette;c.fillRect(0,0,W,H)
  }
  return {lens,show,paint,hit,cancel:()=>revision++}
}
