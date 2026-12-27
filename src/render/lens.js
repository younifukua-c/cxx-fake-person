// The same coordinate space is used for photography, gestures and hit testing.
export const W=1672, H=941
// A 16:9 display leaves four physical pixels outside the 1672:941 stage
// at 8K. CSS rounds its fitted height down to a fraction below 4320.
export function fitsNative8K({width,height},ratio){
  const pixels=width*ratio
  return pixels>=7680||Math.round(height*ratio)>=4320&&Math.round(pixels)>=Math.round(4320*W/H)
}
export const clamp=(n,min,max)=>Math.min(max,Math.max(min,n))
const orbit=['gu','starboard','rear','port']
export const shots=[...orbit,'eyes','counter','boots','palms','gu-action','signing','aside','mom','mom-hands','dad','dad-hands']

export function lens(){
  let shot='gu',heading=0
  let scale=1,x=0,y=0
  const frame=()=>({shot,heading,scale,x,y})
  const point=(u,v)=>[(u-x)/scale,(v-y)/scale]
  function pan(dx,dy){
    x=clamp(x+dx,W*(1-scale),0)
    y=clamp(y+dy,H*(1-scale),0)
  }
  function zoom(factor,u,v){
    const [a,b]=point(u,v)
    scale=clamp(scale*factor,1,5)
    pan(u-a*scale-x,v-b*scale-y)
  }
  function cut(id){
    if(orbit.includes(id))heading=orbit.indexOf(id)
    shot=id
    scale=1;x=0;y=0
  }
  function look(dir){
    const subject=shot.split('-')[0]
    if(subject==='mom'||subject==='dad'){
      cut(dir==='down'||(dir!=='up'&&shot===subject)?subject+'-hands':subject)
      return
    }
    if(dir==='left'||dir==='right')cut(orbit[(heading+(dir==='right'?1:3))%4])
    else if(dir==='up'){
      if(shot==='palms'||shot==='boots')cut('counter')
      else if(shot==='counter')cut(orbit[heading])
      else if(shot!=='eyes')cut('eyes')
    }else if(dir==='down'){
      if(shot==='eyes')cut(orbit[heading])
      else if(shot==='counter'||shot==='palms'||shot==='rear')cut('boots')
      else if(shot!=='boots')cut('counter')
    }
  }
  return {frame,point,pan,zoom,look,cut}
}

// There are no cursor hints or discovery markers in the close view. Only
// deliberate attention (or a click) leaves a subject available for a question.
export function interest(shot,x,y){
  const inside=(l,t,r,b)=>x>=l&&x<=r&&y>=t&&y<=b
  switch(shot){
    case 'mom-hands':case 'dad-hands':return 'hand'
    case 'mom':case 'dad':if(y>690)return 'hand';break
    case 'counter':
    case 'signing':
      if(inside(155,495,355,780))return 'screen'
      if(inside(1195,483,1480,781))return 'work'
      if(inside(400,346,1180,868))return 'sign'
      if(inside(195,115,475,465)||inside(1150,120,1420,438))return 'hand'
      break
    case 'rear':
      if(inside(875,612,1168,940))return 'bag'
      if(inside(233,693,362,786))return 'work'
      break
    case 'gu':
      if(inside(251,710,470,886)||inside(1130,680,1320,827))return 'hand'
      if(inside(1117,813,1350,940))return 'work'
      if(inside(456,815,1058,940))return 'sign'
      if(inside(839,401,1088,740))return 'bag'
      break
    case 'boots':if(inside(390,150,1357,805))return 'shoe';break
    case 'palms':return 'hand'
    case 'eyes':if(inside(425,115,1260,780))return 'sick';break
    case 'port':
      if(inside(852,270,995,407))return 'injury'
      if(inside(953,704,1300,863))return 'hand'
      break
    case 'starboard':if(inside(149,600,793,888))return 'hand';break
  }
  return ''
}
