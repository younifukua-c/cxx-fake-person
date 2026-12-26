// Ground projection shared by picking and rendering. Keep IDs stable when
// a neighbour is added or moved. Height is in unprojected estate units.
export const wildflowers=[
  ['daisy-bed',327,594,'daisy',39],
  ['flax-bed',590,679,'flax',47],
  ['cups-gate',827,689,'buttercup',35],
  ['cups-well',860,284,'buttercup',36],
  ['daisy-well',930,149,'daisy',42],
  ['flax-turn',1337,119,'flax',55],
  ['cups-elm',1591,93,'buttercup',39],
  ['daisy-elm',1654,328,'daisy',47],
  ['daisy-track',2100,319,'daisy',44],
  ['flax-barn',2571,301,'flax',52],
  ['cups-byre',3402,389,'buttercup',41],
  ['daisy-field',4129,381,'daisy',42],
  ['flax-west',-282,692,'flax',52],
  ['cups-west',-747,633,'buttercup',36],
  ['daisy-grove',-1190,509,'daisy',48]
].map(([id,x,y,kind,height])=>({id,x,y,kind,height}))

export function flowerState(life,id){
  const state=life?.wildflowers?.[id]
  if(life?.trampled?.marks[id]?.dead)return 'broken'
  return state==='picked'||state==='broken'?state:'fresh'
}

export function setFlowerState(life,day,id,stage){
  const patches=life.trampled
  if(patches?.marks[id]?.pulled||stage==='fresh'&&patches?.marks[id]?.dead){
    delete patches.marks[id]
    patches.revision++
  }
  if(stage==='fresh'){
    delete life.wildflowers?.[id]
    delete life.regrow?.[id]
    return
  }
  life.wildflowers??={}
  life.regrow??={}
  life.wildflowers[id]=stage
  life.regrow[id]=day+(stage==='broken'?3:2)
}
