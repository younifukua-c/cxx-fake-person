import test from 'node:test'
import assert from 'node:assert/strict'
import {depth} from '../src/core/country-space.js'
import {groundRise,ridgeGrid,trailGrid,walkingHeight} from '../src/core/terrain.js'
import {valleyOffset} from '../src/core/valley-space.js'
import {estateTrees} from '../src/core/woodland.js'
import {manorCamera} from '../src/render/manor-camera.js'
import {H} from '../src/render/lens.js'

const vertical=Math.sqrt(1-depth*depth)

test('the projected terrain is single-valued at both faces of every slope',()=>{
  for(const [field,offset] of [[ridgeGrid,valleyOffset],[trailGrid,0]]){
    const {west,east,north,south,cols,rows,sample}=field
    const dx=(east-west)/cols,dy=(south-north)/rows
    let samples=0
    for(let i=0;i<cols;i+=3)for(let j=0;j<rows;j++){
      const x=west+i*dx,y=north+j*dy
      const a=sample(x,y),b=sample(x+dx,y),c=sample(x,y+dy),d=sample(x+dx,y+dy)
      assert.ok(Math.abs(a-c)<dy*.69)
      for(const [u,v,h] of [[.3,.1,.6*a+.3*b+.1*c],[.8,.6,.4*b+.2*c+.4*d]]){
        if(h<=0)continue
        const screen=y+dy*v-h*vertical
        const root=groundRise(x+dx*u+offset,screen)
        assert.ok(Math.abs(root-h)<.0001,JSON.stringify({x,y,h,root}))
        samples++
      }
    }
    assert.ok(samples>3000)
  }
})

test('the path crosses y=0, the northern ridge covers the walking limit and the bank has no drop',()=>{
  for(const [x,y] of [[9880,0],[8340,82],[12900,2040],[11230,-720],[14180,-719]]){
    const h=walkingHeight(x,y)
    assert.ok(Math.abs(h-walkingHeight(x,y+1))<2)
    if(y===2040)assert.equal(h,0)
    else assert.ok(h>0)
    assert.ok(y+h*vertical>ridgeGrid.north)
  }
  for(const t of estateTrees)assert.equal(t.altitude,groundRise(t.x,t.y))
})

test('the high spur clears the HUD smoothly and dragging releases follow',()=>{
  const camera=manorCamera(),p={x:-640,y:980,zone:'yard',height:225,walking:false}
  camera.connect(p)
  const zoom=2.35/camera.frame().scale
  camera.zoom(zoom,0,H*.68)
  p.walking=true
  camera.step(1/60)
  p.walking=false
  p.active={treePick:{lift:110}}
  const foot=()=>camera.frame().yard.y+camera.frame().scale*p.y
  const before=foot()
  camera.step(1/60)
  assert.ok(foot()>before&&foot()-before<30)
  for(let i=0;i<80;i++)camera.step(1/60)
  assert.ok(foot()-(p.height+110)*vertical*camera.frame().scale>H*.1)
  camera.pan(0,-200)
  const after=foot()
  camera.step(.1)
  assert.equal(foot(),after)
})
