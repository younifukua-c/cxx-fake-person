import * as T from '/three/three.module.js'
import {depth,ground,group} from './estate-craft.js'
import {noise} from './garden-craft.js'
import {surface,loadSet} from './estate-surfaces.js'
import {byre} from '../core/estate-layout.js'
import {casks,woodBundles,woodRack} from '../core/farm-fixtures.js'
import {trackHandle} from './house-reach.js'
import {islands,vergeGrass} from '../core/plant-swales.js'
import {scanClumps} from './estate-woodgrass.js'

export function verge(a,yard){
  const {piece,surfaces,shade,beam}=a
  const edge=group(yard)
  edge.name='Garden margin'
  for(const key of ['grass','rocks','shrub','cask','lamp']){
    surfaces[key]=surface(key,{prop:true,leaves:key==='grass'||key==='shrub'})
  }
  // Separate deterministic placement streams so asynchronous loading cannot
  // move a rock, change a crop or consume a resident's story seed.
  loadSet('rocks',geos=>{
    const rng=noise(286)
    for(const [x,y,w] of islands){
      const g=geos[Math.floor(geos.length*rng())]
      const size=w*.24
      piece(edge,g,'rocks',0xf2f4ee,x,-3,y/depth,size,size*.78,size,0,rng()*6)
      shade(edge,x,y/depth,w*1.5,w*1.4,.8)
    }
    a.flush()
  })
  scanClumps(a,yard,edge,vergeGrass)
  loadSet('shrub',geos=>{
    const rng=noise(134)
    for(const [x,y,w] of islands){
      const s=w*(.4+rng()*.37)
      piece(edge,geos[rng()<.5?0:1],'shrub',0xb9d29e,x-9,-5,y/depth-22,s,s,s,0,rng()*6)
    }
    a.flush()
  })
  for(const [x,y,w,d] of [[446,394,534,201],[142,539,185,144],
      [688,248,229,120],[byre.x,byre.y-26,582,432]])shade(edge,x,y/depth,w,d,2.5)
  const taps=[]
  const water=new T.MeshStandardMaterial({color:0xd1e9e7,roughness:.12,transparent:true,opacity:.57,depthWrite:false})
  loadSet('cask',geos=>{
    for(const {id,x,y,scale,turn} of casks){
      const barrel=ground(yard,x,y)
      barrel.name='Rain cask '+id
      for(const g of geos)piece(barrel,g,'cask',0xffebd7,0,0,0,scale,scale,scale,0,turn)
      const h=scale*.54
      a.rod(barrel,'brass',0x98723d,[0,h,30],[0,h,49],5)
      a.rod(barrel,'brass',0x97773f,[0,h,48],[0,h-7,48],4)
      const handle=group(barrel,0,h,40)
      a.rod(handle,'iron',0x50463a,[0,0,0],[0,6,0],2)
      a.rod(handle,'brass',0xb18d4b,[-6,6,0],[6,6,0],2.5)
      const flow=new T.Mesh(new T.CylinderGeometry(1.5,.82,h-8,10),water)
      flow.position.set(0,(h-6)/2,48)
      flow.visible=false
      barrel.add(flow)
      const grip=group(barrel,0,h+6,40)
      grip.name=id+' tap grip'
      taps.push({id,flow,handle,grip})
      shade(barrel,0,0,166,166,2.3)
    }
    a.flush()
  })
  // A chimney lamp on the rain barrel lights the otherwise hidden approach to the well.
  const lantern=ground(yard,800,233)
  lantern.scale.setScalar(91/115)
  lantern.name='Well light'
  const light=new T.PointLight(0xffb357,58000,372)
  light.position.set(-12,134,15)
  lantern.add(light)
  a.glow(lantern,0,132,5,135,0xff9431,.86)
  a.glow(lantern,0,132,5,48,0xffda8a,.98)
  loadSet('lamp',([glass,metal,wick])=>{
    surfaces.chimney=new T.MeshStandardMaterial({color:0xffde99,transparent:true,opacity:.29,
      emissive:0xffab48,roughness:.14,depthWrite:false})
    for(const [g,k] of [[glass,'chimney'],[metal,'lamp'],[wick,'bulb']])
      piece(lantern,g,k,0xffebc2,0,96,0,65,65,65)
    a.flush()
  })
  // Split wood under the eaves.
  const stack=ground(yard,woodRack.x,woodRack.y)
  stack.name='Porch wood rack'
  const rows=Array.from({length:3},()=>group(stack))
  stack.rotation.y=-.3
  const rng=noise(82)
  for(let j=0;j<4;j++)for(let i=0;i<6-j;i++){
    const x=(i+j*.5-2.5)*13,h=6+j*11,f=rng()*12
    const row=rows[Math.min(2,j)]
    a.rod(row,'wood',0x97593a,[x,h,-27],[x,h,f],13)
    a.rod(row,'matte',0x98663c,[x,h,f],[x,h,f+1],11.8)
    for(let j=0;j<3;j++)a.rod(row,'wood',0xa88d6b,[x,h,f+1+j*.22],[x,h,f+1.22+j*.22],10-j*2.6)
  }
  beam(stack,'wood',0x67422e,0,49,-9,104,6,58,-.2)
  for(const x of [-44,44])beam(stack,'wood',0x594528,x,24,-10,7,49,40)
  return (life,action,amount,cupProgress=0)=>{
    rows.forEach((row,i)=>{row.visible=i<woodBundles(life)})
    for(const tap of taps){
      const fill=action?.cupSource===tap.id
      const rotation=fill?T.MathUtils.smoothstep(cupProgress,.38,.49)*(1-T.MathUtils.smoothstep(cupProgress,.76,.84)):
        action?.farmFixture===tap.id?amount:0
      tap.handle.rotation.y=rotation*1.48
      tap.flow.visible=rotation>.1
      const h=tap.handle.position.y
      const length=fill?7:h-8
      tap.flow.scale.y=length/(h-8)
      tap.flow.position.y=h-7-length/2
      tap.flow.scale.x=tap.flow.scale.z=rotation
      if(action?.farmFixture===tap.id){
        // Open the tap, lower the wrist into the stream, then shut it.
        const rinse=T.MathUtils.smoothstep(rotation,.74,1)
        tap.grip.position.set(0,tap.handle.position.y+6-24*rinse,40+8*rinse)
        trackHandle(action.homeReach,tap.grip,yard)
      }
    }
  }
}
