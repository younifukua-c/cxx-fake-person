import * as T from '/three/three.module.js'
import {joint,mesh,seam,oval,panel} from './sculpt.js'
import {finishSurface,surface} from './estate-surfaces.js'
import {batchFurniture} from './estate-batches.js'

// Dimensions are relative to the opening, with the shoulder of the bit
// facing the red knot. Both the preview and the lifted object use this key.
function keeperKey(root,metal){
  const bow=mesh(root,new T.TorusGeometry(.14,.022,14,64),metal,-.077,.256,0)
  bow.scale.y=.64
  const profile=[
    [.012,-.425],[.024,-.422],[.03,-.414],[.03,-.211],[.036,-.207],[.036,-.196],
    [.031,-.191],[.029,.059],[.038,.066],[.039,.076],[.033,.081],[.032,.112],
    [.048,.126],[.046,.14],[.026,.151],[.026,.18],[.012,.184]
  ]
  const shaft=new T.LatheGeometry(profile.map(p=>new T.Vector2(...p)),48)
  const {uv,position}=shaft.attributes
  // Ring spacing varies with the turned mouldings. Preserve an even wear
  // scale on the long shank rather than stretching one band between rings.
  for(let i=0;i<position.count;i++)uv.setXY(i,uv.getX(i)*.28,.64+position.getY(i)*1.32)
  mesh(root,shaft,metal,-.077,0,0)
  const bit=new T.Shape()
  bit.moveTo(0,0)
  for(const [x,y] of [[-.13,0],[-.13,-.03],[-.094,-.03],[-.094,-.084],
    [-.13,-.084],[-.13,-.106],[-.105,-.106],[-.105,-.144],[-.135,-.144],
    [-.135,-.166],[-.089,-.166],[-.089,-.146],[0,-.146]])bit.lineTo(x,y)
  bit.closePath()
  mesh(root,new T.ExtrudeGeometry(bit,{depth:.023,bevelSegments:3,bevelSize:.004,
    bevelThickness:.004}),metal,-.079,-.226,-.012)
  const cord=joint(root)
  const dyes=[0x781d14,0xa0392b,0x521613].map(tint=>surface('flax',{tint,normal:1.25,rough:1}))
  // Twist the plies in the local frame of each hanging cord.
  function twist(points){
    const path=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)))
    const steps=44,frames=path.computeFrenetFrames(steps,false)
    for(const [j,dye] of dyes.entries()){
      const knots=Array.from({length:steps+1},(_,i)=>{
        const u=i/steps,a=2*Math.PI*(j/3+u*6)
        return path.getPointAt(u).addScaledVector(frames.normals[i],.005*Math.cos(a))
          .addScaledVector(frames.binormals[i],.005*Math.sin(a)).toArray()
      })
      const ply=seam(cord,dye,.0056,knots)
      const tex=ply.geometry.attributes.uv
      for(let i=0;i<tex.count;i++)tex.setXY(i,tex.getX(i),tex.getY(i)*.08)
    }
  }
  for(const sign of [-1,1]){
    const x=sign<0?.118:.213,y=sign<0?-.058:-.12
    twist([[-.067,.342,-.031],[-.041,.389,-.021],[.038+.012*sign,.351,.029],
      [.084+.021*sign,.22,.024],[x,y,.012]])
    for(let i=-2;i<=2;i++){
      mesh(cord,new T.TorusGeometry(.025,.0068,7,20),dyes[(i+3)%3],x,y+i*.009,.012)
        .rotation.set(Math.PI*.5+.16*Math.sin(i),0,0)
    }
    for(let i=0;i<94;i++){
      const a=2.4*i,span=.005+.051*Math.sqrt(i/94),dx=span*Math.cos(a)
      const z=.012+span*Math.sin(a)
      const drop=.225+.034*Math.cos(4*i)+.012*Math.sin(7*i)
      const tail=seam(cord,dyes[i%3],.00165,[[x+dx*.23,y-.009,.012],[x+dx*.49,y-.068,z*.62],
        [x+dx*.84+.006*Math.sin(i),y-.144,z],[x+dx+.018+.009*Math.sin(a),y-drop,z]])
      const {position:p,uv:chart}=tail.geometry.attributes
      for(let j=0;j<p.count;j++){
        const u=chart.getX(j),tip=T.MathUtils.smoothstep(u,.62,1)
        p.setY(j,p.getY(j)-tip*.002*Math.cos(chart.getY(j)*Math.PI*2))
        chart.setY(j,chart.getY(j)*.065)
      }
    }
  }
  for(let i=-2;i<=2;i++)mesh(cord,new T.TorusGeometry(.034,.009,7,20),dyes[(i+3)%3],
    -.063+i*.012,.345,.002).rotation.set(.27,Math.PI*.5+i*.12,0)
  twist([[-.03,.344,.04],[-.1,.31,.015],[-.11,.198,-.02],[-.061,.14,.04],
    [.073,.114,.029],[.095,.126,.028],[.1,.145,.014]])
  for(let i=0;i<5;i++)mesh(cord,new T.TorusGeometry(.048,.008,10,32),dyes[i%3],
    -.077,.135+.011*i,.001).rotation.set(Math.PI/2,.16,i*.16)
  batchFurniture([{root:cord}])
}

