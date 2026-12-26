import * as T from '/three/three.module.js'
import {joint,mesh,panel,seam} from './sculpt.js'

const {lerp,clamp,smoothstep}=T.MathUtils
const atlas=url=>{
  const map=new T.TextureLoader().load(url)
  map.colorSpace=T.SRGBColorSpace
  return map
}
// All coordinates are fractions of the tailored front, including the
// existing search rectangles. Depth is positive toward the observer.
function cloth(parent,map,tile,[l,t,r,b],z){
  const geo=new T.PlaneGeometry(r-l,b-t,36,28)
  const uv=geo.attributes.uv
  const offsetX=tile%2,offsetY=1-(tile>>1)
  for(let i=0;i<uv.count;i++){
    uv.setXY(i,(offsetX+lerp(l,r,uv.getX(i)))/2,(offsetY+lerp(1-b,1-t,uv.getY(i)))/2)
  }
  const mat=new T.MeshStandardMaterial({map,roughness:.83,side:T.DoubleSide})
  const o=mesh(parent,geo,mat,(l+r)/2,.5-(t+b)/2,z)
  const p=geo.attributes.position,flat=p.clone()
  return (height,lift=0)=>{
    for(let i=0;i<p.count;i++){
      const u=flat.getX(i)/(r-l)+.5,v=flat.getY(i)/(b-t)+.5
      const edge=Math.sin(u*Math.PI),fold=lift*v*v*edge
      p.setY(i,flat.getY(i)-.044*fold)
      p.setZ(i,height*edge*Math.sin(v*Math.PI)+.047*fold)
    }
    p.needsUpdate=true
    geo.computeVertexNormals()
  }
}

function zipper(group){
  const tape=new T.MeshStandardMaterial({color:0x37291c,roughness:.86})
  const brass=new T.MeshStandardMaterial({color:0xd5a25d,roughness:.38,metalness:.45})
  const edge=joint(group,.36,.071,.095)
  panel(edge,tape,.16,0,0,.353,.028,.004,.004)
  const n=40,teeth=new T.InstancedMesh(new T.BoxGeometry(.0056,.008,.005),brass,2*n)
  edge.add(teeth)
  const pull=joint(edge)
  panel(pull,brass,0,0,.011,.036,.029,.006,.005)
  panel(pull,brass,0,-.027,.02,.022,.057,.007,.003)
  panel(pull,tape,0,-.04,.026,.009,.019,.002,.002)
  const matrix=new T.Matrix4()
  return progress=>{
    pull.position.x=.32*progress
    pull.rotation.z=-.23+.44*progress
    for(let i=0;i<n;i++){
      const u=i/(n-1),gap=.004+.014*Math.sin(Math.PI*u)*smoothstep(progress-u,0,.2)
      for(let j=0;j<2;j++)teeth.setMatrixAt(i*2+j,matrix.makeTranslation(u*.32,j?gap:-gap,.009))
    }
    teeth.instanceMatrix.needsUpdate=true
  }
}

// The evidence atlas supplies the original surface markings only. A brass
// ring, phone bezel or folded corner must rise above the moving pocket lip.
function keepsake(parent,map,{id,tile}){
  const object=joint(parent)
  const brass=new T.MeshStandardMaterial({color:0x996b37,roughness:.36,metalness:.42})
  const face=new T.MeshStandardMaterial({map,roughness:.54,side:T.DoubleSide})
  function imprint(geometry,x,y,w,h,z){
    const uv=geometry.attributes.uv
    for(let i=0;i<uv.count;i++){
      uv.setXY(i,((tile%2)+x+w*uv.getX(i))/2,(1-(tile>>1)+1-y-h*(1-uv.getY(i)))/2)
    }
    return mesh(object,geometry,face,0,0,z)
  }
  if(id==='patch'){
    panel(object,0x302f21,0,-.05,0,.64,.71,.024,.019)
    mesh(object,new T.TorusGeometry(.286,.022,8,48),brass,0,0,.044)
    imprint(new T.CircleGeometry(.286,48),.228,.218,.434,.434,.048)
  }else if(id==='key'){
    mesh(object,new T.TorusGeometry(.14,.035,10,40),brass,0,.22,0)
    panel(object,brass,0,-.14,0,.075,.47,.024,.018)
    for(const y of [-.32,-.24])panel(object,brass,-.06,y,0,.117,.053,.026,.008)
    seam(object,0x8f281f,.027,[[.1,-.04,0],[.08,.21,-.02],[0,.38,0],[.16,.19,.06],[.23,-.14,0]])
  }else if(id==='phone'){
    panel(object,0x161418,0,0,0,.45,.84,.022,.02)
    imprint(new T.PlaneGeometry(.412,.767),.37,.109,.299,.77,.036)
  }else{
    const note=new T.PlaneGeometry(.87,.78,16,4)
    const p=note.attributes.position
    for(let i=0;i<p.count;i++)p.setZ(i,.048*Math.abs(p.getX(i))+.042*Math.abs(p.getY(i)))
    note.computeVertexNormals()
    imprint(note,.142,.144,.72,.72,.003)
  }
  return object
}

