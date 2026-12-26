import assert from 'node:assert/strict'
import {test} from 'node:test'
import {findCycle,moduleGraph} from '../tools/module-graph.mjs'

const modules=moduleGraph()

// Review both dimensions. A compressed file can be expensive to read even
// with few newlines. Carry only existing outliers, rounded to 10 lines / KiB.
const legacy={
  'src/field.js':[330,16],
  'src/main.js':[390,16],
  'src/core/daily-life.js':[410,18],
  'src/core/traffic.js':[350,16],
  'src/render/actor-rig.js':[350,18],
  'src/render/estate-kitchen.js':[340,16],
  'src/render/estate-rooms.js':[510,21],
  'src/render/estate-view.js':[470,20],
  'src/render/footwear.js':[370,16],
  'src/render/garden-view.js':[330,16],
  'src/render/interior-models.js':[340,16],
  'src/render/miniature-portrait.js':[390,21],
  'src/render/miniature-strands.js':[400,19],
  'src/ui/garden.js':[390,16],
  'portrait-studio/controls.js':[420,26],
  'portrait-studio/main.js':[430,18],
  'portrait-studio/sculpt.js':[520,27],
  'portrait-studio/textiles.js':[390,16]
}

test('runtime modules stay within their reading budget',()=>{
  const violations=[]
  for(const {path,lines,bytes} of modules){
    const [limit,kib]=legacy[path]??[320,16]
    if(lines>limit||bytes>kib*1024)violations.push(path+'  '+lines+'/'+limit+' lines, '+bytes+'/'+kib*1024+' bytes')
  }
  assert.deepEqual(violations,[],'按职责拆出可独立验证的模块，避免压行或放宽存量上限。\n'+violations.join('\n'))
})

test('runtime imports remain acyclic and point away from the entry point',()=>{
  assert.ok(modules.some(m=>m.path==='src/vigil.js'))
  assert.ok(modules.some(m=>m.path==='portrait-studio/main.js'))
  const cycle=findCycle(modules)
  assert.ok(!cycle,cycle?.join(' -> '))
  for(const {path,imports} of modules){
    for(const target of imports){
      const edge=path+' -> '+target
      assert.notEqual(target,'src/vigil.js',edge)
      if(path.startsWith('src/render/'))assert.ok(!target.startsWith('src/ui/'),edge)
    }
  }
})

test('the dependency check distinguishes shared imports from a cycle',()=>{
  const leaf={path:'shared',imports:[]}
  const graph=[{path:'app',imports:['panel','shared']},{path:'panel',imports:['shared']},leaf]
  assert.equal(findCycle(graph),undefined)
  leaf.imports.push('panel')
  assert.deepEqual(findCycle(graph),['panel','shared','panel'])
})
