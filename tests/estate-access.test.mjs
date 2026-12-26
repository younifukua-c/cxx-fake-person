import test from 'node:test'
import assert from 'node:assert/strict'
import {areas,sites,door} from '../src/core/grounds.js'
import {placeZone,roomPoints,inReach} from '../src/core/interaction-range.js'
import {barnStops,loftLanding} from '../src/core/barn-space.js'
import {loftFloor} from '../src/core/barn-ladder.js'
import {feedSpots} from '../src/core/livestock.js'
import {farmFixtures} from '../src/core/farm-fixtures.js'

// Physical access is independent from skill, perception or time of day.
// Validate actual routes on the correct storey, not just a nearby vertex.
const groups=[
  ['room',roomPoints],['site',sites],['barn',barnStops],['pen',feedSpots],
  ['yard',Object.fromEntries(farmFixtures.map(o=>[o.id,o.stand]))]
]
for(const [group,entries] of groups)for(const [id,value] of Object.entries(entries)){
  test('实物通行 '+group+' / '+id,()=>{
    const zone=placeZone(id),loft=group==='barn'&&id==='loft'
    const area=loft?loftFloor:areas[zone],start=loft?loftLanding:door[zone]
    const to=Array.isArray(value)?value:value.at
    assert.ok(area.walkable(to),id)
    if(to[0]!==start[0]||to[1]!==start[1]){
      const last=area.route(start,to).at(-1)
      assert.ok(last&&Math.hypot(last[0]-to[0],last[1]-to[1])<.001,id)
    }
    if(group==='room'||group==='site')assert.ok(inReach({zone,x:to[0],y:to[1]},id))
  })
}
