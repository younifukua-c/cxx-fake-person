import assert from 'node:assert/strict'
import test from 'node:test'
import {yard,entryLane,outside,gate,visitor} from '../src/core/grounds.js'
import {depth} from '../src/core/gait.js'
import {approachingEntry,enclosure,ironEntry,gateOffset,perimeter} from '../src/core/property-line.js'

test('the tall perimeter clears all three footpaths except the gate opening',()=>{
  assert.ok(enclosure.bar>240&&enclosure.gateMin>240)
  for(const [i,[u,v]] of perimeter.entries()){
    const [x,y]=perimeter[(i+1)%perimeter.length]
    const n=Math.ceil(Math.hypot(x-u,(y-v)/depth)/8)
    for(let j=0;j<=n;j++){
      const at=[u+(x-u)*j/n,v+(y-v)*j/n]
      if(i===perimeter.length-1&&Math.abs(gateOffset(...at)[0])<ironEntry.post+26)continue
      for(const area of [yard,entryLane,outside]){
        const [a,b]=area.nearest(at)
        assert.ok(Math.hypot(a-at[0],(b-at[1])/depth)>42,'wall segment '+i+' at '+at)
      }
    }
  }
})
test('the gate stays shut for strangers, opens for passage and holds for a resting occupant',()=>{
  const at=(zone,[x,y],walking=false)=>approachingEntry({zone,x,y,walking})
  assert.equal(at('outside',visitor,true),false)
  assert.equal(at('yard',visitor),false)
  assert.equal(at('yard',gate),false)
  assert.equal(at('yard',visitor,true),true)
  assert.equal(at('yard',[ironEntry.x,ironEntry.y]),true)
})
