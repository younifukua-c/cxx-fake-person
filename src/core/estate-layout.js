// Positions refer to the centre of the threshold on the projected floor.
// Heights and depths use the unprojected units of the walking plane.
export const hayBarn={x:955,y:193,width:424,length:768,eaves:342,rise:122,opening:192,clearance:278,
  bay:185,setback:316}
export const barnFace=[hayBarn.x-hayBarn.width/2,hayBarn.y-hayBarn.eaves*.889,
  hayBarn.x+hayBarn.width/2,hayBarn.y+15]
export const insideBarnFace=(x,y)=>x>=barnFace[0]&&x<=barnFace[2]&&y>=barnFace[1]&&y<=barnFace[3]

// The screen is between the mantel and the dining passage. The viewer
// approaches from the right so nobody stands between the sofa and the set.
export const television={base:[636,467],yaw:.08,height:142,screen:[629,352],stand:[719,477]}
export const tvClearance=[[-77,-20],[59,-27],[79,-16],[79,16],[60,24],[-77,25]]
  .map(([x,y])=>[x+television.base[0],y+television.base[1]])
export const bathroomEntry={at:[1214,526],iconAt:[1232,354],hit:[1189,295,1271,470]}
