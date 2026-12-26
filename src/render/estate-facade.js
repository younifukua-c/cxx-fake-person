import * as T from '/three/three.module.js'
import {ground,depth} from './estate-craft.js'
import {timberForms,finishSurface} from './estate-surfaces.js'
import {noise} from './garden-craft.js'

const sides=[-1,1],ivory=0xe8dfc4,green=0x355646,brass=0xb48249
const sill=73,lintel=195,peak=551,half=177,rise=104
const windows=[[164,113,1],[peak,191,2],[950,134,1]]

// Keep the stone wing, window recesses and both timber extensions on the
// same local axes. Only the caller decides when to cut this wall away.
export function facade(a){
  const root=ground(a.scene,150,938)
  root.name='FarmhouseFront'
  root.rotation.y=Math.atan2(209/depth,1086)
  const length=Math.hypot(1086,209/depth)
  const {beam,piece,surfaces}=a,rng=noise(241),timber=timberForms(),painted=timberForms(true)
  surfaces.clapboard=surfaces.wood.clone()
  surfaces.clapboard.normalScale.setScalar(.76)
  surfaces.clapboard.color.setRGB(1.62,1.38,1.21)
  // The paint covers the brown albedo, but preserves scanned grain and wear.
  surfaces.enamel=finishSurface('paint')
  surfaces.enamel.normalScale.setScalar(.32)
  surfaces.casement=surfaces.windowGlass.clone()
  surfaces.casement.setValues({name:'FarmhouseGlass',transparent:true,depthWrite:false,
    opacity:.48,color:0xb4cadd,emissive:0xb66626})
  surfaces.muslin=surfaces.linen.clone()
  surfaces.muslin.setValues({color:0xffe3bc,emissive:0xb06029,emissiveMap:surfaces.linen.map})
  surfaces.fieldstone=surfaces.stone.clone()
  surfaces.fieldstone.normalScale.setScalar(.88)
  const blocks=Array.from({length:4},()=>{
    const g=new T.BoxGeometry(1,1,1,3,3,3)
    const {position,uv}=g.attributes
    const offset=rng()
    for(let i=0;i<position.count;i++){
      const v=new T.Vector3().fromBufferAttribute(position,i)
      const base=v.clone().clampScalar(-1/6,1/6)
      const n=v.sub(base).normalize()
      const lift=Math.sin(base.x*27+base.y*45+offset*91)*.023
      base.multiplyScalar(2.4).addScaledVector(n,.10+lift)
      position.setXYZ(i,base.x,base.y,base.z)
      uv.setXY(i,offset+uv.getX(i)*.22,offset+uv.getY(i)*.12)
    }
    g.computeVertexNormals()
    return g
  })
  const board=(color,x,y,z,w,h,d,rx=0,rz=0,kind='enamel')=>{
    const shape=kind==='enamel'?painted:timber
    piece(root,shape(w,h,d,Math.floor(rng()*7)),kind,color,x,y,z,w,h,d,rx,0,rz)
  }
  const oak=(...args)=>board(...args,0,'clapboard')
  const stone=(lo,hi,y,h,row,z)=>{
    const colors=[0xa49179,0x907d69,0x73685d,0x97866c,0x928371,0x7c7060]
    for(let u=lo;u<hi;){
      let w=25+rng()*28
      if(u===lo&&row%2)w*=.58
      if(u+w>hi-16)w=hi-u
      piece(root,blocks[Math.floor(rng()*blocks.length)],'fieldstone',colors[Math.floor(rng()*colors.length)],
        u+w/2,y,z+rng()*1.45,w-.35,h-.15,12+rng()*2,0,0,(rng()-.5)*.043)
      u+=w
    }
  }
  // Leave openings all the way through the wall and its inside lining.
  const bays=[[0,peak-half,windows[0]],[peak-half,peak+half,windows[1]],[peak+half,length,windows[2]]]
  for(const [left,right,[cx,w]] of bays){
    const masonry=cx===peak
    const span=(lo,hi,bottom,top)=>{
      beam(root,'matte',masonry?0x594c3e:0x39271d,(lo+hi)/2,(bottom+top)/2,4,hi-lo,top-bottom,14)
      const rows=Math.round((top-bottom)/(masonry?17:14)),step=(top-bottom)/rows
      for(let i=0;i<rows;i++){
        const y=bottom+(i+.5)*step
        if(masonry)stone(lo,hi,y,step,i,13)
        else for(let u=lo;u<hi;){
          let width=126+rng()*156
          if(u+width>hi-58)width=hi-u
          const color=new T.Color(0xe3b58f).multiplyScalar(.79+.24*rng())
          oak(color,u+width/2,y,13,width-.37,step+.81,3.9,-.154)
          beam(root,'matte',0x2a211f,u+width/2,y-step*.5,15.8,width-.5,1,.6)
          u+=width
        }
      }
    }
    span(left,cx-w/2,32,236)
    span(cx+w/2,right,32,236)
    span(cx-w/2,cx+w/2,32,sill)
    span(cx-w/2,cx+w/2,lintel,236)
  }
  for(let row=0;row<3;row++)stone(0,length,row*18-13,18,row,25)
  oak(0xf6d8aa,length/2,36,25,length,9,21,0)
  for(const x of [4,peak-half,peak+half,length-4]){
    oak(0xb59572,x,134,18,12,204,11,0)
    for(const y of [47,116,200])beam(root,'iron',0x604634,x,y,24,2.3,2.3,1)
  }
  for(const [x,w,count] of windows){
    casement(a,root,board,x,w,count)
    if(count===1)flowerBox(a,root,board,x,w,rng)
  }
  porchLight(a,root,length-66)
  roof(a,root,board,stone,length,rng)
  return root
}

