import * as T from '/three/three.module.js'
import {group} from './estate-craft.js'

const tau=2*Math.PI
const {cos,sin}=Math
// Use the same winding for both panels. Mirroring positions without
// mirroring the tangents used to put one curtain in permanent shadow.
function panel(sign,x,top,drop){
  const geo=new T.PlaneGeometry(1,1,88,53)
  const {position:p,uv}=geo.attributes
  const colors=new T.BufferAttribute(new Float32Array(3*p.count),3)
  function fold(u,t){
    const edge=sin(t*Math.PI),pinch=Math.exp(-37*(t-.63)**2)
    const wave=.078*sin(t*9+u*4)+.054*cos(13*u+4*t+sign)
    const phase=tau*(4*u+wave*edge+.11*sin(7*u+sign)+.056*t*sin(11*u))
    const ridge=cos(phase)+.13*sin(2*phase+.51)
    const width=39-25*pinch+4*t
    const xx=x+sign*(pinch*6+3*edge)+(u-.5)*width
    const yy=top-t*(drop+1.31*ridge+2.48*cos(u*8+sign))-.92*(1-t)*sin(4*tau*u)**2
    const zz=29+(3.21-1.97*pinch)*ridge+3.2*edge+1.35*sin(3*phase/5+t)+1.5*t*t
    return [xx,yy,zz,ridge]
  }
  for(let i=0;i<p.count;i++){
    const u=uv.getX(i),t=1-uv.getY(i)
    const [xx,yy,zz,ridge]=fold(u,t)
    const valley=.74+.26*ridge
    const stitch=t>.968||u<.018||u>.982 ? .68 : 1
    colors.setXYZ(i,valley*stitch,valley*stitch,valley*stitch)
    uv.setXY(i,u*.59,t*1.4)
    p.setXYZ(i,xx,yy,zz)
  }
  geo.computeVertexNormals()
  geo.setAttribute('color',colors)
  return {geo,fold}
}

function fringe(){
  const g=new T.CylinderGeometry(1.25,2.9,7.4,84,8)
  const p=g.attributes.position
  for(let i=0;i<p.count;i++){
    const y=p.getY(i),t=(3.7-y)/7.4,theta=Math.atan2(p.getX(i),p.getZ(i))
    const yarn=Math.sin(28*theta+.4*t)
    const radius=1-.14*Math.sin(t*Math.PI)+.08*yarn
    p.setXYZ(i,p.getX(i)*radius+.64*t*t,y+.42*t*yarn,p.getZ(i)*radius)
  }
  g.computeVertexNormals()
  return g
}

