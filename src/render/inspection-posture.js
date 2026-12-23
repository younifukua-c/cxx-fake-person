// Applied after the idle pose. The eyes find the pocket before the chin
// follows, then the shoulders tip forward with the weight of the reach.
export function lookDown(neck,glanceDown,sign,focus,nod,lean,turn,lift=0,viewer=0){
  glanceDown?.(focus*(.95-.48*lift),sign*focus*(.84-.76*lift)+viewer)
  neck.rotation.x+=(.24-.095*lift)*nod
  neck.rotation.y+=sign*(.143-.124*lift)*turn
  neck.rotation.z-=sign*(.028*nod+.015*lean)
  if(glanceDown)neck.position.z+=4*nod+2*lean
  const spine=neck.parent
  spine.rotation.x+=.041*turn+.077*lean
  spine.rotation.y+=sign*.09*turn
  spine.rotation.z-=sign*.04*turn
}
