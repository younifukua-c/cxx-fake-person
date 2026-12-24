import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'

// Render with the daily light and lens. Use the same pictures and head
// builders as cast.js without starting a night or changing a save.
const out=process.env.INSPECTION_OUTPUT||'E:/temp/Pineveil/DailyPortraits'
await mkdir(out,{recursive:true})
const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL||'chrome',headless:true})
try{
  const page=await browser.newPage({viewport:{width:1440,height:1400}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  await page.route('**/head-study',r=>r.fulfill({contentType:'text/html',body:'<link rel="icon" href="data:,"><body style="margin:0;background:#373533">'}))
  await page.goto('http://127.0.0.1:'+(process.env.PORT||2050)+'/head-study')
  const info=await page.evaluate(async()=>{
    const T=await import('/three/three.module.js')
    const {faceData,headSculpt}=await import('/src/render/miniature-head.js')
    const {dailyPortraits}=await import('/src/render/miniature-portrait.js')
    const [maps,makeHead]=await Promise.all([faceData(),dailyPortraits()])
    const scene=new T.Scene()
    const camera=new T.OrthographicCamera(-170,170,165,-165,1,10000)
    const renderer=new T.WebGLRenderer({alpha:true,antialias:true,preserveDrawingBuffer:true})
    renderer.setSize(1440,1400);renderer.setScissorTest(true)
    document.body.append(renderer.domElement)
    scene.add(new T.HemisphereLight(0xfff7f4,0xcc9780,.96))
    for(const [color,power,x,y,z] of [[0xffead5,2.49,1850,3110,2210],[0xc4d9ff,2.35,-1150,1300,-1970],[0xffce9d,.82,-2000,450,970]]){
      const light=new T.DirectionalLight(color,power)
      light.position.set(x,y,z);scene.add(light)
    }
    const ids=['mom','dad','zhou','gu']
    const meta=[]
    for(const [row,id] of ids.entries()){
      const old=new T.Group(),now=new T.Group()
      scene.add(old,now)
      headSculpt(old,id,maps)
      const update=makeHead(now,id,maps),face=now.getObjectByName('daily-face-'+id)
      const person={walking:false,gait:{turn:.1}}
      update(1.23,person);const blink=face.morphTargetInfluences[0]
      const smile=face.morphTargetInfluences[2]
      update(.4,person)
      const expression=Math.abs(smile-face.morphTargetInfluences[2])
      const texture=face.material.map.image.src||''
      if(id==='mom'||id==='dad'){
        const eyes=face.parent.children.find(node=>node.geometry?.hasAttribute('optical'))
        const lids=[1.1,1.18,1.23,1.28,1.42].map(time=>{
          update(time,person)
          const closed=face.morphTargetInfluences[0]
          if(eyes.material.uniforms.lid.value!==closed)throw Error('Lid shadow and blink out of sync')
          return closed
        })
        if(!(lids[0]===0&&lids[1]>.4&&lids[2]===1&&lids[3]>lids[1]&&lids[4]===0))
          throw Error(id+' should fully close both eyes, then reopen more slowly')
        update(.4,person)
      }
      if(id==='mom'){
        const {attributes,morphAttributes}=face.geometry
        const rest=attributes.position,grin=morphAttributes.position[2]
        const outward=[0,0]
        for(let i=0;i<rest.count;i++){
          const x=rest.getX(i),y=rest.getY(i),z=rest.getZ(i)
          if(Math.abs(x)<23||Math.abs(x)>35||y<12||y>24||z<67)continue
          const side=Number(x>0)
          if(grin.getY(i)>0&&grin.getZ(i)<0)
            outward[side]=Math.max(outward[side],Math.sign(x)*grin.getX(i))
        }
        if(outward.some(delta=>delta<.35))throw Error('Lip corners should move out, up and back together')
        update(.4,{...person,signal:{sign:'nod'}})
        if(face.morphTargetInfluences[2]<=smile)throw Error('Greeting should soften the resting expression')
        update(.4,person)
      }
      let valid=true
      now.traverse(o=>{
        if(o.geometry)for(const a of Object.values(o.geometry.attributes)){
          if(!a.array.every(Number.isFinite))valid=false
        }
      })
      meta.push({id,valid,blink,expression,texture,rest:face.morphTargetInfluences[0],vertices:face.geometry.attributes.position.count})
      for(const [i,a] of [0,0,.88,1.57,2.89].entries()){
        old.visible=!i;now.visible=!!i
        old.rotation.set(-.134,a,0,'YXZ')
        now.rotation.copy(old.rotation)
        renderer.setViewport(288*i,1050-350*row,288,350)
        renderer.setScissor(288*i,1050-350*row,288,350)
        camera.left=-136;camera.right=136;camera.updateProjectionMatrix()
        camera.position.set(0,2395,4500);camera.lookAt(0,75,0)
        renderer.render(scene,camera)
      }
      scene.remove(old,now)
    }
    return meta
  })
  await page.screenshot({path:out+'/daily-heads.jpg',quality:95})
  assert.deepEqual(errors,[])
  for(const row of info){
    assert.ok(row.valid&&row.vertices>10000&&row.blink>.9&&row.rest<.01,JSON.stringify(row))
    assert.ok(row.expression>.04,'No facial movement for '+row.id)
    if(row.id==='mom'||row.id==='dad')assert.ok(row.texture.endsWith('/art/inspect-'+row.id+'.webp'))
  }
  console.log('Daily portraits verified',info.map(r=>r.id).join(', '))
}finally{await browser.close()}
