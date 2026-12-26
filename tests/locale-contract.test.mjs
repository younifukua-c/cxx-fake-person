import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,globSync} from 'node:fs'
import {checkLocales} from '../tools/check-locales.mjs'
import {loadLanguage,nextLocale,registerLocale,currentLocale,currentDescriptor,msg,availableLocales} from '../src/languages.js'
import {spoken} from '../src/ui/spoken.js'

const root=new URL('../src/',import.meta.url)
const read=file=>readFileSync(new URL(file,root),'utf8')
const registry=JSON.parse(read('stories/locales.json'))
const primary=registry.languages.find(lang=>lang.id===registry.default)
const target=registry.languages.find(lang=>lang.id!==registry.default)
const pack='locale-'+target.id+'.json'

test('每个发行语言的主包、分包、对白、追问和偏移均完整',()=>{
  assert.deepEqual(checkLocales(),[])
})
test('默认语言和其他语言的分包类型出错均返回登记错误，不崩溃或尝试加载错误文件',()=>{
  for(const {id} of [primary,target]){
    for(const invalid of [null,42,'management',{management:true},[{}],['locale'],['ui','ui']]){
      const copy=structuredClone(registry),reads=[]
      copy.languages.find(lang=>lang.id===id).sections=invalid
      const faults=checkLocales(file=>{
        reads.push(file)
        return JSON.stringify(copy)
      })
      assert.ok(faults.some(error=>error.startsWith(id+' 分包清单')),JSON.stringify({id,invalid,faults}))
      assert.deepEqual(reads,['locales.json'])
    }
  }
})
test('新登记的发行语言也要逐一核对主包、分包和角色对白',()=>{
  // Simulate an additional release entirely in memory, independent of the real registry order.
  const id='qaa-QM',copy=structuredClone(registry)
  copy.languages.unshift({id,name:'测试译本',sections:[...target.sections].reverse()})
  const files=new Map([['locales.json',copy]])
  for(const section of ['locale',...target.sections]){
    const source=JSON.parse(read('stories/'+section+'-'+target.id+'.json'))
    files.set(section+'-'+id+'.json',source)
  }
  const validate=()=>checkLocales(file=>files.has(file)?JSON.stringify(files.get(file)):read('stories/'+file),
    [...globSync('*.json',{cwd:new URL('stories/',root)}),...files.keys()])
  assert.deepEqual(validate(),[])
  const main='locale-'+id+'.json',section='management-'+id+'.json'
  delete files.get(main).messages.title
  delete files.get(section)['management.resume']
  delete files.get(main).people.ranger['confusion.bridge.repeat']
  assert.deepEqual(validate().sort(),[
    main+' 缺译 title',section+' 缺译 management.resume',main+' ranger 缺译 confusion.bridge.repeat'
  ].sort())
})
test('缺键、重复键、无效注册、串包及模板漂移必须阻止交付',()=>{
  const broken=(file,edit,error)=>{
    const faults=checkLocales(id=>id===file?edit(read('stories/'+id)):read('stories/'+id))
    assert.match(faults.join('\n'),error)
  }
  const change=edit=>source=>{const data=JSON.parse(source);edit(data);return JSON.stringify(data)}
  broken('locales.json',change(data=>{data.languages.find(lang=>lang.id===target.id).aliases=[primary.id]}),/重复或无效/)
  broken('locales.json',change(data=>{data.languages.find(lang=>lang.id===target.id).sections.pop()}),/分包清单/)
  broken(pack,s=>s.replace('"messages": {','"messages": {"\\u0074itle":"duplicate",'),/重复键 title/)
  broken(pack,change(data=>{delete data.messages.title}),/缺译 title/)
  broken(pack,change(data=>{data.messages.brand='  '}),/无效文本 brand/)
  broken(pack,change(data=>{data.messages['front.day']='{n} {n}'}),/占位符不一致 front.day/)
  broken(pack,change(data=>{data.messages['management.resume']='Resume'}),/跨分包重复键/)
  broken(pack,change(data=>{delete data.people.ranger['confusion.bridge.repeat']}),/缺译 confusion.bridge.repeat/)
})
test('语言由注册表选择，新增语言可轮换，异步旧请求不能覆盖后一次选择',async()=>{
  const a=loadLanguage(target.id)
  await loadLanguage(primary.id)
  await a
  assert.equal(currentLocale(),primary.id)
  const ids=registry.languages.map(lang=>lang.id)
  assert.deepEqual(availableLocales().map(lang=>lang.id),ids)
  for(const [index,id] of ids.entries()){
    assert.equal(await loadLanguage(id.toUpperCase()),id)
    assert.equal(nextLocale(),ids[(index+1)%ids.length])
  }
  const extra='qaa-QN'
  registerLocale(extra,{name:'Français',messages:{title:'Symbiose'}})
  assert.deepEqual(availableLocales().map(lang=>lang.id),[...ids,extra])
  assert.equal(nextLocale(),extra)
  await loadLanguage(nextLocale())
  assert.equal(currentDescriptor().name,'Français')
  assert.equal(msg('title'),'Symbiose')
  assert.equal(msg('front.day'),JSON.parse(read('stories/locale-'+primary.id+'.json')).messages['front.day'])
  assert.equal(await loadLanguage('../bad',{keepCurrent:true}),extra)
  assert.equal(nextLocale(),ids[0])
  await loadLanguage(primary.id)
})
test('界面、渲染和规则不按固定地区代码分支，静态消息键必须入包',()=>{
  const table=new Set(['locale',...primary.sections].flatMap(section=>{
    const data=JSON.parse(read('stories/'+section+'-'+primary.id+'.json'))
    return Object.keys(data.messages??data)
  }))
  const missing=[]
  for(const file of globSync('**/*.js',{cwd:root})){
    const source=read(file.replaceAll('\\','/'))
    assert.doesNotMatch(source,/(?:===?|!==?)\s*['"][a-z]{2,3}-[A-Z]{2}['"]|['"][a-z]{2,3}-[A-Z]{2}['"]\s*(?:===?|!==?)/,file)
    if(file.startsWith('core'))assert.doesNotMatch(source,/from ['"][^'"]*languages\.js/,file)
    for(const [,id] of source.matchAll(/\bmsg\(\s*['"]([^'"\n]+)['"]\s*[,)]/g)){
      if(!table.has(id))missing.push(file+' '+id)
    }
  }
  assert.deepEqual(missing,[])
})
test('呼唤和回忆使用相同的当局菜名与饭点',async()=>{
  const line='葱油面好了，来吃早饭！'
  await loadLanguage('zh')
  assert.equal(spoken(line),line)
  await loadLanguage('en')
  const output=spoken(line)
  assert.match(output,/breakfast/i)
  assert.doesNotMatch(output,/[{}]|\p{Script=Han}/u)
})
