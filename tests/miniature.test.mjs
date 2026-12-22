import test from 'node:test'
import assert from 'node:assert/strict'
import {faceRing,crownToChin} from '../src/render/miniature-profile.js'

const cast=['zhou','dad','mom','gu']
test('sculpted heads have continuous rings around the back and distinct profiles',()=>{
  const profiles=new Set()
  for(const id of cast){
    for(let step=0;step<=174;step++){
      const ring=faceRing(id,step/174*crownToChin)
      const left=ring(-Math.PI),right=ring(Math.PI)
      assert.ok(Math.hypot(left.x-right.x,left.y-right.y,left.z-right.z)<1e-6)
      for(let k=0;k<48;k++){
        const vertex=ring(k*Math.PI/24)
        assert.ok(Object.values(vertex).every(Number.isFinite))
      }
    }
    const at=f=>faceRing(id,f)(0).z
    assert.ok(at(.695)>at(.75)&&at(.835)>at(.88)&&at(.95)>at(.88))
    const jaw=faceRing(id,.86)(Math.PI/2)
    profiles.add([at(.695),at(.95),jaw.x*jaw.width].join(','))
  }
  assert.equal(profiles.size,cast.length)
})
