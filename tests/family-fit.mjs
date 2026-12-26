import assert from 'node:assert/strict'
import {writeFile} from 'node:fs/promises'

// Calibrate silhouettes with the actual cast, bone rig, daily shader and
// world projection. A neutral stage separates physique from set dressing.
export async function familyFit(page,url,out,report){
  await page.route('**/fit-study',r=>r.fulfill({contentType:'text/html',body:'<link rel="icon" href="data:,"><body>'}))
  await page.goto(url+'fit-study')
  await page.evaluate(async()=>{
    const T=await import('/three/three.module.js')
    const {cast}=await import('/src/render/cast.js')
    const {newHousehold}=await import('/src/core/household.js')
    const {actorScale}=await import('/src/core/gait.js')
    const {yard}=await import('/src/core/grounds.js')
    const family=newHousehold(0)
    const group=['zhou','dad','mom','gu'].map(id=>family.people[id])
    const figures=await cast()
    const scene=new T.Scene()
    scene.background=new T.Color(0x575959)
    scene.add(new T.HemisphereLight(0xfff7f4,0xcc9780,1.1))
    for(const [color,power,x,y,z] of [[0xffead5,2.49,1850,3110,2210],[0xc4d9ff,2.35,-1150,1300,-1970],[0xffce9d,.82,-2000,450,970]]){
      const light=new T.DirectionalLight(color,power)
      light.position.set(x,y,z)
      scene.add(light)
    }
    const camera=new T.OrthographicCamera(-248,248,139.5,-139.5,1,10000)
    const floor=new T.Mesh(new T.PlaneGeometry(2000,2000),new T.MeshStandardMaterial({color:0x6f706e}))
    floor.rotation.x=-Math.PI/2
    floor.receiveShadow=true
    scene.add(floor)
    window.compare=(w,h,yaw,pitch)=>{
      camera.position.set(0,pitch+122,4500)
      camera.lookAt(0,122,0)
      const persons=group.map(actor=>{
        actor.relocate(yard,'yard',[560,500],yaw)
        return Object.assign(actor.person,{elapsed:.42,gesture:'idle',visibility:1})
      })
      let png
      figures.world(persons,[],(renderer,nodes)=>{
        renderer.setSize(w,h,false)
        nodes.forEach((node,i)=>{
          scene.add(node)
          node.position.set((i-1.5)*119,0,0)
          node.scale.setScalar(actorScale(persons[i]))
        })
        renderer.render(scene,camera)
        png=renderer.domElement.toDataURL()
      })
      return png
    }
  })
  for(const [name,heading,pitch] of [['level',Math.PI/2,0],['daily',1.83,2320],['side',.23,2320]]){
    const {width:w,height:h}=report.viewport
    const data=await page.evaluate(args=>window.compare(...args),[w,h,heading,pitch])
    const bytes=Buffer.from(data.split(',')[1],'base64')
    assert.deepEqual([bytes.readUInt32BE(16),bytes.readUInt32BE(20)],[w,h])
    await writeFile(out+'/'+name+'.png',bytes)
    report.frames[name]={heading,pitch,w,h}
    console.log(name,w,h)
  }
}
