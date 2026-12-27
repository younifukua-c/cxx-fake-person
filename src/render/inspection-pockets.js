import * as T from '/three/three.module.js'
import {joint,mesh,panel} from './sculpt.js'
import {agedBrass,foldedPaper,keepsake,wornCloth} from './inspection-keepsakes.js'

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

function makeKit(kit,fabric,items){
  const scene=new T.Scene(),root=joint(scene,-.5)
  const fabricLayer=joint(root)
  const metal=kit.areas.some(a=>a[4]==='key'||a[4]==='patch')?agedBrass():null
  const backing=metal?wornCloth():null
  const brass=metal&&{name:'forged',materials:[metal]}
  const linen=backing&&{name:'flax',materials:[backing]}
  let page
  const camera=new T.OrthographicCamera(-.5,.5,.5,-.5,.01,5)
  camera.position.z=2
  const key=new T.DirectionalLight(0xffdfb4,1.72)
  key.position.set(-.68,.8,1.2)
  scene.add(new T.HemisphereLight(0xfff2d5,0xd6e2f9,1.76),key)
  cloth(fabricLayer,fabric,kit.tile,[0,0,1,1],0)(.024)
  const zip=kit.id==='satchel'?zipper(fabricLayer):null
  const pockets=kit.areas.map(([l,t,r,b],index)=>{
    // Recess behind the mouth. As the lip rolls towards the player
    // the item rises out from behind it, with no underlying evidence tag.
    const lining=new T.MeshStandardMaterial({color:0x190e09,roughness:1})
    const pocket=joint(fabricLayer)
    panel(pocket,lining,(l+r)/2,.5-(t+b)/2,.029,r-l-.012,b-t-.01,.004,.004)
    const roll=cloth(pocket,fabric,kit.tile,[l,t,r,b],.04)
    const item=joint(root,(l+r)/2,.5-t,.034)
    const scale=Math.min(r-l,.26)
    item.scale.setScalar(scale)
    let prop,previous
    return (selected,open,zipDistance,state,raised)=>{
      const chosen=index===selected?.pocket
      const fold=chosen?open:zip&&!index?zipDistance*.63:0
      if(previous!==fold)roll(.025,fold)
      previous=fold
      item.visible=chosen
      if(!chosen)return
      if(selected.id==='sprig')page??={name:'paper',materials:[foldedPaper(items,selected.tile)]}
      prop??=keepsake(item,items,selected,metal,backing,page?.materials[0])
      prop.name=selected.id
      const lift=(state.held?state.fromLift:state.lift)??0
      const y=.5-t+scale*(open*.68-.41)+lift*.18
      item.position.set(lerp((l+r)/2,.5,raised),lerp(y,0,raised),lerp(.034+.12*lift,.29,raised))
      item.scale.setScalar(lerp(scale,.89,raised))
      item.rotation.z=-.11*open*(1-raised)
      prop.rotation.set(lerp(.28*open,clamp(state.pitch??0,-.94,.94),raised),
        (state.yaw??0)*raised,selected.id==='key'?-.06:0)
    }
  })
  let lastZip
  function focus(id,yaw){
    if(id==='sprig')return page
    if(id==='patch'&&Math.cos(yaw)<0)return linen
    return brass
  }
  return {scene,camera,backing,metal,focus,update(state,t){
    const {zip:progress}=state.search
    const selected=state.held??state.search.selected
    const open=state.still?1:smoothstep(t-state.opened,0,.32)
    const raised=!state.held?0:state.still?1:smoothstep(t-state.raised,0,.43)
    if(lastZip!==progress)zip?.(progress)
    lastZip=progress
    fabricLayer.position.y=-1.12*raised
    fabricLayer.visible=raised<1
    for(const update of pockets)update(selected,open,progress,state,raised)
    root.rotation.y=state.tilt*.09*(1-raised)
    root.rotation.x=(-.025-.045*progress)*(1-raised)
    return state.held?raised===1:!selected||open===1
  }}
}

// Reuse the live renderer after the actor has been copied to the stage.
// No extra WebGL context, character upload or second world simulation.
export function inspectionPockets(renderer){
  const cache=new Map()
  let fabric,items
  return (state,t,width)=>{
    if(!state?.canvas.isConnected)return
    const {canvas,search}=state
    const {kit}=search
    fabric??=atlas('/art/search-kit.webp')
    items??=atlas('/art/search-finds.webp')
    if(!fabric.image||!items.image)return
    if(!cache.has(kit.id))cache.set(kit.id,makeKit(kit,fabric,items))
    const model=cache.get(kit.id)
    const surface=renderer.domElement
    const n=clamp(Math.min(surface.width,surface.height),1,width??Math.max(800,Math.ceil(surface.width*.26)))
    const {backing,metal}=model
    const scan=model.focus((state.held??search.selected)?.id,state.yaw??0)
    const focused=state.held&&scan
    const material=metal??scan?.materials[0]
    const key=[n,search.zip,search.selected?.pocket,state.tilt,state.lift,state.held?.id,state.yaw,state.pitch,
      material?.map.id,material?.normalMap.id,material?.roughnessMap.id,material?.map.image?.width,material?.normalMap.image?.width,
      material?.roughnessMap.image?.width,backing?.map.id,backing?.normalMap.id,backing?.roughnessMap.id,
      backing?.map.image?.width,backing?.normalMap.image?.width,
      backing?.roughnessMap.image?.width,state.still].join('/')
    if(state.last===key&&state.settled)return focused
    const settled=model.update(state,t)
    const viewport=renderer.getViewport(new T.Vector4()),scissor=renderer.getScissor(new T.Vector4())
    const test=renderer.getScissorTest()
    try{
      renderer.setViewport(0,0,n,n)
      renderer.setScissor(0,0,n,n)
      renderer.setScissorTest(true)
      renderer.render(model.scene,model.camera)
      if(canvas.width!==n)canvas.width=canvas.height=n
      const ctx=canvas.getContext('2d')
      ctx.clearRect(0,0,canvas.width,canvas.height)
      ctx.drawImage(surface,0,surface.height-n,n,n,0,0,canvas.width,canvas.height)
      state.last=key
      state.settled=settled
      if(!state.ready){
        state.ready=true
        canvas.dataset.ready='true'
      }
    }finally{
      renderer.setViewport(viewport)
      renderer.setScissor(scissor)
      renderer.setScissorTest(test)
    }
    return focused
  }
}
