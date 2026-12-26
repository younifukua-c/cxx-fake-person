import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {ready} from '../tools/play-local.mjs'

const page=name=>readFile(new URL('../public/'+name,import.meta.url),'utf8')
const current=await page('index.html')
const response=(html,status=200,type='text/html; charset=utf-8')=>async (url,options)=>{
  assert.equal(url,'http://127.0.0.1:2050/')
  assert.equal(options.redirect,'error')
  return new Response(html,{status,headers:{'Content-Type':type}})
}

test('launcher recognises the live entry across game names and languages',async()=>{
  assert.equal(await ready(response(current)),true)
  for(const name of ['雾松庄园','Pineveil Manor','共生','Symbiosis']){
    const fixture='<title>'+name+'</title><main id="game"><canvas id="stage"></canvas></main>'+
      '<script type="module" src="/src/vigil.js"></script>'
    assert.equal(await ready(response(fixture)),true,name)
  }
})

test('a shared title, a different entry, or an invalid response never grants a launch',async()=>{
  for(const request of [
    response('<title>雾松庄园 · 共生 · Symbiosis</title>'),
    response(await page('transfer.html')),
    response(await page('first-night.html')),
    response(current.replace('/src/vigil.js','/src/other.js')),
    response(current.replace('id="stage"','id="different"')),
    response('<!--'+current.replace(/<!--[\s\S]*?-->/g,'')+'-->'),
    response(current,404),
    response(current,200,'text/plain')
  ])await assert.rejects(ready(request),/其他服务/)
})

test('only a refused connection indicates an unused port',async()=>{
  const failure=code=>async()=>{throw new Error('fetch failed',{cause:{code}})}
  assert.equal(await ready(failure('ECONNREFUSED')),false)
  await assert.rejects(ready(failure('ETIMEDOUT')),/fetch failed/)
})
