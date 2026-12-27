import test from 'node:test'
import assert from 'node:assert/strict'
import {country,depth} from '../src/core/country-space.js'
import {door,yard,yardOrigin,moveZone,visitor} from '../src/core/grounds.js'
import {gateOffset,ironEntry,perimeter} from '../src/core/property-line.js'
import {orchardBlocks} from '../src/core/orchard.js'
import {hayBarn} from '../src/core/estate-layout.js'
import {plan} from '../src/core/navigation.js'
import {tenMetres} from '../src/core/exertion.js'
import {runCost} from '../src/core/nature.js'
import {energyLimit} from '../src/core/stamina.js'
import {newHousehold} from '../src/core/household.js'
import {estate} from '../src/core/estate.js'
import {initLife} from '../src/core/daily-life.js'
import {checkpoint,restoreWorld} from '../src/core/checkpoint.js'

test('the perimeter contains the entire house, barn and orchard, leaving the visitor outside',()=>{
  const fence=plan(perimeter,[])
  // Independent survey of the Oak floor outline in estate-rooms, in hall coordinates.
  const floor=[[32,282],[946,161],[994,206],[1191,178],[1564,389],[1497,599],
    [1390,633],[1351,763],[1235,724],[596,864],[160,941],[53,788],[67,611],[129,554]]
  const house=floor.map(([u,v])=>[u-yardOrigin[0],v-yardOrigin[1]])
  const {x,y,length,width}=hayBarn
  const barn=[[x-width/2,y],[x+width/2,y],[x+width/2,y-depth*length],[x-width/2,y-depth*length]]
  for(const outline of [house,barn,...orchardBlocks]){
    for(const [i,p] of outline.entries()){
      assert.ok(fence.walkable(p),String(p))
      assert.ok(fence.clear(p,outline[(i+1)%outline.length]))
    }
  }
  assert.ok(!fence.walkable(visitor))
})

function checkPath(from,to){
  const path=yard.route(from,to)
  assert.ok(path?.length)
  let before=from,crossings=0
  for(const p of path){
    assert.ok(yard.clear(before,p),before+' to '+p)
    const [x0,z0]=gateOffset(...before),[x1,z1]=gateOffset(...p)
    if((z0<0)!==(z1<0)&&Math.abs(x0+(x1-x0)*z0/(z0-z1))<ironEntry.post)crossings++
    before=p
  }
  assert.equal(crossings,1)
  assert.deepEqual(before,to)
}

test('eight routes beyond ten full sprints at maximum fitness go through the gate and back',()=>{
  const range=tenMetres*energyLimit({strength:100,endurance:100})/runCost({sprinting:true})
  assert.ok(country.radius>=10*range)
  for(let i=0;i<8;i++){
    const angle=i*Math.PI/4
    const target=yard.nearest([country.x+Math.cos(angle)*(country.radius-1000),
      country.y+Math.sin(angle)*(country.radius-1000)*depth])
    assert.ok(Math.hypot(target[0]-country.x,(target[1]-country.y)/depth)>=10*range)
    checkPath(door.yard,target)
    checkPath(target,door.yard)
  }
})

test('a checkpoint in the north-west woods keeps the negative coordinates and the return route',()=>{
  const w=newHousehold(0),s=estate(w)
  initLife(s,w)
  const at=yard.nearest([country.x-country.radius*.75,country.y-country.radius*.75*depth])
  moveZone(w.player,'yard',at,0)
  const save=JSON.parse(JSON.stringify(checkpoint(s,w,{box:{},soup:{}},{})))
  const p=restoreWorld(save).player.person
  assert.equal(p.zone,'yard')
  assert.deepEqual([p.x,p.y],at)
  checkPath([p.x,p.y],door.yard)
})
