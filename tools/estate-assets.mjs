// Package the downloaded CC0 originals for the game's offline asset server.
import {readFile,writeFile,mkdir} from 'node:fs/promises'
import {spawnSync} from 'node:child_process'
import {join} from 'node:path'
import assert from 'node:assert/strict'

const root=process.argv[2]||'E:/temp/Pineveil/ManorLight/Sources'
const to='public/art/estate'
await mkdir(to,{recursive:true})
const catalog={
  cobblestone_floor_03:'road',forest_floor:'duff',roof_tiles:'tile',old_planks_02:'oak',
  rock_moss_set_01:'rocks',wine_barrel_01:'cask',grass_medium_01:'grass',
  shrub_02:'shrub',vintage_oil_lamp:'lamp',ganges_river_pebbles:'pebbles',
  aerial_grass_rock:'meadow',rocky_terrain_03:'scree'
}
const models={rocks:[0,2,5],grass:[0,2,3,5,11,12,14,16],cask:[0,1,2,3],lamp:[0,1,2],shrub:[1,3]}
for(const [slug,key] of Object.entries(catalog)){
  const parts=models[key]
  for(const channel of ['diff','nor_gl',parts?'arm':'rough',...key==='road'?['disp']:[]]){
    const res=(key==='road'&&channel!=='disp'||key==='oak')?'2k':'1k'
    const original=join(root,slug+'_'+channel+'_'+res+'.jpg')
    const jpg=await readFile(original)
    assert.equal(jpg.readUInt16BE(jpg.length-2),0xffd9,'Incomplete download '+original)
    const result=spawnSync('ffmpeg',['-loglevel','error','-nostdin','-y','-i',original,'-c:v','libwebp','-quality',
      ['meadow','scree'].includes(key)?'92':channel==='nor_gl'?'94':channel==='diff'?'90':'85',join(to,key+'-'+channel+'.webp')],{encoding:'utf8'})
    assert.equal(result.status,0,result.stderr)
  }
  if(!parts)continue
  const doc=JSON.parse(await readFile(join(root,slug+'_1k.gltf')))
  const data=await readFile(join(root,doc.buffers[0].uri))
  assert.equal(data.length,doc.buffers[0].byteLength)
  // The static props use only tightly packed glTF accessors. Keep UV seams,
  // normals and the shared origin of multipart props, discard unused variants.
  function slice(id){
    const a=doc.accessors[id],view=doc.bufferViews[a.bufferView]
    assert(!view.byteStride&&!a.sparse)
    assert.equal(a.componentType,a.type==='SCALAR'?5123:5126)
    const offset=(a.byteOffset||0)+(view.byteOffset||0)
    const count=a.count*({SCALAR:2,VEC3:12,VEC2:8}[a.type])
    return data.subarray(offset,offset+count).toString('base64')
  }
  const shapes=parts.map(i=>{
    const node=doc.nodes[i]
    const mesh=doc.meshes[node.mesh]
    assert.equal(mesh.primitives.length,1)
    const {attributes:a,indices}=mesh.primitives[0]
    return {name:node.name,rotation:node.rotation,position:slice(a.POSITION),
      uv:slice(a.TEXCOORD_0),normal:slice(a.NORMAL),indices:slice(indices)}
  })
  await writeFile(join(to,key+'.json'),JSON.stringify(shapes))
  console.log(slug,shapes.length)
}
