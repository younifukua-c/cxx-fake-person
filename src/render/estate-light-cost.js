import {REVISION,ShaderChunk} from '/three/three.module.js'

// Keep the estate's ten light slots and Three's stock attenuation. An
// unassigned slot has zero colour. Beyond a lamp's range Three itself sets
// visible=false. Neither test can discard backlighting on skin or leaves.
const slots=10
const entry='getPointLightInfo( pointLight, geometryPosition, directLight );'
const direct='RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );'
const compact=s=>s.trim().replace(/\s+/g,' ')
const installed=new WeakMap()

// Match the complete unrolled loop, not arbitrary RE_Direct calls. Source
// and distribution builds of Three differ in whitespace. Point shadows,
// changed light loops and unsupported releases keep their original program.
function pointLoop(){
  if(REVISION!=='180')return
  const loop=ShaderChunk.lights_fragment_begin.match(/for \( int i = 0; i < NUM_POINT_LIGHTS; i \+\+ \) \{([\s\S]*?)\}\s+#pragma unroll_loop_end/)
  if(!loop)return
  const body=loop[1].replaceAll('NUM_POINT_LIGHT_SHADOWS','0')
  return compact(Array.from({length:slots},(_,i)=>body.replaceAll('[ i ]','[ '+i+' ]')
    .replaceAll('UNROLLED_LOOP_INDEX',String(i))).join(''))
}
const expected=pointLoop()

function guardPoints(source){
  const start=source.indexOf('pointLight = pointLights[ 0 ];')
  const last=source.indexOf('pointLight = pointLights[ 9 ];',start)
  const end=source.indexOf(direct,last)+direct.length
  if(start<0||last<0||end<=last)return source
  const block=source.slice(start,end)
  // Both sides of every guard must match literally before inserting braces.
  if(compact(block)!==expected||block.split(entry).length!==slots+1||block.split(direct).length!==slots+1)return source
  const guarded=block.replaceAll(entry,'if ( pointLight.color != vec3( 0.0 ) ) { '+entry)
    .replaceAll(direct,'if ( directLight.visible ) { '+direct+' } }')
  return source.slice(0,start)+guarded+source.slice(end)
}

// Install before warmup on the cast renderer only. This is the common point
// after onBeforeCompile and loop expansion, including asynchronously loaded
// materials. No material, shared ShaderChunk, program key or GL prototype is
// modified. The returned reader counts compilations, not per-frame work.
export function installEstateLightCost(renderer){
  const gl=renderer.getContext()
  if(installed.has(gl))return installed.get(gl)
  let eligible=0,patched=0
  const read=()=>({eligible,patched,guards:patched*slots})
  const upload=gl.shaderSource
  if(expected&&typeof upload==='function'){
    Reflect.set(gl,'shaderSource',function(shader,source){
      if(typeof source==='string'&&source.includes('uniform PointLight pointLights[ 10 ];')&&
        /#define SHADER_TYPE Mesh(Standard|Physical|Phong)Material\n/.test(source)&&
        source.includes('light.visible = ( light.color != vec3( 0.0 ) );')){
        eligible++
        const next=guardPoints(source)
        if(next!==source)patched++
        source=next
      }
      return upload.call(this,shader,source)
    })
  }
  installed.set(gl,read)
  return read
}
