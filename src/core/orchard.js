// Yard-local ground anchors. Both the orchard meshes and walking routes use these coordinates.
export const orchardTrees=[1060,1300,1532].flatMap(y=>[-742,-94,220].map(x=>[x,y]))
export const orchardCart=[-659,1387,-477,1455]
const [l,t,r,b]=orchardCart
export const orchardBlocks=[[[l-26,t-12],[r+26,t-12],[r+26,b+12],[l-26,b+12]],
  ...orchardTrees.map(([x,y])=>Array.from({length:8},(_,i)=>[x+54*Math.cos(i*Math.PI/4),y+25*Math.sin(i*Math.PI/4)]))]
