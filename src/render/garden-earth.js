import * as T from '/three/three.module.js'
import {group,noise,v} from './garden-craft.js'
import {flora} from './garden-plants.js'

export const center=i=>[(i%4-1.5)*.8,(Math.floor(i/4)-1)*.72]
export function groundHeight(b,x,z,sweep=0){
  if(!b.tilled)return 0
  const edge=Math.max(0,1-Math.pow(x/.4,8))*Math.max(0,1-Math.pow(z/.36,8))
  const hole=Math.exp(-22*x*x-23*z*z)
  const mound=.164*Math.exp(-126*(x+.27*(1-sweep))**2-20*z*z)-.095*hole
  return edge*T.MathUtils.lerp(mound,.078*hole,b.buried?1:sweep)
}
export function bedIndex(x,z){
  const col=Math.floor((x+1.6)/.8),row=Math.floor((z+1.08)/.72)
  return col<0||col>=4||row<0||row>=3?-1:row*4+col
}

export function earth(scene,a,g){
  const {ball,box,rod,ring,material,mesh}=a
  const plants=flora(a)
  const soil=material('soil')
  const path=material('path',0x887561,{map:soil.map,normalMap:soil.normalMap})
  const floor=mesh(scene,new T.PlaneGeometry(21,21),path,0,-.21,0)
  floor.rotation.x=-Math.PI/2
  const f=floor.geometry.attributes.uv
  for(let i=0;i<f.count;i++)f.setXY(i,f.getX(i)*9,f.getY(i)*9)
  const rng=noise(89)
  for(const side of [-1,1]){
    for(const j of [0,1]){
      const beam=box(scene,'wood',j?side*1.65:0,-.064,j?0:side*1.121,j?2.18:3.41,.337,.089)
      if(j)beam.rotation.y=Math.PI/2
      for(const pos of [-1,1]){
        const x=j?1.65*side:1.54*pos,z=j?.965*pos:1.12*side
        ball(scene,0x42372a,x,.106,z,.017,.007,.017)
      }
    }
  }
  const basket=group(scene,2,-.21,.46)
  const wicker=[0xaf7940,0x956637,0xb9804c].map((tint,i)=>material('cane'+i,tint,{map:material('wood').map}))
  const ribs=36
  for(let i=0;i<24;i++){
    const points=Array.from({length:ribs*4},(_,k)=>{
      const theta=k*Math.PI/(ribs*2)
      const radius=.266+i*.003+Math.cos(theta*ribs/2+i*Math.PI)*.011
      return v(radius*Math.sin(theta),i*.016+.002*Math.sin(theta*5+i),radius*Math.cos(theta))
    })
    const thread=new T.TubeGeometry(new T.CatmullRomCurve3(points,true),ribs*4,.009,6,true)
    mesh(basket,thread,wicker[(i*5)%3])
  }
  for(let i=0;i<ribs;i++){
    const theta=i*2*Math.PI/ribs
    const d=v(Math.sin(theta),0,Math.cos(theta))
    rod(basket,0x906037,d.clone().multiplyScalar(.266),d.multiplyScalar(.339).setY(.38),.0065)
  }
  ring(basket,0x904f23,0,.38,0,.336,.013)
  a.line(basket,0x976436,[v(-.32,.38),v(-.21,.67),v(.01,.73),v(.24,.64),v(.32,.38)],.02)
  const harvest=Array.from({length:9},(_,i)=>{
    const seat=group(basket,.19*Math.sin(i*2.4),.37+i*.015,.19*Math.cos(i*2.4))
    const fruit=ball(seat,0xcd391c,0,0,0,.115,.098,.11)
    const greens=group(seat)
    for(let n=0;n<7;n++){
      const blade=ball(greens,n%2?0x467b42:0x769a45,.052*Math.sin(n*2.4),0,.052*Math.cos(n*2.4),.046,.12,.046)
      blade.rotation.z=.54*Math.sin(n*2.4)
    }
    return {seat,fruit,greens}
  })
  for(let i=0;i<19;i++){
    const post=box(scene,'wood',i*.49-4,-.1,-2.24,.47,.94+rng()*.12,.08)
    post.rotation.z=rng()*.07-.035
  }
  box(scene,'wood',0,.2,-2.16,9,.13,.07)
  const lampMat=material('lamp',0xffc571,{emissive:0xffac43,emissiveIntensity:2.2})
  for(const x of [-1.61,1.86]){
    const l=group(scene,x,.12,-1.12)
    rod(l,0x29221e,v(),v(0,.07),.135,.104)
    rod(l,lampMat,v(0,.06),v(0,.36),.081,.073)
    rod(l,0x2c2720,v(0,.35),v(0,.456),.14,.043)
    for(let i=0;i<6;i++)rod(l,0x3a2d1d,v(.088*Math.sin(i),.03,.088*Math.cos(i)),v(.09*Math.sin(i),.39,.09*Math.cos(i)),.008)
    const glow=new T.PointLight(0xffab54,1.64,3.7)
    glow.position.set(0,.27,.15);l.add(glow)
  }
  const clodGeo=new T.DodecahedronGeometry()
  a.geos.add(clodGeo)
  const grains=material('grains',0x684527)
  function plot(b,i){
    const [x,z]=center(i),node=group(scene,x,0,z)
    node.userData.index=i
    const land=new T.PlaneGeometry(.8,.72,42,38)
    const {position:p,uv}=land.attributes
    const random=noise(i+650)
    const m=material('ground'+i,0xb69c7d,{map:soil.map,normalMap:soil.normalMap,vertexColors:true})
    const damp=new T.BufferAttribute(new Float32Array(p.count*3),3)
    land.setAttribute('color',damp)
    const surface=mesh(node,land,m)
    surface.userData.part='earth'
    let swept=0
    const rough=(x,z)=>groundHeight(b,x,z,swept)+.007*Math.sin(41*(x+z))*.8*Math.cos(91*z)
    function shape(){
      for(let j=0;j<p.count;j++){
        const u=j%43/42,w=Math.floor(j/43)/38
        const dx=(u-.5)*.8,dz=(w-.5)*.72
        p.setXYZ(j,dx,rough(dx,dz)*(u*w*(1-u)*(1-w)?1:0),dz)
        uv.setXY(j,.55*(x+dx),.55*(z+dz))
      }
      p.needsUpdate=true;uv.needsUpdate=true;land.computeVertexNormals();land.computeBoundingSphere()
    }
    const stones=new T.InstancedMesh(clodGeo,grains,235)
    stones.receiveShadow=true;stones.userData.part='earth';node.add(stones)
    const helper=new T.Object3D(),items=Array.from({length:235},(_,j)=>{
      const u=random()*.78-.39,w=random()*.69-.345,size=.004+.019*random()**3
      stones.setColorAt(j,new T.Color().setScalar(.34+random()**3*1.05))
      return [u,w,size]
    })
    function clods(){
      items.forEach(([u,w,r],j)=>{
        const big=b.tilled&&!b.buried&&u<-.16&&Math.abs(w)<.22
        helper.position.set(u,rough(u,w)+.001,w)
        helper.rotation.set(j*7,j*.93,j*3)
        helper.scale.setScalar(big?r*1.9:r);helper.updateMatrix()
        stones.setMatrixAt(j,helper.matrix)
      })
      stones.instanceMatrix.needsUpdate=true
      stones.computeBoundingSphere()
    }
    let signature='',lastShape='',crop,lastCrop='',weed,lastWet=-1
    const seeds=group(node)
    function update(){
      const kind=b.tilled+' '+b.buried
      if(kind!==lastShape){shape();clods();lastShape=kind}
      const wet=b.moisture/100
      m.color.set(0xb5a598);m.roughness=.93-.45*wet
      if(Math.abs(wet-lastWet)>.006){
        for(let j=0;j<p.count;j++){
          const dx=p.getX(j),dz=p.getZ(j)
          const edge=T.MathUtils.smoothstep(dx*dx+dz*dz+.01*Math.sin(63*dx+11*dz),.022,.145)
          const tone=1-.57*wet*(1-edge)
          damp.setXYZ(j,tone,tone,tone)
        }
        damp.needsUpdate=true;lastWet=wet
      }
      const tag=[b.seed,b.trusses,b.buried,b.growth>=100,b.growth>2,b.pest,b.eggs,b.wiped.length].join(' ')
      if(lastCrop!==tag){
        if(crop)node.remove(crop)
        crop=null
        if(b.buried&&b.growth>2){
          crop=plants.crop(node,b,i,1)
          const mean=axis=>b.grains.reduce((a,item)=>a+item[axis],0)/Math.max(1,b.grains.length)
          crop.position.set(mean('x')*.65,.038,mean('z')*.65)
        }
        lastCrop=tag
      }
      if(crop)crop.scale.setScalar(.12+.91*Math.sqrt(b.growth/100))
      if(b.weed&&!weed)weed=plants.weed(node)
      if(weed&&!b.weed){node.remove(weed);weed=null}
      const mark=b.grains.length+' '+kind
      if(mark!==signature){
        seeds.clear()
        if(!b.buried)b.grains.forEach(({x,z,kind},j)=>{
          const obj=ball(seeds,kind==='tomato'?0xffb75a:0xfde3a2,x,rough(x,z)+.012,z,.018,.01,.013)
          obj.rotation.y=j*2.48
          Object.assign(obj.userData,{part:'seed',grain:j})
        })
        signature=mark
      }
    }
    update()
    return {node,update,push(amount){
      if(swept===amount)return
      swept=amount;shape();clods()
    }}
  }
  const plots=g.beds.map(plot)
  let pushing=null
  return {plots,plants,harvest,push(index,amount){
    if(pushing!=null&&index!==pushing)plots[pushing].push(0)
    pushing=index
    if(index!=null)plots[index].push(amount)
  },update(skip){
    plots.forEach((plot,i)=>{if(skip!==i)plot.update()})
    harvest.forEach(({seat,fruit,greens},i)=>{
      seat.visible=i<g.harvest
      greens.visible=g.basket?.[i]==='greens'
      fruit.visible=!greens.visible
    })
  }}
}
