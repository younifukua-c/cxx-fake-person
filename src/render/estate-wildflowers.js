import * as T from '/three/three.module.js'
import {wildflowers,flowerState} from '../core/wildflowers.js'
import {depth} from './estate-craft.js'
import {noise,v} from './garden-craft.js'
import {bendPlant,plantChange} from './plant-stands.js'

const {sin,cos,PI}=Math
const petals={
  daisy:{count:13,colour:0xfff5d8,length:3.55,width:.56},
  flax:{count:5,colour:0x92b5f5,length:3.13,width:1.7},
  buttercup:{count:5,colour:0xffc439,length:2.64,width:1.43}
}
const green=0x78934b

function bouquet(kind){
  const pos=[],rgb=[],index=[],random=noise(36404)
  function put(p,tint,l){
    pos.push(...p)
    const c=new T.Color(tint).multiplyScalar(l)
    rgb.push(c.r,c.g,c.b)
    return pos.length/3-1
  }
  // The petal opens into two cupped lobes. The leaf ends in a taper.
  function blade(p,yaw,length,width,rise,curve,tint,leaf){
    const dx=cos(yaw),dz=sin(yaw)
    const k=put(p,tint,.57)
    for(const f of [.43,.84,1]){
      const r=leaf?(f===1?.03:sin(PI*f)):f===1?.41:1
      for(const side of [-1,1]){
        const w=r*side*width
        const end=v(p.x+dx*length*f-dz*w,p.y+f*(rise+curve*f)+r*width*.21,p.z+dz*length*f+dx*w)
        const i=put(end,tint,.65+.42*f+.06*side)
        if(side>0){
          if(i===k+2)index.push(k,i,i-1)
          else index.push(i-3,i-2,i-1,i-1,i-2,i)
        }
      }
    }
  }
  function stem(a,b,r){
    const k=pos.length/3
    for(let j=0;j<4;j++){
      const angle=j*PI/2,d=v(cos(angle)*r,0,sin(angle)*r)
      put(a.clone().add(d),green,.92)
      put(b.clone().add(d),green,1.06)
      const i=k+j*2,next=k+((j+1)%4)*2
      index.push(i,i+1,next,next,i+1,next+1)
    }
  }
  function flower(p){
    const {count,colour,length,width}=petals[kind]
    const size=.8+.37*random(),yaw=random()*PI
    const tip=put(v(p.x,p.y+.94,p.z),0xf0a434,1.23)
    for(let j=0;j<count;j++){
      const a=yaw+2*PI*j/count
      const base=v(p.x+.85*cos(a),p.y+.29,p.z+.85*sin(a))
      const edge=put(base,0xdd8827,.92)
      if(j>0)index.push(tip,edge,edge-8)
      if(j===count-1)index.push(tip,tip+1,edge)
      blade(base,a,length*size,width*size,.29+.39*sin(a),kind==='daisy'?-.64:.73,colour,false)
    }
  }
  for(let i=0;i<5;i++){
    const a=i*2.4,r=i===0?1:5+random()*8
    const foot=v(cos(a)*r,0,sin(a)*r)
    if(kind==='basal'){
      for(let j=0;j<6;j++){
        blade(foot,a+2.4*j,6+random()*9,.9+random(),7+random()*6,-5,green,true)
      }
      continue
    }
    const h=i===0?42:25+random()*14
    const elbow=v(foot.x*1.36,h*.62,foot.z*1.36),head=v(foot.x*1.62,h,foot.z*1.62)
    stem(foot,elbow,.44)
    stem(elbow,head,.32)
    for(let k=1;k<=3;k++){
      const joint=foot.clone().lerp(elbow,.32*k)
      blade(joint,a+k*2.7,6+random()*4,1.12,5.7,-2,green,true)
    }
    flower(head)
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  geo.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
  geo.setIndex(index);geo.computeVertexNormals()
  return geo
}

export function fieldBlooms(yard){
  const mat=new T.MeshStandardMaterial({vertexColors:true,roughness:.68,side:T.DoubleSide})
  mat.userData.windKind='meadow'
  const matrix=new T.Matrix4(),size=new T.Vector3(),tint=new T.Color()
  const beds=[]
  for(const kind of ['basal',...Object.keys(petals)]){
    const sites=wildflowers.filter(p=>kind==='basal'||p.kind===kind)
    const plants=new T.InstancedMesh(bouquet(kind),mat,sites.length)
    plants.name='Field '+kind
    plants.receiveShadow=plants.castShadow=true
    yard.add(plants)
    let last=-1
    const previous=new Int32Array(sites.length)
    beds.push(life=>{
      let change=0
      if(kind!=='basal')for(const p of sites){
        const condition=flowerState(life,p.id)
        change=3*change+(condition==='broken'?2:condition==='picked'?1:0)
      }
      const patches=life?.trampled
      let dirty=last!==change
      for(let i=0;i<sites.length;i++){
        const signature=plantChange(patches?.marks[sites[i].id])
        if(previous[i]!==signature)dirty=true
        previous[i]=signature
      }
      if(!dirty)return
      last=change
      plants.count=0
      for(const {id,x,y,height} of sites){
        const mark=patches?.marks[id]
        const state=kind==='basal'?'fresh':flowerState(life,id)
        if(state==='picked'||mark?.pulled)continue
        // A snapped stalk folds around its own root. The basal rosette
        // remains present and the original harvest point stays unchanged.
        const h=height/42,lean=state==='broken'
        matrix.makeRotationY(x*.38+y*.41)
        if(lean){
          matrix.elements[4]=.9
          matrix.elements[5]=.43
        }
        matrix.scale(size.set(h,h,h)).setPosition(x,-3,y/depth)
        tint.setRGB(1,1,1)
        if(mark){
          bendPlant(matrix,tint,mark)
          if(kind!=='basal')tint.multiplyScalar(1-.72*mark.wear)
        }
        plants.setColorAt(plants.count,tint)
        plants.setMatrixAt(plants.count++,matrix)
      }
      plants.instanceMatrix.needsUpdate=true
      plants.instanceColor.needsUpdate=true
      plants.computeBoundingSphere()
    })
  }
  for(const update of beds)update()
  return life=>{for(const update of beds)update(life)}
}
