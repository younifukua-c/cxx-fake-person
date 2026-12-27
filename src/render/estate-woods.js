import * as T from '/three/three.module.js'
import {estateTrees,nearby} from '../core/woodland.js'
import {treeGrowth} from '../core/timber.js'
import {depth,vertical,group} from './estate-craft.js'
import {forestSpecimens} from './forest-specimens.js'
import {groveYaw} from './climb-surface.js'
import {woodlandGrass} from './estate-woodgrass.js'
import {W,H} from './lens.js'
import {primaryOutline} from '../core/primary-bath.js'
import {yardOrigin} from '../core/property-space.js'

const west=primaryOutline[0][0]-yardOrigin[0],north=primaryOutline[1][1]-yardOrigin[1]
const east=primaryOutline[2][0]-yardOrigin[0],south=primaryOutline[3][1]-yardOrigin[1]

// The surveyed grounds and the remote forest share shape/material buffers.
// Camera batches contain live trees only. Rebuild on tile, growth or cut changes.
export function estateWoods(a,yard,interactive){
  const root=group(yard),batches={},pose=new T.Object3D(),tint=new T.Color()
  root.name='Pasture and ridge trees'
  woodlandGrass(a,yard,estateTrees)
  const shapes=forestSpecimens(a)
  for(const [kind,shape] of Object.entries(shapes)){
    const count=kind==='stump'?estateTrees.length:estateTrees.filter(t=>t.kind===kind).length
    batches[kind]=shape.parts.map(([geometry,material])=>{
      const mesh=new T.InstancedMesh(geometry,material,count)
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
      mesh.name='Estate '+kind
      mesh.frustumCulled=false
      mesh.castShadow=mesh.receiveShadow=true
      mesh.count=0
      root.add(mesh)
      return mesh
    })
  }
  let lastKey,cuts
  function update(cx,cy,scale,life,day=1,indoors=false){
    const x=Math.round(cx/320)*320,y=Math.round(cy/160)*160
    const w=Math.ceil(W/(2*scale*160))*160+608,h=Math.ceil(H/(2*scale*160))*160
    const key=[x,y,w,h,day,life?.timber?.revision,indoors].join()
    if(key===lastKey&&cuts===life?.timber?.cuts)return
    lastKey=key;cuts=life?.timber?.cuts
    for(const mesh of root.children)mesh.count=0
    const visible=interactive?nearby(x-w,y-h-210,x+w,y+h+980):estateTrees
    for(const t of visible){
      // Section foreground crowns with the roof while viewing the hall.
      // Projection and clearance use different radii. No tree is cut in the save.
      if(indoors&&t.y>=498&&t.y-t.height<493&&t.x+t.height*.5> -1024&&t.x-t.height*.5<580)continue
      if(indoors&&t.y>=north&&t.y-t.height<south&&t.x+t.height*.5>west&&t.x-t.height*.5<east)continue
      const f=treeGrowth(life,day,t)
      if(t.elm!=null){
        const elm=a.farmElms[t.elm]
        elm.visible=f>0
        elm.scale.setScalar(t.height/825*f)
        if(f)continue
      }
      const kind=f?t.kind:'stump'
      const size=f?f*t.height/shapes[kind].height:t.radius/shapes.stump.radius
      const angle=groveYaw(t)
      pose.position.set(t.x,t.altitude,(t.y+t.altitude*vertical)/depth)
      pose.scale.set(size*(1+.1*Math.cos(angle)),size,size*(1+.1*Math.sin(angle)))
      pose.rotation.y=angle
      pose.updateMatrix()
      tint.set([0xf0ebca,0xc9dcc5,0xffdec1,0xf2fff9][Math.abs(t.x+t.y)%4])
      for(const mesh of batches[kind]){
        mesh.setMatrixAt(mesh.count,pose.matrix)
        mesh.setColorAt(mesh.count++,tint)
      }
    }
    for(const mesh of root.children){
      mesh.visible=mesh.count>0
      if(!mesh.visible)continue
      for(const attr of [mesh.instanceMatrix,mesh.instanceColor]){
        attr.clearUpdateRanges()
        attr.addUpdateRange(0,mesh.count*attr.itemSize)
        attr.needsUpdate=true
      }
    }
  }
  if(!interactive)update(0,0,1,null)
  return update
}
