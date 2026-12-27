import {depth} from './country-space.js'
import {yardOrigin} from './property-space.js'
import {inPrimaryBath,primaryOutline} from './primary-bath.js'
import {pathAt} from './yard-tracks.js'
import {onPaving} from './well-site.js'

// Each seed produces positions before any texture loads. IDs use candidate
// numbers, not draw order, so hiding a neighbouring plant never shifts a save.
export function plantNoise(seed){
  let n=seed
  return ()=>((n=Math.imul(n,1664525)+1013904223>>>0)/4294967296)
}

const vertical=Math.sqrt(1-depth*depth)
const eastX=1564-yardOrigin[0],eastZ=(389-yardOrigin[1]+21*vertical)/depth
const bedroomSlope=(1564-1380)*depth/(389-57),bathSlope=(1497-1564)*depth/(599-389)

export function groundHerbs(blade,stem,stone){
  const rng=plantNoise(17559)
  for(let i=0;i<1400;i++){
    const root=-1060+2820*rng(),y=-260+1400*rng()
    if(root>-975&&root<352||root>=0&&y>60)continue
    const z=y/depth
    const size=rng()*45+17,slope=z<eastZ?bedroomSlope:bathSlope
    // Move the affected west-border plants out past the new foundation.
    // The original root IDs, counts and random sequence stay intact.
    const moved=root<0&&inPrimaryBath(root+yardOrigin[0],y+yardOrigin[1],size*1.6)
    const x=moved?root+primaryOutline[0][0]-160:root
    const clearance=(x-eastX-(z-eastZ)*slope)/Math.hypot(1,slope)
    const r=x<0?size:Math.min(size,clearance/1.2)
    const habit=plantNoise(17003+i*379)
    const stand=x<0?(y+260)/1400:(x-352)/(1760-352)
    const count=4+Math.floor(habit()*4),cell=Math.min(2,Math.max(0,Math.floor(3*stand+.8*(habit()-.5))))
    const bearing=habit()*Math.PI*2
    if(i%4===0){
      const rx=rng(),ry=rng()
      const dx=(x<0?-1:1)*r*(.66+.13*rx)
      if(r>0)stone?.(x+dx,z+r*(ry-.5),r,rx,ry)
    }
    const site={id:'leaf:'+i,x,y,height:r*.58,radius:r*.54,species:'林下阔叶草'}
    for(let j=0;j<7;j++){
      const tilt=rng()
      if(r<=0||j>=count)continue
      const age=j/(count-1),reach=r*(.77+.17*habit()-.29*age*age)
      const pitch=.04-.53*age-.17*tilt,yaw=bearing+j*2.4+.44*(habit()-.5)
      blade(site,j,cell,age,tilt,reach,reach*(.88+.16*habit()),pitch,yaw,(habit()-.5)*.33)
    }
  }
  for(let i=0;i<315;i++){
    const x=rng()*1420+28
    const y=i%3===0?Math.min(319,258+(x-935)*.18):i%3===1?1010-x*.41:572+x*.21
    if(i%3===0&&(x<615||x>920)||i%3===2&&x>399||i%3===1&&x>1169)continue
    const z=(y+rng()*21)/depth
    const site={id:'oat:'+i,x:x+12.5,y:(z+14)*depth,height:38,radius:16,species:'野燕麦'}
    const paved=onPaving(site.x,site.y,site.radius)
    for(let j=0;j<17;j++){
      const r=10+rng()*37
      const u=x+rng()*25,v=z+rng()*28,pitch=(rng()-.43)*.73,yaw=rng()*6
      if(!paved)stem(site,j,u,v,r,pitch,yaw)
    }
  }
}

// The live clumps share the same road wear input as the mesh. The optional
// sample function exposes the existing stand-alone terrain tests.
export function lawnSites(place,sample){
  const rand=plantNoise(7703)
  // The original lawn occupied the seed stream after seven five-draw blades.
  for(let k=0;k<35;k++)rand()
  let count=0
  for(let i=0;i<47000&&count<8900;i++){
    const x=32+rand()*1340,z=(232+rand()*587)/depth,y=z*depth
    if((x<543&&y<514)||(x<508&&y>603)||(x>865&&y<309)||
       (x>605&&x<756&&y<260)||(x>1070&&y<451))continue
    const surface=sample?.(x,z)
    const path=surface?.path??pathAt(x,z)
    const patch=.52+.23*Math.sin(x*.037+z*.016)+.21*Math.cos(z*.058-x*.031)
    if(path>.56||rand()>patch*(1-path))continue
    const size=(.47+.53*rand())*(.8+.58*patch)*(1-.73*path)
    // Consume the original random draws even for buried candidates.
    const yaw=rand()*6.28,hue=.17+.068*patch-.084*rand(),sat=.21+rand()*.25,lum=.32+rand()*.26
    if(!onPaving(x,y,8))place({id:'lawn:'+i,x,y,height:18*size,radius:8,species:'草坪草'},
      size,yaw,hue,sat,lum,surface?.y)
    count++
  }
}
