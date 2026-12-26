// Local survey coordinates of the creek remain stable when the estate expands.
// 125 units per metre. Both sides of the path follow the same bends.
export const valleyOffset=9400
export const riverX=x=>x+valleyOffset
export const atRiver=([x,y])=>[riverX(x),y]
export const footTrail=[[1725,1030],[2170,1080],[2570,1000],[3170,977],[3790,1147],
  [4420,1180],[5040,1030],[5780,777],[6360,755],[6940,876],[7520,913],
  [8160,832],[8790,881],[9420,1052],[9980,1109],[10440,1056],[riverX(1670),1043]]
export const trailEdge=side=>footTrail.map(([x,y],i)=>[x,y+side*(i===0?41:66+16*Math.cos(i*2.3))])
export function trailHeight(x){
  const i=footTrail.findIndex(p=>p[0]>=x)
  if(i<=0)return i===0?footTrail[0][1]:footTrail.at(-1)[1]
  const [x0,y0]=footTrail[i-1],[x1,y1]=footTrail[i]
  return y0+(x-x0)/(x1-x0)*(y1-y0)
}
