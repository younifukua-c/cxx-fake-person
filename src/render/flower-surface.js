import * as T from '/three/three.module.js'
import {rayCrop} from './flower-geometry.js'

// Store the selected region at the scan's texel density. No resampling or
// 8192² GPU allocation. All three flowers share one read and one upload.
export function flowerSurface(mat){
  const rayMap={value:null},rayReady={value:0}
  mat.customProgramCacheKey=()=>'flower-scan'
  mat.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,{rayMap,rayReady})
    shader.vertexShader='attribute vec3 raySample; varying vec3 rayUv;\n'+shader.vertexShader
      .replace('#include <begin_vertex>','#include <begin_vertex>\nrayUv=raySample;')
    shader.fragmentShader='uniform sampler2D rayMap; uniform float rayReady; varying vec3 rayUv;\n'+shader.fragmentShader
      .replace('#include <color_fragment>',`
        #include <color_fragment>
        if(rayReady>.5 && abs(rayUv.z)>.5){
          vec3 raw=texture2D(rayMap,rayUv.xy).rgb;
          float relief=rayUv.z>0. ? (.32+raw.g*1.05) : (.23+raw.g*1.48);
          if(rayUv.z>1.5){
            diffuseColor.rgb*=clamp(vec3(.21)+raw*vec3(1.38,1.36,1.75),.38,1.32);
          }else{
            diffuseColor.rgb*=clamp(relief,.44,1.23);
          }
        }
      `)
  }
  let pending,retryAt=0,release
  function free(){
    clearTimeout(release)
    release=null
    pending?.abort()
    pending=null
    const texture=rayMap.value
    rayReady.value=0
    rayMap.value=null
    texture?.dispose()
    texture?.image.close()
  }
  mat.addEventListener('dispose',free)
  async function load(task){
    try{
      const response=await fetch('/art/estate/detail/flower-gazania-diff.jpg',{signal:task.signal})
      if(!response.ok)throw Error('Petal scan '+response.status)
      const bitmap=await createImageBitmap(await response.blob(),0,0,...rayCrop,{imageOrientation:'flipY'})
      if(task.signal.aborted){bitmap.close();return}
      const texture=new T.Texture(bitmap)
      texture.name='Gazania rays'
      texture.flipY=false
      texture.anisotropy=4
      texture.needsUpdate=true
      rayMap.value=texture
      rayReady.value=1
    }catch(error){
      if(!task.signal.aborted){
        retryAt=performance.now()+30000
        console.warn('Flower detail unavailable',error)
      }
    }finally{if(pending===task)pending=null}
  }
  return visible=>{
    if(!visible){
      if(!release&&(pending||rayMap.value))release=setTimeout(free,12000)
      return
    }
    if(release){clearTimeout(release);release=null}
    if(!pending&&!rayMap.value&&typeof createImageBitmap==='function'&&performance.now()>=retryAt){
      pending=new AbortController()
      load(pending)
    }
  }
}