function fabric(surfaces){
  if(surfaces.damask)return
  const cloth=surfaces.linen.clone()
  cloth.name='Parlour • woven damask'
  cloth.side=T.DoubleSide
  cloth.vertexColors=true
  cloth.emissive.setHex(0x652e14)
  cloth.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <emissivemap_fragment>',`
      #include <emissivemap_fragment>
      totalEmissiveRadiance*=vColor.rgb*vColor.rgb;
    `)
  }
  cloth.emissiveMap=cloth.map
  surfaces.damask=cloth
}

// Spread the pleats along the track. The inner hem reaches the middle
// while the outer hem stays on its jamb even as the tie-back lets go.
function spread(geo,side,x,w,top,drop){
  const pos=geo.attributes.position,rest=pos.array.slice()
  const shifts=new Float32Array(pos.count)
  const edge=x+side*(w/2+3)
  for(let i=0;i<pos.count;i++){
    const t=(top-pos.getY(i))/drop,pinch=Math.exp(-37*(t-.63)**2)
    const centre=edge+side*(pinch*6+3*sin(t*Math.PI))
    const width=39-25*pinch+4*t
    const u=side*(pos.getX(i)-centre)/width+.5
    shifts[i]=x+side*(.15+u*(w/2+20))-pos.getX(i)
  }
  geo.computeBoundingSphere()
  geo.boundingSphere.radius+=w/2
  return openness=>{
    for(let i=0;i<pos.count;i++)pos.setX(i,rest[i*3]+shifts[i]*(1-openness))
    pos.needsUpdate=true
    geo.computeVertexNormals()
  }
}

export function hangCurtains(a,p,x,top,w,low){
  const {piece,rod,oval,surfaces}=a
  const brass=0xaf8447,bronze=0x64422a
  const length=w/2+29,z=29
  const updates=[]
  fabric(surfaces)
  const tassel=fringe()
  const loop=new T.TorusGeometry(3.6,.52,6,20)
  rod(p,'brass',brass,[x-length,top,z],[x+length,top,z],2.55)
  for(const side of [-1,1]){
    const u=x+side*(length-3),edge=x+side*(w/2+3)
    rod(p,'brass',bronze,[u,top,0],[u,top,z],1.85)
    rod(p,'brass',brass,[u,top,0],[u,top,3],7)
    oval(p,'brass',brass,x+side*(length+3),top,z,4.7,3.5,3.5)
    const drop=top-4-low-5
    const {geo,fold}=panel(side,edge,top-4,drop)
    geo.name='Window curtain'
    updates.push(spread(geo,side,x,w,top-4,drop))
    piece(p,geo,'damask',0x9a5935,0,0,0,1,1,1)
    // Pinch pleats and a separate piped hem follow the actual fold path.
    for(let j=0;j<=4;j++){
      const [px,py,pz]=fold(j/4,0)
      const ring=group(p,px)
      const end=x+side*((side===1?j:4-j)/4*(w/2+20)+.15)
      updates.push(open=>ring.position.x=px*open+end*(1-open))
      piece(ring,loop,'brass',brass,0,top,z,1,1,1,0,Math.PI/2)
      rod(ring,'brass',bronze,[0,top-3,z],[0,py-1,pz],.84)
    }
    const knot=group(p)
    updates.push(open=>knot.visible=open>.93)
    function pipe(path,r,c,tie=false){
      const trim=new T.TubeGeometry(new T.CatmullRomCurve3(path),path.length*2,r,5,false)
      if(!tie)updates.push(spread(trim,side,x,w,top-4,drop))
      piece(tie?knot:p,trim,'linen',c,0,0,0,1,1,1)
    }
    const path=(n,f)=>Array.from({length:n+1},(_,i)=>{
      const [xx,yy,zz]=f(i/n)
      return new T.Vector3(xx,yy,zz+.24)
    })
    pipe(path(48,t=>fold(side===1 ? .023 : .977,t)),.31,0xe4ac66)
    pipe(path(61,u=>fold(u,.96)),.28,0xe0ab6d)
    const [tx,ty]=fold(.5,.63)
    for(const dy of [-.7,.7]){
      const points=path(28,t=>[tx+8.6*cos(tau*t),ty+dy+side*1.4*cos(tau*t),32.2+4.5*sin(tau*t)])
      pipe(points,.82,0xc59552,true)
    }
    const tip=tx-side*4
    pipe(path(12,t=>[tx+(tip-tx)*t+side*1.7*sin(t*Math.PI),ty-13*t,36.8+t*1.7]),.52,brass,true)
    oval(knot,'brass',brass,tip,ty-13,39,1.67,1.91,1.67)
    piece(knot,tassel,'linen',0xba8852,tip,ty-17.5,39,1,1,1,0,side*1.54)
    for(const dy of [14.66,15.14])
      rod(knot,'brass',0xc9965a,[tip,ty-dy,39],[tip,ty-dy-.29,39],2.91)
  }
  let previous=1
  return open=>{
    if(previous===open)return
    for(const update of updates)update(open)
    previous=open
  }
}

// Keep cloth away from dishes, taps and the hanging cabinet doors.
export function kitchenBlind(a,p,x,top,width,low){
  const roller=group(p,x,top,19)
  a.rod(roller,'wood',0x654029,[-width/2-3,0,0],[width/2+3,0,0],3)
  const blind=group(roller,0,0,3)
  const drop=top-low
  const sheet=new T.PlaneGeometry(width,drop,22,44)
  const pos=sheet.attributes.position
  for(let i=0;i<pos.count;i++)pos.setZ(i,.9*sin(pos.getY(i)*.48)+.4*cos(pos.getX(i)*.17))
  sheet.computeVertexNormals()
  a.piece(blind,sheet,'drape',0xddc190,0,-drop/2,0,1,1,1)
  const rail=group(roller)
  a.beam(rail,'wood',0x946438,0,0,3,width,3,4)
  return open=>{
    blind.scale.y=1-.94*open
    rail.position.y=-drop*blind.scale.y
  }
}
