import {chromium} from 'playwright-core'
import {strict as assert} from 'node:assert'
const b=await chromium.launch({channel:'chrome',headless:true})
try{
 const p=await b.newPage({viewport:{width:672,height:672}})
 p.on('console',m=>{if(m.type()==='error')console.log(m.text().slice(0,500))})
 const port=process.env.PINEVEIL_STUDIO_PORT==='2052'?2052:2051
 await p.goto('http://127.0.0.1:'+port+'/?thumb')
 const results=await p.evaluate(async()=>{
  const {createView}=await import('/studio/view.js')
  const {initial,sections,common,range}=await import('/studio/schema.js')
  document.body.innerHTML='<canvas style="width:672px;height:672px"></canvas>'
  document.body.style='margin:0;display:block;background:#313e45'
  const view=await createView(document.querySelector('canvas')),results=[]
  const data=initial()
  await view.apply(data)
  for(const [i,[name,,fields]] of [...sections,['基础','',common]].entries()){
    view.clearHair(i===6)
    view.frame(i===5?'side':'front',true)
    view.frame(['face','eyes','mouth','hair','face','full','ear','hand','face'][i],true)
    const base=view.snapshot()
    for(const [key] of fields){
      data.values[key]=80;await view.apply(data)
      if(view.snapshot()===base)results.push(key+' unchanged')
      data.values[key]=range(key)[2];await view.apply(data)
    }
    if(view.snapshot()!==base)results.push(name+' drift')
  }
  return results
 })
 console.log(results)
 assert.deepEqual(results,[])
 console.log('PASS all parameters visibly affect rendered pixels and restore without drift')
}finally{await b.close()}
