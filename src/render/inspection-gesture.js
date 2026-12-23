import * as T from '/three/three.module.js'
import {mountPhone,phoneMotion} from './phone-motion.js'
import {phoneDisplay} from './phone-display.js'
import {joint,mesh,oval} from './sculpt.js'
export {mountPhone}

// Glass in handset coordinates. The black substrate has no display content.
// A local, fixed fracture pattern never consumes a character random channel.
function glass(){
  const canvas=document.createElement('canvas')
  canvas.width=768;canvas.height=1584
  const c=canvas.getContext('2d')
  c.fillStyle='#06090c';c.fillRect(0,0,768,1584)
  let seed=3721
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  function crack(x,y,angle,length,width){
    c.beginPath();c.moveTo(x,y)
    const count=Math.ceil(length/19)
    let a=angle
    for(let i=0;i<count;i++){
      a+=.48*(rand()-.5)+.17*(angle-a)
      x+=19*Math.cos(a);y+=19*Math.sin(a)
      if(x<0||y<0||x>768||y>1584)break
      c.lineTo(x,y)
    }
    c.lineWidth=width;c.strokeStyle='rgba(165,191,205,'+(.27+.51*rand())+')';c.stroke()
  }
  for(const [x,y,n] of [[664,272,25],[99,1235,19],[755,757,8]]){
    for(let j=0;j<n;j++){
      const a=(j+rand())*Math.PI*2/n
      crack(x,y,a,65+rand()**3*1290,1+rand()*2.3)
      for(let k=0;k<8;k++){
        const r=7+rand()**2*128
        crack(x+r*Math.cos(a),y+r*Math.sin(a),a+1.55,rand()*r*.57,.5+rand())
      }
    }
  }
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace;map.anisotropy=8
  return new T.MeshPhysicalMaterial({map,roughness:.43,specularIntensity:.09})
}

function slab(parent,mat,w,h,r,d,z){
  const shape=new T.Shape(),x=w/2,y=h/2
  shape.moveTo(x-r,y);shape.lineTo(-x+r,y);shape.quadraticCurveTo(-x,y,-x,y-r)
  shape.lineTo(-x,-y+r);shape.quadraticCurveTo(-x,-y,-x+r,-y)
  shape.lineTo(x-r,-y);shape.quadraticCurveTo(x,-y,x,-y+r)
  shape.lineTo(x,y-r);shape.quadraticCurveTo(x,y,x-r,y)
  const geo=new T.ExtrudeGeometry(shape,{depth:d,bevelEnabled:false,curveSegments:8})
  const {uv,position}=geo.attributes
  for(let i=0;i<position.count;i++)uv.setXY(i,position.getX(i)/w+.5,position.getY(i)/h+.5)
  return mesh(parent,geo,mat,0,0,z)
}

function phone(hand,sign){
  const prop=mountPhone(joint(hand),sign)
  const metal=new T.MeshStandardMaterial({color:0x525457,metalness:.52,roughness:.4})
  slab(prop,metal,55,110,5,6,-3)
  slab(prop,0x111315,54.5,109.6,5,1,-3.8)
  slab(prop,0x111417,54.5,109.6,5,1,2.9)
  const panel=slab(prop,glass(),51.6,101.2,3.7,.32,3.95)
  oval(prop,metal,0,52.7,4.1,5,.47,.34)
  oval(prop,0x273042,-8,52.7,4.1,.9,.9,.3)
  for(const x of [-1,1])mesh(prop,new T.BoxGeometry(1.1,x<0?12:8,2.2),metal,x*27.5,22,0)
  for(const y of [45,34]){
    oval(prop,metal,18,y,-4,5,5,1.3)
    oval(prop,0x080c12,18,y,-4.7,4,4,1)
  }
  // A pocket lip occludes the lower end while extracting or stowing.
  // Use the same plane in the shadow pass. Never clip the fingers.
  const hem=new T.Plane(),outside=new T.Vector3(.57*sign,.54,.62).normalize()
  const spine=hand.parent.parent.parent
  for(const piece of prop.children){
    piece.material=piece.material.clone()
    piece.material.clippingPlanes=[hem]
    piece.material.clipShadows=true
  }
  prop.userData.display=phoneDisplay(panel)
  prop.userData.expose=()=>{
    // A coat-relative opening, not a wipe travelling up the phone.
    spine.updateWorldMatrix(true,false)
    hem.set(outside,-137).applyMatrix4(spine.matrixWorld)
  }
  prop.visible=false
  return prop
}

export function inspectionGesture(actor,side='left',makePhone=phone){
  return phoneMotion(actor,side,makePhone)
}
