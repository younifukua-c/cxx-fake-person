import {group,depth,ground} from './estate-craft.js'
import {noise} from './garden-craft.js'
import {scanClumps} from './estate-woodgrass.js'
import {sedges} from './estate-sedge.js'
import {meadowGrass} from '../core/plant-swales.js'
import {attachPlant} from './plant-stands.js'
import {atPen,farmTrees} from '../core/estate-layout.js'

// Low timber field rails join the existing feed shelter. Leave the working
// side open to the cart approach. These rails never replace the iron boundary.
function paddockRails(a,root){
  const rng=noise(482)
  const points=[atPen(-265,-265),[3560,-90],[3780,-183],[3946,-462],
    [4537,-667],[4817,-504],[4725,103],[4620,118],[4380,147],atPen(265,145)]
  for(let i=1;i<points.length;i++){
    if(i===8)continue // Walk-through between the two gate posts.
    const [x,y]=points[i-1],[u,v]=points[i],dx=u-x,dz=(v-y)/depth
    const length=Math.hypot(dx,dz),angle=-Math.atan2(dz,dx)
    const sections=Math.ceil(length/226),pitch=length/sections
    for(let j=0;j<sections;j++){
      const px=x+dx*j/sections,pz=y/depth+dz*j/sections
      const h=(j?119:134)+rng()*9
      a.beam(root,'wood',0x77634e,px,h/2-5,pz,14,h+9,15,0,angle)
      const mx=px+dx*.5/sections,mz=pz+dz*.5/sections
      for(const top of [43,82,114]){
        a.beam(root,'wood',0x9e8867,mx,top-4,mz,pitch+1,10,6,0,angle)
        a.beam(root,'iron',0x423934,px,top-4,pz,15,3,16,0,angle)
      }
    }
  }
}

export function farmMeadow(a,yard){
  const root=group(yard)
  root.name='Lower pasture'
  paddockRails(a,root)
  // The access road and sill stay clear. Reed clumps return along ditch
  // margins, under the overhang, and beneath the eaves of the silo.
  const tuft=sedges(a)
  for(const {x,y,scale} of farmTrees){
    const tree=ground(root,x,y)
    a.shade(tree,0,0,354*scale,290*scale,.3)
  }
  meadowGrass(()=>{},site=>{
    const {stem,shadow}=tuft(root,site.x,site.y,-3,site.height,1.32)
    attachPlant(yard,site,stem)
    attachPlant(yard,site,shadow)
  })
  scanClumps(a,yard,root,place=>meadowGrass(place,()=>{}))
}
