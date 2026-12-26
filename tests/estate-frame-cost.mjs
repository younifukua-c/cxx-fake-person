import {survey} from './ground-input.mjs'
import assert from 'node:assert/strict'

// Count submitted triangles for one colour pass per view. Do not include
// the probe's CPU overhead in the independent frame interval benchmark.
export async function frameCost(p,report){
  await p.evaluate(()=>{
    window.audit=(renderer,camera)=>{
      if(window.probed)return
      window.probed=true
      const draw=renderer.renderBufferDirect
      renderer.renderBufferDirect=function(...args){
        const [view,,geometry,material,object]=args
        if(view===camera&&window.bins&&window.readFarm){
          let name=material.map?.image?.src?.split('/').at(-1)??material.name
          for(let o=object;o;o=o.parent)if(o.name){name=o.name+'/'+name;break}
          const count=object.isInstancedMesh?object.count:1
          const triangles=(geometry.index??geometry.attributes.position)?.count/3*count
          const row=window.bins[name]??={name,draws:0,triangles:0}
          row.draws++
          row.triangles+=triangles||0
        }
        return draw.apply(this,args)
      }
    }
  })
  for(const [name,x,y] of [['porch',570,444],['meadow',1720,295],['orchard',-560,913],['barn',2940,20]]){
    await survey(p,'yard',[x,y])
    await p.waitForTimeout(300)
    await p.evaluate(()=>{window.readFarm=true;window.bins={}})
    await p.waitForFunction(()=>!window.readFarm)
    const data=await p.evaluate(()=>{
      const bins=Object.values(window.bins)
      window.bins=null
      return {...window.farmView,bins:bins.sort((a,b)=>b.triangles-a.triangles)}
    })
    assert.ok(data.bins.length)
    report.frames[name]=data
    console.log(name,data.draws,data.triangles,data.bins.slice(0,4).map(b=>[b.name,b.triangles]))
  }
}
