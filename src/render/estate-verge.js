import * as T from '/three/three.module.js'
import {depth,ground,group} from './estate-craft.js'
import {noise} from './garden-craft.js'
import {surface,loadSet} from './estate-surfaces.js'

export function verge(a,yard){
  const {piece,surfaces,shade,beam}=a
  const edge=group(yard)
  edge.name='Garden margin'
  for(const key of ['grass','rocks','shrub','cask','lamp']){
    surfaces[key]=surface(key,{prop:true,leaves:key==='grass'||key==='shrub'})
  }
  // Separate deterministic placement streams so asynchronous loading cannot
  // move a rock, change a crop or consume a resident's story seed.
  const islands=[[277,428,93],[313,413,62],[607,359,63],[171,562,64],[53,527,48],
    [620,231,38],[726,228,32],[766,314,60],[1097,312,71],[1145,416,42],[1213,638,52],
    [479,788,58],[100,668,44],[854,799,77],[756,697,51],[1425,474,43]]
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
  loadSet('grass',geos=>{
    const rng=noise(154)
    for(const [x,y,w] of islands){
      for(let i=0;i<16;i++){
        const size=73+rng()*87,u=rng()*6,r=w*(.3+rng()*.42)
        piece(edge,geos[i%8],'grass',i%3?0xd4e4ab:0xffe0a2,
          x+Math.sin(u)*r,-3,y/depth+Math.cos(u)*r,size,size,size,0,rng()*6)
      }
    }
    a.flush()
  })
  loadSet('shrub',geos=>{
    const rng=noise(134)
    for(const [x,y,w] of islands){
      const s=w*(.4+rng()*.37)
      piece(edge,geos[rng()<.5?0:1],'shrub',0xb9d29e,x-9,-5,y/depth-22,s,s,s,0,rng()*6)
    }
    a.flush()
  })
  for(const [x,y,w,d] of [[446,394,534,201],[142,539,185,144],[930,274,505,194],
      [688,248,229,120],[1292,307,460,163]])shade(edge,x,y/depth,w,d,2.5)
  loadSet('cask',geos=>{
    for(const [x,y,scale,turn] of [[281,416,96,-.4],[800,233,91,1.7],[1098,236,96,.55]]){
      const barrel=ground(yard,x,y)
      barrel.name='Rain cask '+x
      for(const g of geos)piece(barrel,g,'cask',0xffebd7,0,0,0,scale,scale,scale,0,turn)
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
  const stack=ground(yard,623,315)
  stack.rotation.y=-.3
  const rng=noise(82)
  for(let j=0;j<4;j++)for(let i=0;i<6-j;i++){
    const x=(i+j*.5-2.5)*13,h=6+j*11,f=rng()*12
    a.rod(stack,'wood',0x97593a,[x,h,-27],[x,h,f],13)
    a.rod(stack,'matte',0x98663c,[x,h,f],[x,h,f+1],11.8)
    for(let j=0;j<3;j++)a.rod(stack,'wood',0xa88d6b,[x,h,f+1+j*.22],[x,h,f+1.22+j*.22],10-j*2.6)
  }
  beam(stack,'wood',0x67422e,0,49,-9,104,6,58,-.2)
}
