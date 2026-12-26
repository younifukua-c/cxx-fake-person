import * as T from '/three/three.module.js'

// One close-up normal atlas per leaf set. Only a visible draw can request
// it. A quick wheel gesture across a crown should cost no additional I/O.
const linger=8000,settle=180
export function leafDetail(url,decode=readVeins){
  const veins={value:null},weight={value:0}
  let first,previousFrame,last=-Infinity,loading=false,readyAt,retryAt=0,timer,closed=false
  function retire(){
    const remaining=last+linger-performance.now()
    if(remaining>0){
      timer=setTimeout(retire,remaining)
      return
    }
    timer=undefined
    const texture=veins.value
    weight.value=0
    veins.value=null
    texture?.dispose()
    texture?.image?.close?.()
  }
  function visible(amount,now=performance.now(),frame){
    if(closed||!amount){
      first=undefined
      weight.value=0
      return
    }
    // A slow GPU can take more than half a second to compile a new view.
    // Count consecutive draws as sustained visibility even at low FPS.
    const continuous=frame!=null&&frame===previousFrame+1
    if(first==null||now-last>=linger||(!continuous&&now-last>500))first=now
    previousFrame=frame
    last=now
    if(veins.value){
      weight.value=amount*T.MathUtils.smoothstep(now-readyAt,0,320)
      return
    }
    if(loading||now<retryAt||now-first<settle)return
    loading=true
    decode(url).then(texture=>{
      readyAt=performance.now()
      veins.value=texture
      if(closed||readyAt-last>=linger)retire()
      else timer=setTimeout(retire,linger)
    }).catch(()=>{
      // Keep the base leaf normal if the local asset failed to decode.
      retryAt=performance.now()+30000
    }).finally(()=>{loading=false})
  }
  return {visible,veins,weight,dispose(){closed=true;clearTimeout(timer);last=-Infinity;retire()}}
}

async function readVeins(url){
  const response=await fetch(url)
  if(!response.ok)throw Error(url)
  const image=await createImageBitmap(await response.blob(),{
    imageOrientation:'flipY',colorSpaceConversion:'none',premultiplyAlpha:'none'
  })
  const texture=new T.Texture(image)
  texture.anisotropy=8
  texture.name=url
  texture.needsUpdate=true
  return texture
}

// Blend tangent-space vectors before normalisation. The same shader also
// serves 1x, distant and unloaded leaves without sampling a second normal.
export const veinNormals=T.ShaderChunk.normal_fragment_maps.replace(
  'mapN.xy *= normalScale;',`
    if(veinWeight>0.){
      vec3 fine=texture2D(veinAtlas,vNormalMapUv).xyz*2.-1.;
      mapN=mix(mapN,fine,veinWeight);
    }
    mapN.xy *= normalScale;
  `)
