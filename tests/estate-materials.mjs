import assert from 'node:assert/strict'
import {writeFile} from 'node:fs/promises'

// Inventory mounted meshes, including off-screen props. Read before the
// transient sight mask replaces unseen people's surface with a silhouette.
function inspect(scene,nodes){
  const groups=new Map()
  scene.traverse(object=>{
    if(!object.isMesh)return
    const path=[]
    for(let p=object;p;p=p.parent){
      if(nodes.includes(p))path.unshift('person')
      else if(p.name)path.unshift(p.name)
    }
    const owner=path.join('/')||'untitled'
    const geometry=object.geometry
    const count=object.count??1
    for(const m of [object.material].flat()){
      const channels=['map','normalMap','roughnessMap','bumpMap','aoMap','metalnessMap','emissiveMap']
      const maps={}
      for(const channel of channels){
        const texture=m[channel]
        if(texture){
          const file=texture.image?.src||texture.name
          maps[channel]=texture.image?.width?file?.split('/').at(-1)?.slice(0,80)||'generated':'loading'
        }
      }
      const type=Object.keys(maps).length?'textured':m.vertexColors?'vertex':
        m.transparent||m.isMeshBasicMaterial?'unlitOrTransparent':'solid'
      const key=owner+'#'+m.id
      if(!groups.has(key))groups.set(key,{owner,material:m.name,shader:m.type,type,maps,
        color:m.color?.getHexString(),roughness:m.roughness,metalness:m.metalness,
        geometry:geometry.type,meshes:0,triangles:0})
      const entry=groups.get(key)
      entry.meshes++
      entry.triangles+=count*(geometry.index?.count??geometry.attributes.position.count)/3
    }
  })
  window.surfaceInventory=[...groups.values()].sort((a,b)=>b.triangles-a.triangles)
  window.takeInventory=false
}

export async function instrumentMaterials(page,onFrame){
  await page.route('**/src/render/estate-view.js*',async route=>{
    const res=await route.fetch()
    const marker='const masked=[]'
    const script=await res.text()
    assert.ok(script.includes(marker))
    await route.fulfill({response:res,body:script.replace(marker,()=>`
      ${onFrame?';('+onFrame+')(renderer,world.scene,camera,frame,darkness);':''}
      if(window.takeInventory)(${inspect})(world.scene,nodes)
      ${marker}`)})
  })
}

export async function recordMaterials(page,out,label='materials'){
  await page.waitForLoadState('networkidle')
  await page.evaluate(()=>{window.takeInventory=true})
  await page.waitForFunction(()=>window.takeInventory===false)
  const entries=await page.evaluate(()=>window.surfaceInventory)
  await writeFile(out+'/'+label+'.json',JSON.stringify(entries,null,2))
  const pending=entries.filter(e=>Object.values(e.maps).includes('loading'))
  assert.deepEqual(pending.map(e=>e.owner),[],label+' still has pending textures')
  for(const key of ['masonry','hide','lime','forged','siding','bark']){
    const found=entries.filter(e=>e.maps.map===key+'-diff.webp')
    assert.ok(found.length,key+' not mounted')
    for(const entry of found){
      assert.equal(entry.maps.normalMap,key+'-nor_gl.webp')
      assert.equal(entry.maps.roughnessMap,key+'-rough.webp')
    }
  }
  console.log('Loaded material groups',Object.fromEntries(
    Object.entries(Object.groupBy(entries,e=>e.type)).map(([k,v])=>[k,v.length])))
}
