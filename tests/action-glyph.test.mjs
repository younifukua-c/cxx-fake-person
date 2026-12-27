import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {actionGlyph} from '../src/ui/action-glyph.js'
import {spices} from '../src/core/seasoning.js'

const source=path=>readFileSync(new URL(path,import.meta.url),'utf8')
const catalog=[...source('../src/icons.js').matchAll(/^  (\w+):/gm)].map(match=>match[1])
const css=source('../public/action-glyph.css')
const still=svg=>svg.replace(/ class="[^"]*"/g,'')

test('all existing object marks render a single decorative SVG and an animated child',()=>{
  assert.ok(catalog.includes('hand')&&catalog.includes('chair')&&catalog.includes('window'))
  for(const shape of catalog){
    const mark=actionGlyph(shape,'use')
    assert.match(mark,/^<svg class="actionGlyph\b.*<\/svg>$/,shape)
    assert.equal(mark.match(/<svg/g).length,1)
    assert.match(mark,/aria-hidden="true"/)
    assert.match(mark,/focusable="false"/)
    assert.match(mark,/viewBox="0 0 24 24"/)
    assert.match(mark,/<path d="M/)
    assert.doesNotMatch(mark,/\b(undefined|null|NaN|id|href)\b/)
    assert.match(mark,/\bag-\w+/)
    if(shape!=='hand')assert.notEqual(still(mark),still(actionGlyph('hand')),shape)
  }
})

test('opposite household gestures retain distinct silhouettes when animations are off',()=>{
  for(const [shape,a,b] of [
    ['lamp','switchOn','switchOff'],['lamp','on','off'],['lamp','hood-light','hood-dark'],
    ['hand','torchOn','torchOff'],['hand','torch','dropTorch'],
    ['light','light','blow'],['door','openDoor','closeDoor'],['window','openSash','closeSash'],
    ['curtain','openCurtain','closeCurtain'],['chair','seat','stand'],['drop','openValve','shutValve'],
    ['sprout','pluck','harvest'],['leaf','straw','feed'],['axe','wood','work-split'],['rice','grain','scatter'],
    ['talk','think','nature'],['talk','talk','think'],['cup','cup-drink','cup-take']
  ])assert.notEqual(still(actionGlyph(shape,a)),still(actionGlyph(shape,b)),a)
  assert.match(actionGlyph('lamp','switchOn'),/ag-on/)
  assert.match(actionGlyph('lamp','switchOff'),/ag-off/)
  assert.match(actionGlyph('eye','mirror'),/ag-scan/)
  assert.match(actionGlyph('leaf','pull'),/ag-lift/)
  assert.match(actionGlyph('broom','broom'),/ag-lift/)
  assert.match(actionGlyph('back','hangTool'),/ag-lower/)
})

test('toss, store, lower, chew a sprig and bite a fruit remain distinct without motion or text',()=>{
  const toss=actionGlyph('hand','throwItem'),grass=actionGlyph('leaf','eatPlant')
  const fruit=actionGlyph('fruit','eatPlant'),store=actionGlyph('box','storeSupply')
  assert.equal(actionGlyph('eatFruit','eatPlant'),fruit)
  assert.equal(new Set([toss,store,grass,fruit,actionGlyph('hand','dropHeld')].map(still)).size,5)
  assert.match(store,/ag-stow.*ag-pack/)
  assert.match(toss,/ag-toss/)
  for(const mark of [grass,fruit])assert.match(mark,/ag-chew.*ag-bite/)
  assert.doesNotMatch(toss+store+grass+fruit,/<(?:text|title|desc)\b|>[^<]+</)
  for(const name of ['toss','chew','bite','stow','pack'])assert.ok(css.includes('.ag-'+name+' {--ag-motion:ag-'+name))
})

test('the kitchen uses separate carry, return and shake gestures for each spice',()=>{
  assert.ok(spices.length)
  for(const key of spices){
    const take=actionGlyph('jar','spice-take-'+key)
    const put=actionGlyph('jar','spice-return-'+key)
    const add=actionGlyph('pot','spice-add-'+key)
    assert.notEqual(still(take),still(put))
    assert.match(take,/<g class="ag-lift"><path [^>]+><path /)
    assert.match(put,/ag-lower/)
    assert.match(add,/ag-tip.*ag-pour/)
    assert.doesNotMatch(take+put,/ag-pour/)
  }
})

test('arbitrary object keys and IDs cannot inject markup or prototype members',()=>{
  const hostile='"><script>alert(1)</script>'
  for(const key of [hostile,'__proto__','constructor','toString',null,{toString(){throw Error()}}]){
    assert.equal(actionGlyph(key,key),actionGlyph('hand'))
    assert.equal(actionGlyph('talk',key),actionGlyph('talk'))
  }
  assert.equal(actionGlyph('jar','spice-take-'+hostile),actionGlyph('jar','spice-take-salt'))
})

test('only motion-enabled scenes animate, using scoped, defined gestures',()=>{
  assert.match(css,/@media \(prefers-reduced-motion:no-preference\)\s*{\s*body:not\(\.still\) svg\.actionGlyph/)
  assert.match(css,/stroke:currentColor/)
  assert.match(css,/pointer-events:none/)
  for(const [,name] of css.matchAll(/--ag-motion:(ag-\w+)/g)){
    assert.ok(css.includes('@keyframes '+name+' '),name)
  }
  for(const shape of catalog){
    for(const [,gesture] of actionGlyph(shape).matchAll(/\b(ag-\w+)/g)){
      assert.ok(css.includes('.'+gesture)||gesture==='ag-focus',gesture)
    }
  }
})
