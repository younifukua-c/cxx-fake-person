// Inverse of the source crops in tools/orchard-leaf.mjs. Three strips
// share a single native source. GLSL UVs start at the bottom of the leaf.
export const rectangles={
  woodland:[[16,30,310,448],[354,24,314,472],[14,562,318,400]],
  orchard:[[694,44,300,448],[370,538,272,428],[692,546,306,432]]
}
const bindings=new WeakMap()
export const leafSheet=mat=>bindings.get(mat)
export function bindLeaves(mat,atlas){
  const controls={
    sheetActive:{value:0},bladeColour:{value:null},bladeNormal:{value:null},
    bladeRect:{value:rectangles[atlas].map(([x,y,w,h])=>[x/1024,1-(y+h)/1024,w/1024,h/1024]).flat()}
  }
  bindings.set(mat,controls)
  return controls
}
export function showLeaves(mat,map,normal){
  const u=bindings.get(mat)
  if(!u)return
  u.bladeColour.value=map??null
  u.bladeNormal.value=normal??null
  u.sheetActive.value=map&&normal?1:0
}

export const sheetShader=`
  uniform sampler2D bladeColour, bladeNormal;
  uniform float sheetActive;
  uniform vec4 bladeRect[3];
  vec2 sourceUV(vec2 p){
    float u=clamp(p.x*3.,0.,2.99999);
    vec4 r=bladeRect[int(floor(u))];
    return r.xy+vec2(fract(u),p.y)*r.zw;
  }
`
export const sheetColour=`
  #ifdef USE_MAP
    if(sheetActive>.5) diffuseColor*=texture2D(bladeColour,sourceUV(vMapUv));
    else diffuseColor*=texture2D(map,vMapUv);
  #endif
`

// Share the RGBA atlas and original cutouts with the shadow pass. Closing
// the close-up clears both passes without keeping a second GPU allocation.
export function bindLeafShadow(shadow,mat){
  const controls=leafSheet(mat)
  if(!controls)return
  shadow.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,controls)
    shader.fragmentShader=sheetShader+shader.fragmentShader.replace('#include <map_fragment>',sheetColour)
  }
}

// At full resolution the native normal replaces both fallback lookups.
export const sheetNormals=chunk=>chunk.replace('vec3 mapN =',`
    vec3 mapN;
    if(sheetActive>.5) mapN=texture2D(bladeNormal,sourceUV(vNormalMapUv)).xyz*2.-1.;
    else {
      mapN =`).replace('mapN.xy *= normalScale;',`
    }
    mapN.xy *= normalScale;`)