function makeKit(kit,fabric,items){
  const scene=new T.Scene(),root=joint(scene,-.5)
  const camera=new T.OrthographicCamera(-.5,.5,.5,-.5,.01,5)
  camera.position.z=2
  const key=new T.DirectionalLight(0xffdfb4,1.72)
  key.position.set(-.68,.8,1.2)
  scene.add(new T.HemisphereLight(0xfff2d5,0xd6e2f9,1.76),key)
  cloth(root,fabric,kit.tile,[0,0,1,1],0)(.024)
  const zip=kit.id==='satchel'?zipper(root):null
  const pockets=kit.areas.map(([l,t,r,b],index)=>{
    // Recess behind the mouth. As the lip rolls towards the player
    // the item rises out from behind it, with no underlying evidence tag.
    const lining=new T.MeshStandardMaterial({color:0x190e09,roughness:1})
    const pocket=joint(root)
    panel(pocket,lining,(l+r)/2,.5-(t+b)/2,.029,r-l-.012,b-t-.01,.004,.004)
    const roll=cloth(pocket,fabric,kit.tile,[l,t,r,b],.04)
    const item=joint(pocket,(l+r)/2,.5-t,.034)
    const scale=Math.min(r-l,.26)
    item.scale.setScalar(scale)
    let prop
    return (selected,open,zipDistance)=>{
      const chosen=index===selected?.pocket
      roll(.025,chosen?open:zip&&!index?zipDistance*.63:0)
      item.visible=chosen
      if(!chosen)return
      prop??=keepsake(item,items,selected)
      item.position.y=.5-t+scale*(open*.68-.41)
      item.rotation.z=-.11*open
      prop.rotation.x=.28*open
    }
  })
  return {scene,camera,update(state,t){
    const {zip:progress,selected}=state.search
    const open=smoothstep(t-state.opened,0,.32)
    zip?.(progress)
    for(const update of pockets)update(selected,open,progress)
    root.rotation.y=state.tilt*.09
    root.rotation.x=-.025-.045*progress
  }}
}

// Reuse the live renderer after the actor has been copied to the stage.
// No extra WebGL context, character upload or second world simulation.
export function inspectionPockets(renderer){
  const cache=new Map()
  let fabric,items
  return (state,t)=>{
    if(!state?.canvas.isConnected)return
    const {canvas,search}=state
    const {kit}=search
    fabric??=atlas('/art/search-kit.webp')
    items??=atlas('/art/search-finds.webp')
    if(!fabric.image||!items.image)return
    if(!cache.has(kit.id))cache.set(kit.id,makeKit(kit,fabric,items))
    const model=cache.get(kit.id)
    const key=[search.zip,search.selected?.pocket,state.tilt].join('/')
    if(state.last===key&&state.settled)return
    model.update(state,t)
    const surface=renderer.domElement,n=clamp(Math.min(surface.width,surface.height),1,800)
    const viewport=renderer.getViewport(new T.Vector4()),scissor=renderer.getScissor(new T.Vector4())
    const test=renderer.getScissorTest()
    try{
      renderer.setViewport(0,0,n,n)
      renderer.setScissor(0,0,n,n)
      renderer.setScissorTest(true)
      renderer.render(model.scene,model.camera)
      const ctx=canvas.getContext('2d')
      ctx.clearRect(0,0,canvas.width,canvas.height)
      ctx.drawImage(surface,0,surface.height-n,n,n,0,0,canvas.width,canvas.height)
      state.last=key
      state.settled=!search.selected||t-state.opened>=.32
      if(!state.ready){
        state.ready=true
        canvas.dataset.ready='true'
      }
    }finally{
      renderer.setViewport(viewport)
      renderer.setScissor(scissor)
      renderer.setScissorTest(test)
    }
  }
}