function badge(root,metal,backing){
  const disc=new T.CylinderGeometry(.31,.31,.023,80).rotateX(Math.PI/2)
  mesh(root,disc,metal,0,0,.021)
  mesh(root,new T.TorusGeometry(.303,.008,10,88),metal,0,0,.034)
  // Cut a soft outline out of the original worn backing. Leave the brass
  // face unobscured as the observer tips the patch towards the light.
  const geo=new T.CircleGeometry(.365,96)
  const p=geo.attributes.position
  for(let i=1;i<p.count;i++){
    const a=(i-1)*Math.PI/48
    const r=.365+.022*Math.sin(5*a)+.012*Math.sin(11*a)
    p.setXYZ(i,r*Math.cos(a),r*Math.sin(a)*1.06,-.014+.024*Math.sin(7*a))
  }
  geo.computeVertexNormals()
  mesh(root,geo,backing,0,0,-.003)
  for(let i=0;i<4;i++){
    const a=i*Math.PI/2
    oval(root,metal,.27*Math.cos(a),.27*Math.sin(a),.036,.018,.018,.012)
  }
}

export function keepsake(parent,atlas,{id,tile},metal,backing){
  const object=joint(parent)
  function imprint(geometry,x,y,w,h,z){
    const uv=geometry.attributes.uv
    for(let i=0;i<uv.count;i++){
      uv.setXY(i,((tile%2)+x+w*uv.getX(i))/2,(1-(tile>>1)+1-y-h*(1-uv.getY(i)))/2)
    }
    const face=new T.MeshStandardMaterial({map:atlas,roughness:.62,side:T.DoubleSide})
    return mesh(object,geometry,face,0,0,z)
  }
  if(id==='patch'){
    badge(object,metal,backing)
    imprint(new T.CircleGeometry(.3,88),.22,.209,.402,.421,.034)
  }else if(id==='key'){
    keeperKey(object,metal)
  }else if(id==='phone'){
    panel(object,0x161418,0,0,0,.45,.84,.022,.02)
    imprint(new T.PlaneGeometry(.412,.767),.37,.109,.299,.77,.036)
  }else{
    const note=new T.PlaneGeometry(.87,.78,32,16)
    const p=note.attributes.position
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),y=p.getY(i)
      p.setZ(i,.092*Math.abs(x+.027)+.071*Math.abs(y-.037)-.012*Math.cos(x*13+y*6))
    }
    note.computeVertexNormals()
    imprint(note,.142,.144,.72,.72,.003)
  }
  return object
}

export const agedBrass=()=>finishSurface('brass',0xb88748)
export function wornCloth(){
  const cloth=surface('flax',{tint:0x706347,normal:.7})
  cloth.side=T.DoubleSide
  return cloth
}
