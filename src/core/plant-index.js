import {depth} from './country-space.js'
import {groundHerbs,lawnSites} from './plant-sites.js'
import {drift,vergeGrass,meadowGrass} from './plant-swales.js'
import {estateTrees} from './woodland.js'
import {wildflowers} from './wildflowers.js'
import {orchardFloor} from './orchard-floor.js'
import {riparianGrass,riparianSedges,trailSedges,ridgePlants} from './valley-plants.js'
import {wildPlant,wildPlantsAround} from './plant-country.js'

const blooms={daisy:'雏菊',flax:'亚麻花',buttercup:'毛茛'}
const width=96
const key=(u,v)=>u*16384+v
let sites
function init(){
  const byId=new Map(),grid=new Map()
  function add(item){
    item.kind??='grass'
    item.zone='yard'
    byId.set(item.id,item)
    const cell=key(Math.floor(item.x/width),Math.floor(item.y/(width*depth)))
    if(!grid.has(cell))grid.set(cell,[])
    grid.get(cell).push(item)
  }
  for(const flower of wildflowers){
    add({...flower,bloom:flower.kind,species:blooms[flower.kind],kind:'flower',radius:16})
  }
  const cluster=(item,j)=>{if(!j)add(item)}
  groundHerbs(cluster,cluster)
  for(const tree of estateTrees)drift(tree,add)
  vergeGrass(add)
  meadowGrass(add,add)
  orchardFloor(add)
  riparianGrass(add)
  riparianSedges(add)
  trailSedges(add)
  ridgePlants(add)
  lawnSites(add)
  return {byId,grid}
}

// Prepare during scene loading so the first outdoor footstep is cheap.
// Rule-only callers can still initialize the same index lazily.
export function preparePlants(){
  sites??=init()
}

export function plantById(id){
  return (sites??=init()).byId.get(id)??wildPlant(id)
}

// A person's foot queries only the adjacent cells. Do not sort an estate
// or generate a strip of plants each time a boot enters the swing phase.
export function visitPlants(x,y,radius,visit){
  wildPlantsAround(x,y,radius,visit)
  const {grid}=sites??=init()
  const z=y/depth
  for(let i=Math.floor((x-radius)/width);i<=Math.floor((x+radius)/width);i++){
    for(let j=Math.floor((z-radius)/width);j<=Math.floor((z+radius)/width);j++){
      const list=grid.get(key(i,j))
      if(list)for(const plant of list){
        const u=plant.x-x,v=(plant.y-y)/depth,d=u*u+v*v
        if(d<=radius*radius)visit(plant,d,u,v)
      }
    }
  }
}
