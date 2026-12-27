import * as T from '/three/three.module.js'
import {wildflowers,flowerState,flowerTilt} from '../core/wildflowers.js'
import {depth} from './estate-craft.js'
import {W,H} from './lens.js'
import {bouquet,petals} from './flower-geometry.js'
import {flowerSurface} from './flower-surface.js'
import {plantChange} from './plant-stands.js'

export function fieldBlooms(yard){
  const mat=new T.MeshStandardMaterial({vertexColors:true,roughness:.68,side:T.DoubleSide})
  mat.userData.windKind='flower'
  const detail=flowerSurface(mat)
  const matrix=new T.Matrix4(),size=new T.Vector3(),tint=new T.Color(),turn=new T.Matrix4()
  const axis=new T.Vector3()
  const beds=[]
  for(const kind of ['basal',...Object.keys(petals)]){
    const sites=wildflowers.filter(p=>kind==='basal'||p.kind===kind)
    const group=new T.Group()
    group.name='Wildflowers '+kind
    yard.add(group)
    const batches=[false,true].map(close=>{
      const plants=new T.InstancedMesh(bouquet(kind,close),mat,sites.length)
      plants.name='Field '+kind+(close?' close':'')
      plants.receiveShadow=plants.castShadow=true
      plants.setColorAt(0,tint)
      group.add(plants)
      return plants
    })
    let last=-1,mask=0
    const previous=new Int32Array(sites.length)
    beds.push((life,cx,cy,scale)=>{
      let change=0,near=0
      if(scale>=2.35)for(let i=0;i<sites.length;i++){
        const p=sites[i]
        if(Math.abs(cx-p.x)<W/(2*scale)+60&&Math.abs(cy-p.y+20)<H/(2*scale)+60)near|=1<<i
      }
      if(kind!=='basal')for(const p of sites){
        const condition=flowerState(life,p.id)
        change=3*change+(condition==='broken'?2:condition==='picked'?1:0)
      }
      const patches=life?.trampled
      let dirty=last!==change
      for(let i=0;i<sites.length;i++){
        const signature=plantChange(patches?.marks[sites[i].id])
        if(previous[i]!==signature)dirty=true
        previous[i]=signature
      }
      if(!dirty&&mask===near)return batches[1].count
      mask=near
      last=change
      for(const plants of batches)plants.count=0
      for(let i=0;i<sites.length;i++){
        const {id,x,y,height}=sites[i],plants=batches[near>>i&1]
        const mark=patches?.marks[id]
        const state=kind==='basal'?'fresh':flowerState(life,id)
        if(state==='picked'||mark?.pulled)continue
        // A snapped stalk folds around its own root. The basal rosette
        // remains present and the original harvest point stays unchanged.
        const h=height/42,angle=flowerTilt(mark,state==='broken')
        matrix.makeRotationY(x*.38+y*.41)
        if(angle){
          const dx=mark?.dx??1,dz=mark?.dz??0
          axis.set(dz,0,-dx).normalize()
          matrix.premultiply(turn.makeRotationAxis(axis,angle))
        }
        matrix.scale(size.set(h,h,h)).setPosition(x,-1,y/depth)
        tint.setRGB(1,1,1)
        if(mark){
          const dry=T.MathUtils.smoothstep(mark.wear,.14,1)
          tint.setRGB(1-.18*dry,1-.54*dry,1-.8*dry)
        }
        plants.setColorAt(plants.count,tint)
        plants.setMatrixAt(plants.count++,matrix)
      }
      for(const plants of batches){
        plants.visible=plants.count>0
        if(!plants.visible)continue
        plants.instanceMatrix.needsUpdate=true
        plants.instanceColor.needsUpdate=true
        plants.computeBoundingSphere()
      }
      return batches[1].count
    })
  }
  for(const update of beds)update()
  return (life,cx,cy,scale)=>{
    let visible=0
    for(const update of beds)visible+=update(life,cx,cy,scale)
    detail(visible>0)
  }
}
