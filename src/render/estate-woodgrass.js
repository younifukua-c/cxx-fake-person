import {depth,group,vertical} from './estate-craft.js'
import {loadSet} from './estate-surfaces.js'
import {drift} from '../core/plant-swales.js'
import {attachPlant} from './plant-stands.js'

export function scanClumps(a,yard,root,layout){
  loadSet('grass',scans=>{
    layout((site,shape,size,yaw,tint,h,width)=>{
      const z=(site.y+vertical*h)/depth
      const m=a.piece(root,scans[shape],'grass',tint,site.x,h-3,z,size*width,size,size,0,yaw)
      attachPlant(yard,site,m)
    })
    a.flush()
  })
}

export function woodlandGrass(a,yard,trees){
  const root=group(yard)
  root.name='Woodland grass'
  scanClumps(a,yard,root,place=>{
    for(const tree of trees)drift(tree,place)
  })
}