function porchLight(a,p,x){
  const {beam,rod,glow,piece}=a
  const iron=0x463629
  beam(p,'iron',iron,x,151,18,13,41,5)
  rod(p,'iron',iron,[x,165,18],[x,165,47],3.5)
  rod(p,'iron',brass,[x,148,18],[x,164,40],2.8)
  rod(p,'iron',iron,[x,152,44],[x,166,44],3)
  for(const y of [118,148]){
    beam(p,'iron',iron,x,y,44,24,4,24)
    beam(p,'iron',brass,x,y+2,44,22,1.5,22)
  }
  piece(p,new T.CylinderGeometry(4,19,9,4),'iron',iron,x,155,44,1,1,1,0,Math.PI/4)
  beam(p,'bulb',0xffdd97,x,133,44,18,27,18)
  for(const s of sides)for(const t of sides)
    rod(p,'iron',iron,[x+s*9,118,44+t*9],[x+s*9,149,44+t*9],2.4)
  glow(p,x,133,58,182,0xff7c28,.53)
  glow(p,x,133,58,64,0xffca71,.85)
}

function casement(a,p,board,x,width,count){
  const {beam,rod,piece,glow}=a
  const h=lintel-sill,mid=(sill+lintel)/2
  for(const s of sides){
    const edge=x+s*width/2
    board(ivory,edge,mid,10,8,h+8,28)
    board(0xf7efd6,edge+s*4,mid,24,3,h+12,3)
    board(ivory,x,mid+s*h/2,13,width+19,8,25)
    board(0xf7efd6,x,mid+s*(h/2+5),17,width+26,3,27)
    // Paired working shutters with louvres, centre rail and strap hinges.
    const w=count===2?44:width*.39,cx=edge+s*(14+w/2)
    for(const t of sides)board(green,cx+t*(w-5)/2,mid,24,5,h,5)
    for(const y of [sill+3,mid,lintel-3])board(0x2d4b3c,cx,y,24,w-8,6,5)
    for(let i=0;i<2;i++)for(let j=0;j<10;j++){
      board(j%3?green:0x426750,cx,sill+8+i*h/2+j*5,23.5,w-9,5.6,2.5,-.49)
    }
    for(const y of [sill+10,lintel-10]){
      const pin=edge+s*10
      rod(p,'iron',0x302c27,[pin,y-5,26],[pin,y+5,26],3)
      beam(p,'iron',0x36352c,pin+s*8,y,27,17,3,2)
      for(const k of [5,14])rod(p,'iron',brass,[pin+s*k,y,28],[pin+s*k,y,29],1.5)
    }
  }
  const bay=width/count
  if(count===2)board(ivory,x,mid,12,8,h,22)
  for(let i=0;i<count;i++){
    const cx=x-width/2+bay*(i+.5)
    beam(p,'casement',0xffffff,cx,mid,6,bay-6,h-6,1)
    for(let n=1;n<=2;n++)board(ivory,cx+(n/3-.5)*bay,mid,11,2.7,h-6,5)
    for(let n=1;n<=3;n++)board(ivory,cx,sill+n*h/4,12,bay-7,n===2?5.5:2.7,6)
  }
  // Drawn-back linen has folded edges. The centre stays clear to the room.
  const linen=new T.PlaneGeometry(1,1,36,14)
  const pos=linen.attributes.position
  for(let i=0;i<pos.count;i++){
    const u=pos.getX(i)+.5,t=pos.getY(i)+.5
    const fold=Math.cos(u*Math.PI*8)
    pos.setXYZ(i,u*(27+17*t*t+8*Math.cos(5*t)),h*t+fold*(1-t)*2,fold*(1.6+2*t))
  }
  linen.computeVertexNormals()
  for(const s of sides){
    piece(p,linen,'muslin',0xffddac,x-s*(width/2-1),sill,.8,1,1,1,0,s<0?Math.PI:0)
  }
  if(count===2){
    const left=x-bay/2
    rod(p,'iron',brass,[left,sill,-8],[left,sill+30,-8],4)
    piece(p,new T.CylinderGeometry(10,16,17,16),'bulb',0xffda96,left,sill+26,-8,1,1,1)
    glow(p,left,sill+25,17,141,0xff9d3f,.47)
  }
  glow(p,x,mid,19,width*1.9,0xffa65c,.18)
}

