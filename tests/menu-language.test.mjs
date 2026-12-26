import {afterEach,test} from 'node:test'
import assert from 'node:assert/strict'
import {language,loadLanguage,msg,registerLocale} from '../src/languages.js'
import chinese from '../src/stories/locale-zh-CN.json' with {type:'json'}
import house from '../src/stories/house-ui-en-US.json' with {type:'json'}
import management from '../src/stories/management-en-US.json' with {type:'json'}

afterEach(()=>language('zh-CN'))

test('菜单中英文别名和完整语言代码均可切换，标题与切换提示保持一致',async()=>{
  for(const id of ['zh','en-US','zh-CN','en']){
    const english=id.startsWith('en')
    assert.equal(await loadLanguage(id),english?'en-US':'zh-CN')
    for(const key of ['title','brand','front.name'])assert.equal(msg(key),english?'Symbiosis':'共生',key)
    // The language switch is deliberately in the destination language.
    assert.match(msg('front.switch'),english?/简体中文/:/English/)
    assert.equal(msg('front.day').replace('{n}','7'),english?'Day 7':'第 7 天')
  }
})

test('每个中文界面键通过公开语言接口返回英文，切换提示除外',async()=>{
  assert.equal(await loadLanguage('en'),'en-US')
  const missing=[]
  for(const [key,original] of Object.entries(chinese.messages)){
    if(key==='front.switch')continue
    const value=msg(key)
    if(typeof value!=='string'||!value.trim()||value===key||value===original||/\p{Script=Han}/u.test(value)){
      missing.push(key)
    }
  }
  assert.deepEqual(missing,[])
})

test('家务和管理附加包均注册，切回中文后不残留英文',async()=>{
  assert.equal(await loadLanguage('en-US'),'en-US')
  assert.match(msg('management.archiveLabel'),/Symbiosis/)
  assert.match(msg('house.mealReady'),/\{dish\}/)
  for(const section of [house,management]){
    for(const [key,value] of Object.entries(section)){
      assert.equal(msg(key),value,key)
      assert.ok(value.trim()&&!/\p{Script=Han}/u.test(value),key)
    }
  }
  assert.equal(await loadLanguage('zh'),'zh-CN')
  assert.equal(msg('management.resume','继续游戏'),'继续游戏')
  assert.equal(msg('management.resume','旧的标题'),'继续游戏')
  assert.equal(msg('house.mealReady','饭好了'),'饭好了')
})

test('语言缺失时回到中文，缺译逐项使用中文包、调用处原文或键名',async()=>{
  registerLocale('test-partial',{messages:{brand:'Sample'}})
  assert.equal(language('test-partial'),'test-partial')
  assert.equal(msg('brand'),'Sample')
  assert.equal(msg('front.name','Fallback'),'共生')
  assert.equal(msg('test.unknown','原文'),'原文')
  assert.equal(msg('test.unknown'),'test.unknown')
  assert.equal(await loadLanguage('unknown/locale'),'zh-CN')
  assert.equal(msg('brand'),'共生')
})
