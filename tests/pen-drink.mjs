import assert from 'node:assert/strict'
import {atPen} from '../src/core/estate-layout.js'
import {original} from './estate-native.mjs'

export async function penDrink(p,out,report){
  await p.evaluate(async([x,y])=>{
    const {setEnvironment}=await import('/src/core/environment-preview.js')
    const s=farm.state(),room=farm.room
    setEnvironment(s,'weather','clear')
    farm.day()
    room.homestead()
    room.zoom(2.7/room.frame().scale,0,0)
    const f=room.frame().yard
    room.pan(836-f.x-x*f.scale,470-f.y-y*f.scale)
  },atPen(30,-102))
  await p.waitForFunction(()=>{
    const life=farm.state().life
    return life.penRound>=2&&!life.penSips&&Object.values(life.animals).every(a=>!a.thirst)
  },null,{timeout:50000})
  await p.evaluate(async()=>{
    const {herd,setAnimal}=await import('/src/core/animal-needs.js')
    const life=farm.state().life
    life.penWater={tub:21,tank:42,open:false}
    for(const a of herd)setAnimal(life,a.id,'thirst',12.5)
    window.stopSip=4.41
    window.sipTrace=[]
  })
  for(const [name,at] of [['cow',4.41],['birds',5.07]]){
    await p.evaluate(t=>window.stopSip=t,at)
    await p.waitForFunction(()=>farm.state().life.penSips?.time>=window.stopSip)
    await original(p,out,report,name)
  }
  await p.evaluate(()=>window.stopSip=Infinity)
  await p.waitForFunction(()=>!farm.state().life.penSips)
  report.sips=await p.evaluate(()=>window.sipTrace.splice(0))
  const before=report.sips.filter(([time])=>time>0&&time<3.09)
  assert.ok(before.length&&before.every(([,volume])=>volume===21))
  const cow=new Set(report.sips.map(row=>row[2]))
  assert.equal(cow.size,4)
  assert.ok(cow.has(0))
  assert.ok(Math.abs(report.sips.at(-1)[1]-16.5)<1e-7)
  console.log('Water visit',report.sips.length,'frames',Array.from(cow))
}
