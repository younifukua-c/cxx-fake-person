import * as T from '/three/three.module.js'
import {surface} from './estate-surfaces.js'

// Wood Table 001 is stained red. Use its grain as a modulation of the
// selected finish, without amplifying quantisation in the dark blue channel.
export function finishedWood(color,roughness){
  const mat=surface('veneer',{tint:color,normal:.42,rough:roughness})
  mat.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
      vec3 stain = texture2D(map, vMapUv).rgb;
      float figure = dot(stain, vec3(7.4, 8.0, 2.0));
      diffuseColor.rgb *= 0.55 + figure;
    `)
  }
  mat.name='finished wood'
  return mat
}

// A shallow eased edge on each floor strip. Keep the rim inside the
// clipped outline and use continuous grain across the top and the bevel.
export function floorFace(poly,y,grain,offset,positions,uv,indices){
  const box=new T.Box2().setFromPoints(poly)
  const cx=(box.min.x+box.max.x)/2,cz=(box.min.y+box.max.y)/2
  const dx=Math.max(.01,cx-box.min.x),dz=Math.max(.01,cz-box.min.y)
  const bevel=Math.min(.23,dx*.25,dz*.25)
  const direction=grain<.5?-1:1
  const along=direction/(180+offset*42),across=direction/(145+grain*46)
  const start=positions.length/3,n=poly.length
  for(const inset of [bevel,0]){
    for(const v of poly){
      const x=v.x+(cx-v.x)*inset/dx,z=v.y+(cz-v.y)*inset/dz
      positions.push(x,y+(inset-bevel)*.56,z)
      uv.push(grain+z*across,offset+x*along)
    }
  }
  for(let i=0;i<n;i++){
    const a=start+i,b=start+(i+1)%n
    indices.push(a,a+n,b,b,a+n,b+n)
  }
  return y-bevel*.56
}
