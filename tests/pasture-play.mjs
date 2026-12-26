import assert from 'node:assert/strict'
import {atPen} from '../src/core/estate-layout.js'
import {dairyPen,flock} from '../src/core/livestock.js'
import {fruitTrees,treeStand} from '../src/core/orchard.js'
import {survey} from './ground-input.mjs'

// Stage only the starting position and carried object in this temporary
// campaign. Approach, pick, turn, perform and settle use normal game input.
export async function pasturePlay(page,report){
  const records=report.care=[]
  async function position(at,carry){
    await page.evaluate(async({at,carry,treeId})=>{
      const {moveZone}=await import('/src/core/grounds.js')
      const {takeFeed}=await import('/src/core/livestock.js')
      const s=farm.state(),p=farm.player()
      farm.dismiss()
      moveZone(farm.controller,'yard',at,0)
      farm.room.homestead()
      if(carry==='cup'){
        const {setMoisture}=await import('/src/core/orchard-care.js')
        setMoisture(s.life,treeId,s.day,55)
        const cup=s.life.drinking.cups.find(c=>c.place==='kitchen')
        if(!cup)throw Error('No cup on shelf')
        Object.assign(cup,{holder:p.id,place:'hand',ml:300,zone:p.zone,x:null,y:null})
        p.cupId=cup.id
      }else{
        if(!takeFeed(s.life,s.day,carry))throw Error('No feed available')
        p.feedCarry=carry
      }
    },{at,carry,treeId:fruitTrees[0].id})
  }
  async function click(point,expected){
    const xy=await survey(page,'yard',point)
    await page.mouse.move(xy[0]-7,xy[1])
    await page.mouse.move(...xy)
    const title=await page.locator('#stage').getAttribute('title')
    console.log('target',title)
    assert.match(title??'',expected)
    await page.mouse.click(...xy)
    return title
  }
  for(const [kind,b,expected] of [['hay',dairyPen,/奶牛.*添草/],['grain',flock[4],/鸭子.*碎谷/]]){
    await position(atPen(12,271),kind)
    const [x,y]=atPen(b.x,b.z)
    const label=await click([x,y-(b.h?b.h*.46:90)],expected)
    await page.waitForFunction(kind=>farm.player().active?.chore===(kind==='hay'?'feed':'scatter'),kind,{timeout:20000})
    const id=b.id??'cow'
    await page.waitForFunction(id=>farm.state().life.animals?.[id]?.hunger<32&&!farm.player().feedCarry,id,{timeout:16000})
    const result=await page.evaluate(id=>({hunger:farm.state().life.animals[id].hunger,at:[farm.player().x,farm.player().y]}),id)
    records.push({label,...result})
  }
  const tree=fruitTrees[0],[u,v]=treeStand(tree)
  await position([u+84,v+23],'cup')
  const label=await click([tree.x,tree.y-16],/浇树根/)
  await page.waitForFunction(()=>farm.player().active?.rootWater>0,null,{timeout:16000})
  const before=await page.evaluate(id=>farm.state().life.rootZone?.trees?.[id]?.moisture??72,tree.id)
  await page.waitForFunction(()=>!farm.player().active)
  const result=await page.evaluate(id=>({
    moisture:farm.state().life.rootZone.trees[id].moisture,
    ml:farm.state().life.drinking.cups.find(c=>c.holder===farm.player().id).ml
  }),tree.id)
  assert.equal(result.ml,0)
  assert.ok(result.moisture>=before+2.99)
  records.push({label,before,...result})
  console.log('pasture',records)
}