function flowerBox(a,p,board,x,w,rng){
  const {beam,rod,piece}=a
  for(const k of sides){
    beam(p,'iron',0x332e27,x+k*w*.37,52,35,5,4,36)
    rod(p,'iron',0x473e32,[x+k*w*.37,40,22],[x+k*w*.37,51,45],3)
    board(green,x+k*w/2,62,39,4,18,26)
  }
  board(green,x,62,51,w,18,4)
  board(0x536c4b,x,71,52,w+6,3,6)
  beam(p,'earth',0x62412c,x,67,39,w-4,4,21)
  const leaf=new T.SphereGeometry(1,6,4),bloom=new T.IcosahedronGeometry(1,0)
  for(let i=0;i<17;i++){
    const u=x+(i/16-.5)*(w-8),z=32+13*rng(),y=72+11*rng()
    rod(p,'foliage',0x4b622b,[u,66,z],[u,y+6,z],1.4)
    for(let j=0;j<9;j++){
      const r=j*2.4+u,dy=j%3===0?-3:3
      piece(p,leaf,'foliage',[0x62803c,0x344b29,0x839847][j%3],
        u+Math.sin(r)*6,y-5+dy,z+Math.cos(r)*6,4,1.45,9,rng()-.58,r)
    }
    if(i%4===1)continue
    const color=[0xdf5635,0xf5c286,0xf5b473,0xc63832][i%4]
    for(let j=0;j<8;j++){
      const r=2.4*j
      piece(p,bloom,'foliage',color,u+Math.sin(r)*4,y+5+rng()*4,z+Math.cos(r)*4,3,2.6,3,r,0,r)
    }
  }
}

