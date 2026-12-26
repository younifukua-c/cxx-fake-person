import {cellSize,depth,survey,woodland,country} from './country-space.js'
import {plantNoise} from './plant-sites.js'
import {scan} from './plant-swales.js'

const scans=[4,6,7]
const margin=90
// Resolve only the current cell. Neither a walked trail nor a moving camera
// creates permanent objects for neighbouring wilderness tiles.
export function countryPlants(i,j,place,shrub,g=woodland(i,j)){
  const x0=i*cellSize,z0=j*cellSize
  if(x0>survey.west&&x0+cellSize<survey.east&&z0*depth>survey.north&&(z0+cellSize)*depth<survey.south)return
  const rand=plantNoise(g?.seed??(Math.imul(i,2561)^Math.imul(j,4177)))
  if(g?.tree&&rand()<.11){
    const size=88+rand()*83,yaw=rand()*6.28
    shrub?.(g.x-65,g.z-31,size,yaw)
  }
  if(!place)return
  for(let k=0;k<4;k++){
    const baseX=x0+55+rand()*(cellSize-110),baseZ=z0+55+rand()*(cellSize-110)
    const x=k||!g?baseX:g.x+48,z=k||!g?baseZ:g.z+16
    if(x>survey.west&&x<survey.east&&z*depth>survey.north&&z*depth<survey.south)continue
    for(const shape of scans){
      const size=(k?56:93)+rand()*64
      const u=x+rand()*76-38,v=z+rand()*76-38
      const yaw=rand()*6.28,color=rand()<.32?0xe4c887:0xa6b975
      if(Math.max(Math.abs(u-country.x),Math.abs(v-country.y/depth))>country.radius)continue
      scan(place,'wildgrass:'+i+':'+j+':'+k+':'+shape,shape,u,v*depth,size,yaw,color)
    }
  }
}

// A short bounded cache is shared by local foot and pointer queries only.
// Remote camera batches never keep these records alive.
const cells=new Map()
function cell(i,j){
  const key=i+':'+j
  if(!cells.has(key)){
    const plants=[]
    countryPlants(i,j,item=>{
      item.kind='grass'
      item.zone='yard'
      plants.push(item)
    })
    if(cells.size===36)cells.delete(cells.keys().next().value)
    cells.set(key,plants)
  }
  return cells.get(key)
}
export function wildPlant(id){
  if(typeof id!=='string'||!id.startsWith('wildgrass:'))return
  const [,i,j]=id.split(':').map(Number)
  if(!Number.isSafeInteger(i)||!Number.isSafeInteger(j))return
  return cell(i,j).find(item=>item.id===id)
}
export function wildPlantsAround(x,y,radius,visit){
  const z=y/depth,dist=radius+margin
  if(x-dist>survey.west&&x+dist<survey.east&&y-dist*depth>survey.north&&y+dist*depth<survey.south)return
  for(let i=Math.floor((x-dist)/cellSize);i<=Math.floor((x+dist)/cellSize);i++){
    for(let j=Math.floor((z-dist)/cellSize);j<=Math.floor((z+dist)/cellSize);j++){
      for(const plant of cell(i,j)){
        const u=plant.x-x,v=(plant.y-y)/depth,d=u*u+v*v
        if(d<=radius*radius)visit(plant,d,u,v)
      }
    }
  }
}
