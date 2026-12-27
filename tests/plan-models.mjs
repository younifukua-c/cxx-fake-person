import assert from 'node:assert/strict'
import {chromium} from 'playwright-core'
import {playURL,outputFor} from './play-session.mjs'
import {mkdir} from 'node:fs/promises'

// Exercise the shipped loader, poses and meshes without opening a second
// WebGL context or generating thumbnails. This is a geometry check only.
const draw=process.argv.includes('--draw'),output=outputFor('plan-models')
if(draw)await mkdir(output,{recursive:true})
const browser=await chromium.launch({channel:'chrome',headless:true,args:draw?[]:['--disable-gpu','--disable-webgl']})
const shapes=new Set()
try{
  for(const id of ['zhou','dad','mom','gu']){
    const page=await browser.newPage()
    const errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,1400))})
    await page.route('**/model-probe',r=>r.fulfill({contentType:'text/html',body:'<body></body>'}))
    await page.goto(playURL+'/model-probe')
    const result=await page.evaluate(async({id,draw})=>{
      const T=await import('/three/three.module.js')
      const {newHousehold}=await import('/src/core/household.js')
      const {makeGait,actorScale}=await import('/src/core/gait.js')
      const {wardrobe}=await import('/src/render/miniature-fabric.js')
      const {dailyPortraits}=await import('/src/render/miniature-portrait.js')
      const {faceData}=await import('/src/render/miniature-head.js')
      const {castModel}=await import('/src/render/cast.js')
      const {planFigures}=await import('/src/render/plan-figures.js')
      const p=newHousehold(0).people[id].person
      Object.assign(p,{absent:false,visibility:1,x:0,y:0,heading:Math.PI/2,target:Math.PI/2,zone:'hall'})
      p.gait=makeGait(p,p.y)
      const scene=new T.Scene(),camera=new T.OrthographicCamera(-80,80,180,20,1,1000)
      camera.position.z=400
      camera.updateMatrixWorld()
      const node=new T.Group()
      scene.add(node)
      const actor=castModel(node,id,await faceData(),(await wardrobe([id],true,true))[id],await dailyPortraits())
      const close=planFigures(scene),uploads=new Set()
      const renderer=draw?new T.WebGLRenderer({antialias:true}):{initTexture(map){uploads.add(map)}}
      if(draw){
        renderer.setSize(768,640)
        document.body.append(renderer.domElement)
        scene.background=new T.Color(0x383631)
        const key=new T.DirectionalLight(0xffeed6,2.1)
        key.position.set(220,360,310)
        const fill=new T.DirectionalLight(0xb4dbff,1.2)
        fill.position.set(-260,220,-80)
        scene.add(key,fill,new T.HemisphereLight(0xbfdcf6,0xb48a70,1.24))
      }
      function step(scale){
        node.visible=true
        node.scale.setScalar(1)
        actor.update(p,.016)
        node.scale.setScalar(actorScale(p))
        close.pose(renderer,camera,scale,[node],[p],p.elapsed,{})
        scene.updateMatrixWorld(true)
        let scans=0,vertices=0
        scene.traverseVisible(mesh=>{
          if(!mesh.userData.palmFlex||!mesh.geometry?.attributes.tendon)return
          const pos=mesh.geometry.attributes.position
          if(!mesh.matrixWorld.elements.every(Number.isFinite)||!pos.array.every(Number.isFinite))throw Error('invalid hand')
          scans++
          vertices+=pos.count
        })
        return {scans,vertices,visible:node.visible}
      }
      await close.prepare(renderer,camera,[node],[p])
      const before=step(1.56),near=step(16)
      const back=step(1.56)
      const again=step(16)
      const {residentModel}=await import('/src/render/resident-model.js')
      const study=await residentModel(id,true,false)
      study.pose(p,p.elapsed,0,false,0,0)
      study.complexion(0,-1,p)
      study.motion(p,p.elapsed,{})
      study.finishHands?.(p)
      const face=study.face
      let daily
      scene.traverseVisible(mesh=>{
        if(mesh.isMesh&&mesh.name===face.name)daily=mesh
      })
      if(!daily||daily===face)throw Error('Missing independent face for '+id+' '+face.name)
      async function fingerprint(mesh){
        const {attributes,index}=mesh.geometry
        const hash=async attr=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',attr.array)))
          .map(x=>x.toString(16).padStart(2,'0')).join('')
        return {points:attributes.position.count,shape:await hash(attributes.position),
          uv:await hash(attributes.uv),triangles:index?await hash(index):null}
      }
      const identity=await fingerprint(daily),inspection=await fingerprint(face)
      if(draw){
        const palms=[]
        scene.traverseVisible(mesh=>{if(mesh.userData.palmFlex)palms.push(mesh)})
        window.focusHand=index=>{
          const palm=palms[index]
          const point=palm.localToWorld(new T.Vector3(0,-48,0))
          camera.position.copy(point).add(new T.Vector3(point.x<0?-220:220,220,320))
          camera.lookAt(point)
          Object.assign(camera,{top:30,bottom:-30,left:-36,right:36})
          camera.updateProjectionMatrix()
          renderer.render(scene,camera)
        }
        const portrait=new T.Scene()
        portrait.background=scene.background
        for(const item of scene.children)if(item.isLight)portrait.add(item.clone())
        portrait.add(study.root)
        window.focusFace=inspecting=>{
          const world=inspecting?portrait:scene
          const target=inspecting?face:daily
          world.updateMatrixWorld(true)
          const bounds=new T.Box3().setFromObject(target,true)
          const point=bounds.getCenter(new T.Vector3())
          const radius=bounds.getSize(new T.Vector3()).y*.93
          point.y-=radius*.12
          camera.position.copy(point).add(new T.Vector3(66,32,480))
          camera.lookAt(point)
          Object.assign(camera,{top:radius,bottom:-radius,left:-1.2*radius,right:1.2*radius,far:3000})
          camera.updateProjectionMatrix()
          renderer.render(world,camera)
        }
      }
      return {before,near,back,again,task:p.task,model:p.profile.appearance.model,study:study.study,identity,inspection}
    },{id,draw})
    if(draw)for(const i of [0,1]){
      await page.evaluate(i=>window.focusHand(i),i)
      await page.locator('canvas').screenshot({path:output+'/'+id+'-'+i+'.png'})
    }
    if(draw)for(const name of ['daily','study']){
      await page.evaluate(name=>window.focusFace(name==='study'),name)
      await page.locator('canvas').screenshot({path:output+'/'+id+'-'+name+'.png'})
    }
    console.log(id,result.study,result.task,result.near.vertices,result.identity.points,result.identity.shape)
    assert.deepEqual(errors,[])
    assert.equal(result.study,id)
    assert.deepEqual(result.identity,result.inspection)
    shapes.add(result.identity.shape)
    assert.deepEqual(result.before,result.near)
    assert.equal(result.near.scans,2)
    assert.ok(result.near.vertices>=2*5631)
    assert.equal(result.again.visible,id==='zhou')
    assert.deepEqual(result.back,result.near)
    assert.equal(result.model,id)
    assert.equal(result.again.vertices,result.near.vertices)
    await page.close()
  }
  assert.equal(shapes.size,4)
}finally{await browser.close()}
