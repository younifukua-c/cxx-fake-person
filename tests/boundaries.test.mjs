import {test} from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {readdir} from 'node:fs/promises'

test('the simulation can run without pages, graphics, audio or archived scripts',async()=>{
  const core=new URL('../src/core/',import.meta.url)
  const stories=new URL('../src/stories/',import.meta.url)
  const hooks=registerHooks({
    resolve(spec,context,next){
      const result=next(spec,context)
      if(context.parentURL?.startsWith(core.href)){
        assert.ok(result.url.startsWith(core.href)||
          result.url.startsWith(stories.href)&&result.url.endsWith('.json'),
          context.parentURL+' imports '+spec)
      }
      return result
    }
  })
  try{
    for(const name of await readdir(core))if(name.endsWith('.js'))await import(new URL(name,core))
  }finally{hooks.deregister()}
})
