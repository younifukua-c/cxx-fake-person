import * as T from '/three/three.module.js'
import {ground} from './estate-craft.js'
import {paint,noise} from './garden-craft.js'

// Irregular broken stems pressed into bales. The loose ends above the
// bundle are independent geometry and catch the yard lights as well.
export function straw(){
  const rand=noise(6927)
  const map=paint(256,(ctx,n)=>{
    ctx.fillStyle='#92785b'
    ctx.fillRect(0,0,n,n)
    for(let i=0;i<2600;i++){
      const x=rand()*n,y=rand()*n,len=6+rand()*66
      const slope=(rand()-.5)*.38
      const tone=Math.floor(105+rand()*150)
      ctx.strokeStyle='rgb('+tone+','+Math.floor(tone*.97)+','+Math.floor(tone*.86)+')'
      ctx.lineWidth=.6+rand()*2.6
      ctx.beginPath()
      ctx.moveTo(x-len*.5,y)
      ctx.lineTo(x,y+len*slope)
      ctx.lineTo(x+len*.5,y+len*slope*1.3)
      ctx.stroke()
    }
  })
  return new T.MeshStandardMaterial({color:new T.Color(1.53,1.61,1.78),map,bumpMap:map,
    bumpScale:.28,roughness:.95,side:T.DoubleSide})
}

// A tile of interlaced warp and weft. The height field stays independent
// of the dye, so a change of colour doesn't make a raised seam.
export function linen(){
  const rand=noise(1701)
  const weave=paint(192,(ctx,n)=>{
    const pixels=ctx.createImageData(n,n)
    for(let y=0;y<n;y++){
      const yarn=rand()*20
      for(let x=0;x<n;x++){
        const warp=((x>>2)^(y>>2))&1
        const ridge=Math.sin(Math.PI*((warp?x:y)%4+.5)/4)
        const v=135+ridge*70+yarn+rand()*32
        pixels.data.set([v,v,v,255],(y*n+x)*4)
      }
    }
    ctx.putImageData(pixels,0,0)
  })
  weave.wrapS=weave.wrapT=T.RepeatWrapping
  weave.repeat.set(5,5)
  return new T.MeshStandardMaterial({color:new T.Color(1.37,1.33,1.27),map:weave,bumpMap:weave,
    bumpScale:.16,roughness:.95,side:T.DoubleSide})
}

// One continuous carpet, with a knotted floral field, nested guard borders
// and uneven fading across the pile. All motifs share the same UV space.
function carpet(ctx,n){
  const ink='#2d343b',indigo='#414a50',madder='#8c382b',claret='#602e27'
  const wool='#e6c799',ochre='#c68b52',sage='#76795d'
  const rand=noise(842)
  function rosette(x,y,r,count,fill,outline,turn=0){
    ctx.beginPath()
    for(let j=0;j<2*count;j++){
      const angle=j*Math.PI/count+turn
      const reach=j%2?r*.69:r
      ctx.lineTo(x+reach*Math.cos(angle),y+reach*Math.sin(angle))
    }
    ctx.closePath()
    ctx.fillStyle=fill;ctx.fill()
    ctx.strokeStyle=outline;ctx.lineWidth=r>40?3:1.4;ctx.stroke()
  }
  function blossom(x,y,r,base,petal){
    rosette(x,y,r,8,base,wool)
    rosette(x,y,r*.71,8,petal,ink,.37)
    rosette(x,y,r*.35,5,ochre,claret)
  }
  ctx.save()
  ctx.scale(n/1024,n/1024);ctx.translate(512,512)
  for(const [pad,color] of [[0,ink],[5,madder],[8,ochre],[12,claret],[30,wool],[33,ink],
    [39,ochre],[41,indigo],[103,ochre],[107,claret],[128,ink],[131,wool],[136,madder]]){
    ctx.fillStyle=color
    ctx.fillRect(-512+pad,-512+pad,1024-2*pad,1024-2*pad)
  }
  for(let side=0;side<4;side++){
    for(let x=-440;x<440;x+=55){
      blossom(x,-440,25,x%2?madder:claret,x%2?sage:ochre)
      rosette(x+27,-440,10,4,wool,claret)
    }
    for(let i=-15;i<=15;i++){
      rosette(i*32,-491,10,4,i%2?ochre:sage,wool)
      rosette(i*25,-395,9,4,i%2?wool:ink,ochre)
    }
    ctx.beginPath();ctx.moveTo(-375,-375);ctx.lineTo(-120,-375)
    ctx.quadraticCurveTo(-308,-315,-375,-120)
    ctx.closePath();ctx.fillStyle=ink;ctx.fill()
    blossom(-313,-313,56,madder,ochre)
    for(let j=0;j<5;j++)for(let k=0;k<5;k++){
      const x=40+j*75,y=40+k*75
      if(x+y>545)continue
      ctx.strokeStyle=ochre;ctx.lineWidth=2;ctx.beginPath()
      ctx.moveTo(x-39,y-39);ctx.bezierCurveTo(x+19,y-39,x-19,y+39,x+39,y+39);ctx.stroke()
      blossom(x,y,22+(j+k)%3*4,(j+k)%2?ink:claret,(j+k)%2?madder:sage)
      rosette(x-37,y+3,9,4,ochre,wool)
    }
    ctx.rotate(Math.PI/2)
  }
  for(const [r,col] of [[235,ink],[218,ochre],[195,indigo],[142,claret],[123,madder]])
    rosette(0,0,r,12,col,wool)
  for(let k=0;k<12;k++){
    ctx.rotate(Math.PI/6)
    blossom(151,0,21,claret,sage)
  }
  blossom(0,0,84,ink,ochre)
  ctx.restore()
  const image=ctx.getImageData(0,0,n,n),pixels=image.data
  for(let y=0;y<n;y++){
    const dye=rand()*17-10
    for(let x=0;x<n;x++){
      const fade=.14+.08*Math.cos(x*.013+y*.009)+.06*Math.sin(x*.023-y*.014)
      const thread=rand()*32+dye-10-(x%3===0?10:0)-(y%2===0?7:0)
      const i=4*(y*n+x)
      for(let c=0;c<3;c++)pixels[i+c]=pixels[i+c]*(1-fade)+(180-c*22)*fade+thread
    }
  }
  ctx.putImageData(image,0,0)
}

export function rug(a){
  const p=ground(a.scene,650,595),rand=noise(919)
  p.name='Woven rug'
  p.rotation.y=.43
  const size=482
  a.beam(p,'linen',0x744632,0,.54,0,size,1.08,size)
  const geometry=new T.PlaneGeometry(size,size,48,48).rotateX(-Math.PI/2)
  const pos=geometry.attributes.position
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i),z=pos.getZ(i)
    const edge=Math.max(Math.abs(x),Math.abs(z))>229
    pos.setY(i,1.28+(edge?.27:.07)*(1+Math.sin(x*.21+z*.15)))
  }
  geometry.computeVertexNormals()
  const mat=new T.MeshStandardMaterial({map:paint(1024,carpet),bumpMap:a.surfaces.linen.bumpMap,
    bumpScale:.15,roughness:.96})
  const pile=new T.Mesh(geometry,mat)
  pile.receiveShadow=true
  p.add(pile)
  for(const sign of [-1,1])for(let i=-118;i<=118;i++){
    a.rod(p,'linen',i%3?0xd4b284:0xb99367,[i*2,.66,sign*240],
      [i*2+rand()*2,.42,sign*(244+4*rand())],.95)
  }
}
