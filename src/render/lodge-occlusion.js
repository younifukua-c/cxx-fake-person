import {W,H} from './lens.js'

// Screen-space silhouettes of the painted furniture. A depth test uses
// the actor's floor position, never the zoomed screen or the head position.
// Subtract each silhouette from this actor's draw only. Repainting the
// background would also erase other people, shadows and the live props.
function foreground(inFront,path){
  const visible=new Path2D(path)
  visible.rect(-1,-1,W+2,H+2)
  return {inFront,visible}
}
const layers=[
  foreground((x,y)=>x>1012&&y<587,
    'M1080 511L1107 504L1106 474Q1121 456 1150 473L1149 503L1180 495L1314 564L1303 669L1228 688L1085 608Z'),
  foreground((x,y)=>y<445&&x>765&&x<1090,
    'M849 365L1016 321L1065 316L1067 518L850 540Z'),
  foreground((x,y)=>y<287&&x<895,
    'M660 250L795 218L848 243L831 323L660 345Z'),
  foreground((x,y)=>y<358&&x>708&&x<1000,
    'M734 299L925 269L959 310L927 347L770 379Z'),
  foreground((x,y)=>x>407&&x<722&&y<497,
    'M493 454Q479 411 499 410Q588 383 601 399L608 427L648 441Q661 449 647 462L645 504L623 523L540 545L505 529L501 476Z'),
  // The near arm lies between the hip and the viewer. Knees and boots
  // extend beyond its front edge and must not be sliced off by the apron.
  foreground((x,y,p)=>p.seatContact&&p.gait?.seat>0&&x>490&&x<660&&y>497&&y<570,
    'M495 457Q497 445 514 454L533 466Q539 469 537 477L517 492L503 475Z'),
  foreground((x,y)=>x>476&&x<818&&y<585-.22*(x-610),
    'M570 511L616 502L615 489L632 486L637 498L680 491L681 482L689 470L696 478L697 487L701 486L726 522L718 532L715 560L705 563L703 540L611 559L610 592L599 595L598 557L583 539L582 564L574 562Z'),
  foreground((x,y)=>x>393&&x<912&&y<681-.245*(x-562),
    'M478 564Q488 548 508 561L525 583L546 577L538 556L546 551L578 568L753 527L765 494Q779 480 794 499L811 509Q834 513 832 539L817 554L813 619L562 676L514 662L495 604Z'),
  // The plants, crockery and two stepped shelves stand in front of the
  // passage, on the room side of the diagonal storeroom wall.
  foreground((x,y)=>x<708&&y>493&&y<768,
    'M312 527L422 507L505 619Q512 616 521 622L525 617L531 631L548 622L558 635L581 647L604 671L603 713L615 711L642 737L642 789L604 794L576 755L410 799L341 627Z'),
  foreground((x,y)=>x>1240&&y<762,
    'M1322 582L1473 448L1652 558L1619 590L1410 597L1379 811L1342 815L1343 604Z'),
  foreground((x,y)=>x>1160&&y<739,
    'M1220 702L1250 697L1250 783L1220 783Z')
]

// Only fixed walls, the built-in preparation counter and the porch remain
// in the empty room. Printed furniture keeps its original silhouette.
const structure=[layers[1],layers[2],layers[8],layers[9],layers[10]]
export function clipStructure(c,x,y){
  for(const {inFront,visible} of structure)if(inFront(x,y))c.clip(visible,'evenodd')
}
export function clipToRoom(c,p,models){
  if(models){
    clipStructure(c,p.x,p.y)
    models.clip(c,p)
  }else for(const {inFront,visible} of layers)if(inFront(p.x,p.y,p))c.clip(visible,'evenodd')
}
