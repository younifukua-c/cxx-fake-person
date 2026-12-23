import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'

// Check the transforms used by the lodge renderers at every frame, including
// frames a screenshot sequence can miss. Dimensions are in local rig units.
const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL||'chrome',headless:true})
try{
  const page=await browser.newPage()
  await page.goto('http://127.0.0.1:'+(process.env.PORT||2050)+'/art/interior.webp')
  const contact=await page.evaluate(async()=>{
    const {newHousehold}=await import('/src/core/household.js')
    const {actorRig}=await import('/src/render/actor-rig.js')
    const {grip}=await import('/src/render/actor-contacts.js')
    const {Group,Vector3,Line3}=await import('/three/three.module.js')
    const result=[]
    for(const fps of [15,60]){
      const world=newHousehold(0,true)
      const owner=world.people.dad.person
      const rig=actorRig(new Group(),owner.profile.appearance.model)
      const {rifle,limbs}=rig
      const point=(node,x=0,y=0,z=0)=>new Vector3(x,y,z).applyMatrix4(node.matrixWorld)
      const nearest=new Vector3(),grasp=new Vector3()
      let gap=0,clearance=Infinity,at,frames=0
      for(let i=0;i<fps*55;i++){
        world.tick(1/fps)
        rig.update(owner,i===0?.12:1/fps)
        rig.root.updateWorldMatrix(true,true)
        const hand=point(limbs[1].hand,...grip)
        const rail=new Line3(point(rifle,-236),point(rifle,295))
        gap=Math.max(gap,rail.closestPointToPoint(hand,true,grasp).distanceTo(hand))
        for(const {thigh,shin,boot} of limbs){
          for(const line of [new Line3(point(thigh),point(shin)),new Line3(point(shin),point(boot))]){
            for(let j=0;j<=20;j++){
              const v=line.at(j/20,new Vector3())
              const d=rail.closestPointToPoint(v,true,nearest).distanceTo(v)
              if(d<clearance){clearance=d;at=owner.elapsed}
            }
          }
        }
        frames++
      }
      result.push({fps,gap,clearance,at,frames})
    }
    return result
  })
  console.log(contact)
  for(const {gap,clearance} of contact){
    assert.ok(gap<.001,'Dominant hand lost the grip')
    assert.ok(clearance>80,'The prop entered the leg clearance envelope')
  }
}finally{await browser.close()}
