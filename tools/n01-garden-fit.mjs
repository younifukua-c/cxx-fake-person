// Source measurements only. No meshes, scene graph, simulation or archive writes.
import {readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {fileURLToPath} from 'node:url'

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8')
function requireText(source,...parts){
  for(const text of parts)if(!source.includes(text))throw Error('Recheck garden fitting '+text)
}
function numbers(source,pattern){
  const hits=Array.from(source.matchAll(new RegExp(pattern.source,'g')))
  if(hits.length!==1)throw Error('Ambiguous fitting '+pattern)
  const values=hits[0][1].split(',').map(Number)
  if(!values.every(Number.isFinite))throw Error('Non-numeric fitting '+pattern)
  return values
}
const round=n=>Math.round(n*1e4)/1e4
const xyz=([x,up,z=0],unit)=>[x,z,up].map(v=>round(v*unit))

function plotCentres(field,earth,mm){
  requireText(earth,'[(i%4-1.5)*.8,(Math.floor(i/4)-1)*.72]')
  requireText(field,'length:12','x=u*scaleX+sin(i*4.7)*7,z=v*scaleZ',
    '7*sin(.021*x)+4*cos(.047*x+.5)','z:z+bend(x)+cos(1+i*2.1)*6')
  const [sx]=numbers(field,/const scaleX=(\d+),/)
  const [sy]=numbers(field,/,scaleZ=(\d+)/)
  // Source plot origins before garden.rotation and before the soil height.
  return Array.from({length:12},(_,i)=>{
    const x=(i%4-1.5)*.8*sx+Math.sin(i*4.7)*7
    const bend=7*Math.sin(.021*x)+4*Math.cos(.047*x+.5)
    const y=(Math.floor(i/4)-1)*.72*sy+bend+Math.cos(1+i*2.1)*6
    return {index:i,xy:[round(x*mm),round(y*mm)]}
  })
}

function fruitLayout(field,hand,readSource){
  if(field.includes('tomatoSockets.map(')){
    const condition=readSource('src/render/garden-condition.js')
    const stock=readSource('src/core/garden-stock.js')
    requireText(field,'vine.scale.setScalar(plantScale(b))','cluster.userData.fruitId=target?.id')
    requireText(hand,'fruit.userData.fruitId=target.id','socket.map(value=>value/100)')
    requireText(condition,'b?.growth>42','.12+.91*Math.sqrt(clamp(b?.growth??0,0,100)/100)')
    const data=condition.match(/tomatoSockets=Object\.freeze\((\[\[[-\d.,\[\]]+\]\])\.map/)[1]
    return {sockets:JSON.parse(data),order:numbers(stock,/ripeningOrder=\[([\d,]+)\]/),
      scaled:1.03,fruitIds:true}
  }
  // The published bed stores sockets in ripening order. Keep the hand's
  // permanent slot order when measuring a pre-ID snapshot.
  requireText(field,'head.scale.setScalar(.22+(b?.growth||0)*.008)','vine.scale.copy(head.scale)')
  const order=numbers(hand,/sequence=\[([\d,]+)\],picked/)
  const axes=['x','y','z'].map(axis=>numbers(hand,new RegExp(axis+'=\\[([-\\d.,]+)\\]\\[j\\]')))
  const sockets=order.map((_,j)=>axes.map(axis=>round(axis[j]*100)))
  const points=JSON.parse(field.match(/const fruits=(\[\[[-\d.,\[\]]+\]\])\.map/)[1])
  if(JSON.stringify(points)!==JSON.stringify(order.map(j=>sockets[j])))throw Error('Field/hand slot drift')
  return {sockets,order,scaled:1.02,fruitIds:false}
}

function irrigationCan(gear){
  // Tool-local units only. No metric scale is specified for the HUD.
  const body=gear.split("}else if(id==='can'){")[1].split("}else if")[0]
  const side=numbers(body,/v\(\.1,\.2\),v\(([\d.,]+)\)/)
  const top=numbers(body,/v\(-\.11,\.32\),v\(([\d.,]+)\)/)
  const nozzle=numbers(body,/rod\(g,brass,v\(-\.34,\.26\),v\(([-\d.,]+)\)/)
  requireText(body,'[.134,0]','[.096,.25]',',.02,.058)')
  return {units:'source',axis:'x,forward,up',radius:.134,height:.25,
    handleKnots:[xyz(side,1),xyz(top,1)],nozzle:xyz(nozzle,1),outletRadius:.058}
}

// Intersect the actual segmented centreline at the pedicel height.
// Return a candidate point, never a claim of welded or supported meshes.
export function stemJoint(vine,index,slot){
  if(!Number.isInteger(index)||index<0||index>=12||!vine.sockets[slot])throw Error('Invalid stem')
  const height=vine.sockets[slot].stalkBase[2]
  const unit=vine.unitAtMaturity
  const v=height/(13*unit)-1
  const j=Math.floor(v+1e-8),t=v-j
  if(j<0||j>7||j===7&&t>1e-8)throw Error('Stalk above stem')
  const turn=index+j*2.4
  const at=(fn,k)=>round(4*unit*((1-t)*fn(k*turn)+t*fn(k*(turn+2.4))))
  return [at(Math.sin,.5),at(Math.cos,.6),height]
}

export function gardenFit(readSource=read){
  const field=readSource('src/render/estate-kitchen-garden.js')
  const earth=readSource('src/render/garden-earth.js')
  const hand=readSource('src/render/garden-plants.js')
  const [unit]=numbers(readSource('tools/estate-export.mjs'),/const unit=([\d.]+)/)
  const mm=unit*1000
  const {sockets,order,scaled,fruitIds}=fruitLayout(field,hand,readSource)
  if(sockets.length!==3||sockets.some(p=>p.length!==3||!p.every(Number.isFinite))||
    order.slice().sort().join(',')!=='0,1,2')throw Error('Review stem sockets')
  requireText(field,'crop.position.y=soilAt(x,z,beds)-1','[-x,h>60?18:24,-z],[0,8,0],2.1',
    '[-9,-12,-14],[-4,128,-18],4.2','j<17','inner=j>=10','b.growth>2',
    'turn=i+j*2.4,top=[4*sin(turn*.5),13*(j+1),4*cos(turn*.6)]','base,top,3.4-j*.21)',
    '0,.66*j,0,size,size,size','head.scale.setScalar(.22+(b?.growth||0)*.008)')
  requireText(earth,'rough(x,z)+.012,z,.018,.01,.013)','m.roughness=.93-.45*wet')
  const ripe=numbers(field,/a\.piece\(red,fruit,'fruitSkin',0x\w+,0,0,0,([\d.,]+)\)/)
  requireText(hand,'mesh(fruit,tomatoGeo,tomatoSkin).scale.set(.132,.111,.126)')
  const socketsMm=sockets.map(([x,h,z],slot)=>({
    slot,ripeIndex:order.indexOf(slot),centre:xyz([x,h,z],mm*scaled),
    stalkBase:xyz([0,h+(h>60?18:24),0],mm*scaled),calyx:xyz([x,h+8,z],mm*scaled)
  }))
  return {units:'mm',axis:'x,forward,up',plotCentres:plotCentres(field,earth,mm),
    soilToRoot:-mm,stake:[xyz([-9,-12,-14],mm),xyz([-4,128,-18],mm)],
    matureVine:{fruitIds,scaled,unitAtMaturity:mm*scaled,nominalRadii:xyz(ripe,mm*scaled),sockets:socketsMm},
    greens:{outerCount:10,innerCount:7,heartBase:xyz([0,10*.66,0],mm*1.02)},
    seed:{units:'source',radii:xyz([.018,.01,.013],1),aboveSoil:.012},
    can:irrigationCan(readSource('src/render/garden-gear.js'))}
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  console.log(JSON.stringify(gardenFit(),null,2))
}
