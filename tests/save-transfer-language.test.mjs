import assert from 'node:assert/strict'
import test from 'node:test'
import {backupPrefix} from '../src/ui/save-exchange.js'
import {loadLanguage,msg} from '../src/languages.js'
import locales from '../src/stories/locales.json' with {type:'json'}

// The transfer page has neither a game canvas nor a HUD. Exercise its actual
// entry modules in isolation, without a desktop installation or player data.
test('桌面入口和迁移页随当前语言切换，日期、文件错误和返回链接使用同一语言',async t=>{
  function install(key,value){
    const previous=Object.getOwnPropertyDescriptor(globalThis,key)
    Object.defineProperty(globalThis,key,{configurable:true,value})
    t.after(()=>{
      if(previous)Object.defineProperty(globalThis,key,previous)
      else delete globalThis[key]
    })
  }
  const nodes={}
  const element=()=>({
    dataset:{page:'main'},style:{},children:[],addEventListener(){},
    append(node){this.children.push(node);node.isConnected=true},
    replaceChildren(){this.children=[]},
    querySelector:find
  })
  const find=key=>nodes[key]??=element()
  const timestamp=1712345678000
  install('document',{documentElement:{},querySelector:find,addEventListener(){},createElement:element})
  install('location',new URL('https://pineveil.invalid/'))
  install('localStorage',{[backupPrefix+timestamp]:'{}',getItem:()=>null})
  let refresh
  install('MutationObserver',class{
    constructor(run){refresh=run}
    observe(){}
  })
  await import('../desktop/entry.js')
  const [link]=find('#cover').children
  for(const {id} of locales.languages){
    const {default:words}=await import('../src/stories/transfer-'+id+'.json',{with:{type:'json'}})
    assert.equal(await loadLanguage(id),id)
    refresh()
    assert.equal(link.textContent,words['transfer.title'])
    location.href=new URL(link.href,location).href
    assert.equal(location.searchParams.get('lang'),id)
    await import('../src/ui/save-transfer.js?'+id)
    assert.equal(document.documentElement.lang,id)
    assert.equal(document.title,msg('title'))
    assert.equal(find('h1').textContent,words['transfer.title'])
    assert.equal(find('#back').textContent,words['transfer.back'])
    assert.equal(new URL(find('#back').href,location).searchParams.get('lang'),id)
    const date=new Date(timestamp).toLocaleString(id)
    assert.equal(find('#backups').children[0].textContent,words['transfer.backup'].replace('{date}',date))
    find('#file').files=[{size:1,text:async()=>'?'}]
    await find('#file').onchange()
    assert.equal(find('output').textContent,words['transfer.invalid'])
    assert.ok(find('#import').hidden)
  }
})
