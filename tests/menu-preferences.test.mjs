import assert from 'node:assert/strict'
import test from 'node:test'

function replace(t,key,value){
  const previous=Object.getOwnPropertyDescriptor(globalThis,key)
  Object.defineProperty(globalThis,key,{configurable:true,value})
  t.after(()=>{
    if(previous)Object.defineProperty(globalThis,key,previous)
    else delete globalThis[key]
  })
}

function screen(t){
  const names=new Set()
  const classList={
    contains:key=>names.has(key),
    toggle(key,enabled=!names.has(key)){
      if(enabled)names.add(key)
      else names.delete(key)
      return enabled
    }
  }
  replace(t,'document',{body:{classList},documentElement:{},addEventListener(){},getElementById:()=>({})})
  return classList
}

test('重开前恢复静音和动效，保留桌面语言与手动档，显式语言优先',async t=>{
  const classes=screen(t)
  const data=new Map([['pineveil.desktop.locale','en-US'],['pineveil.v1.manual','untouched'],
    ['pineveil.muted','true'],['pineveil.still','true']])
  replace(t,'localStorage',{getItem:key=>data.get(key),setItem:(key,value)=>data.set(key,value)})
  const {restorePreferences,applyLanguage,changeSetting}=await import('../src/ui/display-settings.js')
  assert.equal(restorePreferences(),true)
  assert.ok(classes.contains('still'))
  await applyLanguage(new URL('http://localhost/'))
  assert.equal(document.documentElement.lang,'en-US')
  await applyLanguage(new URL('http://localhost/?lang=zh-CN'))
  assert.equal(document.documentElement.lang,'zh-CN')
  assert.equal(await changeSetting('sound',true),false)
  await changeSetting('motion',false)
  assert.equal(data.get('pineveil.muted'),'false')
  assert.equal(data.get('pineveil.still'),'false')
  assert.equal(data.get('pineveil.v1.manual'),'untouched')
  assert.equal(data.get('pineveil.desktop.locale'),'en-US')
})

test('浏览器拒绝本地存储时仍可在本次会话调整音效与动效',async t=>{
  const classes=screen(t)
  const deny=()=>{throw new Error('storage disabled')}
  replace(t,'localStorage',{getItem:deny,setItem:deny})
  const {restorePreferences,changeSetting}=await import('../src/ui/display-settings.js')
  assert.equal(restorePreferences(),false)
  assert.equal(await changeSetting('sound',false),true)
  assert.equal(await changeSetting('sound',true),false)
  await changeSetting('motion',false)
  assert.ok(classes.contains('still'))
})

test('切换画风完成时沿用最新选择的语言和分辨率',async t=>{
  screen(t)
  const {playCommands}=await import('../src/ui/play-commands.js')
  const query=new URL('http://localhost/?lang=zh-CN&resolution=8k')
  const current=new URL(query)
  replace(t,'location',current)
  replace(t,'history',{replaceState:(_state,_title,url)=>{current.href=url.href}})
  t.mock.method(globalThis,'setTimeout',()=>0)
  let finish
  const draw={switchStyle:()=>new Promise(resolve=>{finish=resolve})}
  const visit={focus:{view:'room'},overlay:{invalidate(){}}}
  const play=playCommands({player:{person:{}},all:[]},null,
    {query,draw,visit,playback:{},panels:{question(){}}})
  play('style')
  current.searchParams.set('lang','en-US')
  finish('woodcut')
  await Promise.resolve()
  assert.equal(current.searchParams.get('style'),'woodcut')
  assert.equal(current.searchParams.get('lang'),'en-US')
  play('style')
  finish('sculpt')
  await Promise.resolve()
  assert.equal(current.searchParams.has('style'),false)
  assert.equal(current.searchParams.get('lang'),'en-US')
  assert.equal(current.searchParams.get('resolution'),'8k')
})
