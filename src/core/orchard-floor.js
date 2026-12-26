import {orchardTrees} from './orchard.js'
import {depth} from './country-space.js'
import {plantNoise} from './plant-sites.js'

export const orchardPaths=[
  [[-415,923],[-434,1014],[-396,1148],[-363,1284],[-425,1434],[-385,1575]],
  [[-769,1236],[-612,1244],[-446,1196],[-188,1214],[-28,1170],[125,1194],[392,1175]]
]
function trackEdge(points,t,offset){
  const f=(points.length-1)*t,i=Math.floor(f)
  const [x,y]=points[i],[u,v]=points[i+1]
  const dx=u-x,dz=(v-y)/depth
  const d=offset/Math.hypot(dx,dz)
  return [x+(f-i)*dx+dz*d,y/depth+(f-i)*dz-dx*d]
}

export function orchardFloor(place){
  const r=plantNoise(477)
  for(let n=0;n<120;n++)r()
  for(let j=0;j<42;j++){
    let x,z
    if(j<orchardTrees.length){
      const [u,w]=orchardTrees[j]
      x=u+24
      z=w/depth-11
    }else if(j<20){
      x=-872+(j-orchardTrees.length)*1210/(19-orchardTrees.length)
      z=1630/depth-17
    }else if(j<31){
      x=j%2?-865:358
      z=(974+(j-20)*59)/depth
    }else{
      const point=trackEdge(orchardPaths[j%2],(j-31)/11,(j%3?1:-1)*(60+r()*42))
      x=point[0]
      z=point[1]
    }
    for(let i=0;i<10;i++){
      const u=x+r()*68-34,w=z+r()*84-42
      const size=14+r()*28,tint=Math.floor(r()*5),yaw=r()*6.28
      const flower=i<=2,height=flower?size*.75+r()*16:size*.79
      const angles=flower?Array.from({length:5},()=>r()*.48-.35):null
      const plant={id:'orchard:'+j+':'+i,x:u,y:w*depth,height,radius:size*.5,species:'果园牧草'}
      if(flower)Object.assign(plant,{kind:'flower',bloom:'meadow',species:'果园野花'})
      place(plant,i%3,j%3,size,tint,yaw,angles)
    }
  }
  return r
}
