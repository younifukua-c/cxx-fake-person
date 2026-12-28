import assert from 'node:assert/strict'
import {test} from 'node:test'
import {firstError,installed,localRequest,playSteps,readStep} from '../tools/solo-play.mjs'

test('solo play keeps input, capture and release ordered in one private page',async()=>{
  const calls=[],reports=[]
  const event=id=>(...args)=>calls.push([id,...args])
  const page={
    keyboard:{press:event('press'),down:event('keyDown'),up:event('keyUp')},
    mouse:{click:event('click'),move:event('move'),down:event('down'),up:event('up'),wheel:event('wheel')},
    waitForTimeout:event('wait')
  }
  const lines=[
    {op:'move',x:0,y:4319},{op:'down',button:'left'},{op:'move',x:7679,y:0},{op:'up',button:'left'},
    {op:'click',x:100,y:90},{op:'wheel',dy:-180},{op:'down',key:'w',wait:700},
    {op:'up',key:'w'},{op:'press',key:'Escape'},{op:'shot',wait:0},
    {op:'exit'},{op:'click',x:3,y:7}
  ].map(a=>JSON.stringify(a))
  await playSteps(page,lines,event('frame'),x=>reports.push(x))
  assert.deepEqual(reports,[])
  assert.deepEqual(calls.filter(([op])=>op!=='wait'&&op!=='frame'),[
    ['move',0,4319],['down',{button:'left'}],['move',7679,0],['up',{button:'left'}],
    ['click',100,90,{button:'left'}],['wheel',0,-180],['keyDown','w'],['keyUp','w'],['press','Escape',{delay:0}]
  ])
  assert.deepEqual(calls.filter(([op])=>op==='frame').map(a=>a[1]),Array.from({length:11},(_,i)=>i))
  assert.deepEqual(calls.slice(-11),[['keyDown','w'],['wait',700],['frame',7],
    ['keyUp','w'],['wait',250],['frame',8],['press','Escape',{delay:0}],['wait',250],['frame',9],['wait',0],['frame',10]])
})

test('timed step releases the key before capturing and permits a clean EOF',async()=>{
  const order=[]
  const page={keyboard:{press:(key,{delay})=>order.push([key,delay])},waitForTimeout:n=>order.push(n)}
  await playSteps(page,['{"op":"press","key":"d","hold":600}'],n=>order.push('frame'+n),assert.fail)
  assert.deepEqual(order,['frame0',['d',600],250,'frame1'])
})

test('rejects unknown operations, navigation, scripts, paths and invalid inputs without executing or consuming a frame',async()=>{
  const bad=[
    {},null,'exit',{op:'constructor'},{op:'goto',url:'https://example.org'},
    {op:'evaluate',code:'1'},{op:'shot',path:'../photo.png'},{op:'shot',wait:15001},
    {op:'click',x:-1,y:0},{op:'move',x:20,y:4320},{op:'move',x:7680,y:2},
    {op:'move',x:1.5,y:2},{op:'up'},{op:'down',button:'middle',key:'w'},
    {op:'down',button:'forward'},{op:'press',key:'Control+L'},{op:'up',key:['a']},
    {op:'wheel',dy:0},{op:'wheel',dy:9999},{op:'press',key:'w',hold:10001},{op:'exit',wait:1}
  ].map(a=>JSON.stringify(a))
  bad.push('x'.repeat(513),'{"op":"shot","__proto__":{"wait":5}}','{')
  const frames=[],errors=[]
  await playSteps({},[...bad,'{"op":"exit"}'],n=>frames.push(n),a=>errors.push(a))
  assert.deepEqual(frames,[0])
  assert.equal(errors.length,bad.length)
  assert.ok(errors.every(r=>!r.ok&&r.error.length))
  assert.deepEqual(readStep('{"op":"shot"}'),{op:'shot'})
})

test('requests remain on this session loopback origin only',()=>{
  const origin='http://127.0.0.1:51002'
  assert.ok(localRequest(origin+'/src/vigil.js',origin))
  for(const url of ['http://127.0.0.1:2050/','https://127.0.0.1:51002/','http://localhost:51002/',
    'http://127.0.0.1:51002@other.invalid/','http://name@127.0.0.1:51002/','file:///tmp/a','data:text/plain,hi'])
    assert.equal(localRequest(url,origin),false,url)
})

test('browser selection checks allowlisted installations without launching or installing',async()=>{
  await assert.rejects(installed('/external/path',()=>true),/CHROME_CHANNEL/)
  await assert.rejects(installed('chrome',()=>false),/找不到/)
  const edge=await installed('msedge',()=>true)
  assert.equal(edge.name,'msedge')
  assert.match(edge.file,/msedge|Microsoft Edge/)
  assert.equal(firstError(Error('launch failed\nsecond line\nthird line')),'launch failed')
})
