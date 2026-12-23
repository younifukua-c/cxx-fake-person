import test from 'node:test'
import assert from 'node:assert/strict'
import {roomPoints,visiblePlace,placeZone,placePoint,inReach} from '../src/core/interaction-range.js'
import {sites} from '../src/core/grounds.js'
import {level} from '../src/core/room.js'
import {yard} from '../src/core/grounds.js'

test('a visible object can offer actions before the keeper is close enough to perform one',()=>{
  const [x,y]=placePoint('barn')
  const p={zone:'yard',x:x-380,y,heading:0}
  assert.ok(visiblePlace(p,'barn'))
  assert.equal(inReach(p,'barn'),false)
  p.heading=Math.PI
  assert.equal(visiblePlace(p,'barn'),false)
  p.gaze=0
  assert.ok(visiblePlace(p,'barn'))
  p.nature={sight:0}
  p.x=x-640
  assert.equal(visiblePlace(p,'barn'),false)
  p.nature.sight=100
  assert.ok(visiblePlace(p,'barn'))
  p.zone='hall'
  assert.equal(visiblePlace(p,'barn'),false)
})
test('every mark has a reachable approach and hides in private or absent states',()=>{
  for(const id of Object.keys({...sites,...roomPoints})){
    const [x,y]=placePoint(id),zone=placeZone(id)
    const p={zone,x,y,heading:Math.PI}
    const floor=zone==='hall'?level:yard
    assert.ok(floor.walkable([x,y]),id)
    assert.ok(visiblePlace(p,id),id)
    assert.ok(inReach(p,id),id)
    assert.equal(inReach({...p,walking:true},id),false)
    assert.equal(inReach({...p,active:{}},id),false)
    for(const flag of ['private','absent']){
      assert.equal(visiblePlace({...p,[flag]:true},id),false)
      assert.equal(inReach({...p,[flag]:true},id),false)
    }
  }
})