function roof(a,p,board,stone,length,rng){
  const {beam,piece,rod}=a
  const slope=rise/half,angle=Math.atan(slope)
  // A stone cross gable sits over the twin parlour sash.
  for(let i=0;i<7;i++){
    const span=half*(1-(i+.43)/7)
    stone(peak-span,peak+span,236+(i+.5)*rise/7,rise/7,i,13)
  }
  // Round attic vent with a dark opening, timber slats and a drip ring.
  beam(p,'matte',0x382b22,peak,252,7,61,62,4)
  piece(p,new T.CircleGeometry(24,32),'matte',0x241b15,peak,252,22,1,1,1)
  piece(p,new T.TorusGeometry(24,3,8,32),'enamel',ivory,peak,252,24,1,1,1)
  for(let y=-18;y<=18;y+=6)board(green,peak,252+y,24,2*Math.sqrt(22*22-y*y),4,3,-.5)
  a.surfaces.weatheredTiles=a.surfaces.tiles.clone()
  a.surfaces.weatheredTiles.color.set(0x93b3ca)
  a.surfaces.weatheredTiles.normalScale.setScalar(.26)
  a.surfaces.weatheredTiles.roughness=.88
  const tiles=Array.from({length:7},()=>{
    const tile=new T.BoxGeometry(1,1,1)
    const uv=tile.attributes.uv,u=rng(),v=rng()
    for(let i=0;i<uv.count;i++)uv.setXY(i,u+uv.getX(i)/15,v+uv.getY(i)/13)
    return tile
  })
  // Stagger the exposed ends of the slates, including the gable returns.
  function courses(x,y,z,width,rows,rx,ry){
    const q=new T.Quaternion().setFromEuler(new T.Euler(rx,ry,0,'YXZ'))
    const at=(u,v,w)=>new T.Vector3(u,v,w).applyQuaternion(q).add(new T.Vector3(x,y,z))
    const run=rows*17
    beam(p,'wood',0x604635,...at(0,-3,run/2),width,6,run,rx,ry)
    for(let i=0;i<rows;i++){
      for(let u=-width/2;u<width/2;){
        let span=u===-width/2&&i%2?8:16+rng()*3
        if(u+span>width/2-5)span=width/2-u
        const moss=Math.sin(u*.046+i*.6)*.19+Math.sin(u*.07-i*.37)*.17
        const c=rng()<moss+.15?0xa3a873:0xd8dbe1
        const tint=new T.Color(c).multiplyScalar(.54+.48*rng())
        piece(p,tiles[Math.floor(rng()*tiles.length)],'weatheredTiles',tint,
          ...at(u+span/2,1.4+rng()*.36,8.5+i*17),span-.34,2.9,18.6,rx-.045,ry)
        u+=span
      }
    }
  }
  const metal=0x485048
  for(const s of sides){
    const end=s<0?0:length,inner=peak+s*half
    const w=Math.abs(end-inner)+29,mid=(end+inner)/2
    courses(mid,269,-75,w,8,.31,0)
    courses(peak,343,-7,139,13,angle,s*Math.PI/2)
    board(ivory,mid,222,52,w,11,8)
    board(ivory,peak+s*95,280,61,225,12,9,0,-s*angle)
    board(0x938569,peak+s*95,274,57,224,4,6,0,-s*angle)
    const x=end-s*21
    rod(p,'iron',metal,[mid-w/2,220,58],[mid+w/2,220,58],8)
    rod(p,'iron',0x897e68,[mid-w/2,224,61],[mid+w/2,224,61],1.8)
    for(let k=0;k<6;k++){
      const u=mid+(k-2.5)*w/6
      board(0x9e9375,u,216,35,6,8,35)
      rod(p,'iron',metal,[u,214,49],[u,222,62],2)
    }
    const path=[[x,220,58],[x,210,58],[x,196,30],[x,22,30],[x,3,52],[x,0,62]]
    for(let i=1;i<path.length;i++)rod(p,'iron',metal,path[i-1],path[i],8)
    for(const y of [58,164,193]){
      rod(p,'iron',0x726d56,[x,y-2,30],[x,y+2,30],9.5)
      beam(p,'iron',metal,x,y,23,4,4,10)
    }
  }
  rod(p,'iron',metal,[peak,346,-76],[peak,346,65],8)
}
