// Reuse the manor's walnut panels and ledger. Only the dry writing surface
// and the book catch the porch light. Keep the telephone at the indoor desk.
export function writingStand(c,interior){
  const top=new Path2D('M1389 715L1461 695L1563 735L1491 759Z')
  const front=new Path2D('M1392 717L1491 759L1491 843L1393 803Z')
  const side=new Path2D('M1491 759L1560 736L1558 819L1491 843Z')
  const board=document.createElement('canvas')
  board.width=408;board.height=346
  const layer=board.getContext('2d')
  layer.scale(2,2)
  layer.translate(-1370,-683)
  function wood(path,rectangle){
    layer.save();layer.clip(path)
    const [x,y,w,h,l,t,r,b]=rectangle
    layer.drawImage(interior,x*interior.width/1672,y*interior.height/941,w*interior.width/1672,h*interior.height/941,l,t,r,b)
    layer.restore()
    layer.strokeStyle='#26140c';layer.lineWidth=1.4;layer.stroke(path)
  }
  function edge(color,w,...pts){
    layer.strokeStyle=color;layer.lineWidth=w;layer.beginPath()
    for(const [x,y] of pts)layer.lineTo(x,y)
    layer.stroke()
  }
  wood(front,[1094,521,122,151,1391,709,101,143])
  wood(side,[1240,581,63,80,1488,731,75,120])
  layer.fillStyle='#2e170d68';layer.fill(side)
  wood(top,[882,674,68,38,1387,693,180,70])
  const glow=layer.createRadialGradient(1454,694,0,1466,719,98)
  glow.addColorStop(0,'#ffc37599');glow.addColorStop(1,'#bd652309')
  layer.fillStyle=glow;layer.fill(top)
  const trim=[[1389,715],[1491,759],[1563,735]]
  edge('#301408',6,...trim)
  edge('#915431',3,...trim)
  edge('#e09c53',1,...trim)
  edge('#794123',2,[1393,793],[1491,832],[1558,808])
  edge('#3e220f',5,[1491,762],[1491,840])
  layer.save()
  layer.translate(1460,724)
  layer.scale(.87,.91)
  layer.translate(-1180,-536)
  layer.clip(new Path2D('M1134 534L1165 515L1190 520L1195 519L1228 534L1199 557L1134 537Z'))
  layer.drawImage(interior,0,0,1672,941)
  layer.restore()
  edge('#2c170d',3,[1490,716],[1515,726])
  edge('#f5c875',1,[1491,715],[1499,718])
  return function drawStand(){
    c.save()
    c.shadowColor='#110a05bd';c.shadowBlur=11;c.shadowOffsetY=6
    c.drawImage(board,1370,683,204,173)
    c.restore()
  }
}
