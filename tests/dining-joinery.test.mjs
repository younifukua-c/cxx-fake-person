import test from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import * as T from 'three'
import {furniture} from '../src/core/furniture.js'
import {actorScale,depth} from '../src/core/gait.js'
import {feet} from '../src/core/walk-plane.js'
import {cushionPoint,diningPadHeight,seatOffset,vertical} from '../src/render/actor-contacts.js'

registerHooks({resolve:(id,ctx,next)=>next(id==='/three/three.module.js'?'three':id,ctx)})
const {diningChair,placeChair}=await import('../src/render/dining-chair.js')
const {floorFace}=await import('../src/render/interior-wood.js')
const {human}=await import('../src/core/humans.js')
const {actorRig}=await import('../src/render/actor-rig.js')
const {miniatureLeg}=await import('../src/render/miniature-costume.js')
const {form}=await import('../src/render/sculpt.js')
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-5,a+' vs '+b)

test('餐椅坐垫有足够进深，木作落地，拉椅时座面在三维空间承托不同身高的骨盆',t=>{
  t.mock.method(T.TextureLoader.prototype,'load',()=>new T.Texture())
  const context={createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData(){}}
  globalThis.document={createElement:()=>({getContext:()=>context})}
  t.after(()=>{delete globalThis.document})
  for(const [id,seat] of Object.entries(furniture.dining.seats)){
    const root=new T.Group(),part={root,...diningChair(root,id,seat)}
    const bounds=new T.Box3()
    root.updateMatrixWorld(true)
    let cloth
    root.traverse(o=>{
      if(!o.isMesh||o.material.transparent)return
      const g=o.geometry
      for(const attr of Object.values(g.attributes))assert.ok(attr.array.every(Number.isFinite))
      if(o.material.name==='oat linen')cloth=o
      g.computeBoundingBox()
      bounds.union(g.boundingBox.clone().applyMatrix4(o.matrixWorld))
    })
    near(bounds.min.y,0)
    assert.ok(bounds.max.y-diningPadHeight>=73,id+' lacks upper back support')
    const rails=root.children[0].children[0].children.slice(0,2)
    const heights=rails.map(o=>o.geometry.boundingBox)
    assert.ok(heights.some(b=>b.min.y>100&&b.max.y>130&&b.max.x-b.min.x>42))
    assert.ok(heights.some(b=>b.min.y<84&&b.max.y>=95&&b.max.x-b.min.x>33))
    assert.ok(cloth)
    const size=cloth.geometry.boundingBox.getSize(new T.Vector3())
    assert.ok(size.x>39&&size.z>38&&size.y>5)
    const [x,y]=seat.at
    for(const height of [196,214,225,234]){
      const p={id:'diner',height,x,y,heading:seat.face,zone:'hall',seatContact:seat,gait:{seat:1,y:feet({x,y})}}
      placeChair(part,seat,[p])
      const scale=actorScale(p),{drop,back}=seatOffset(p)
      near((646-drop-82)*scale,diningPadHeight)
      near(part.at[0],x-Math.cos(seat.face)*back*scale)
      near((part.at[1]-feet(p))/depth,-Math.sin(seat.face)*back*scale)
      near(cushionPoint(p)[1],part.at[1]-diningPadHeight*vertical)
    }
    placeChair(part,seat,[])
    near(part.at[0],seat.pad[0])
    near(part.at[1],seat.pad[1]+diningPadHeight*vertical)
  }
})

test('木板倒角不超出裁切边界，纹理顺板长',()=>{
  const points=[[0,0],[0,19],[152,19],[152,0]].map(([x,z])=>new T.Vector2(x,z))
  const xyz=[],uv=[],indices=[]
  const side=floorFace(points,0,.21,.72,xyz,uv,indices)
  assert.ok(side<0&&side>-.2)
  assert.equal(indices.length,24)
  for(let i=0;i<xyz.length;i+=3){
    assert.ok(xyz[i]>=0&&xyz[i]<=152)
    assert.ok(xyz[i+2]>=0&&xyz[i+2]<=19)
  }
  near(uv[0],uv[6])
  near(uv[1],uv[3])
  assert.ok(Math.abs(uv[7]-uv[1])>5*Math.abs(uv[0]-uv[2]))
})

test('沿每个餐位的通道起身离开与返回时，双腿位于坐垫外',()=>{
  for(const [key,seat] of Object.entries(furniture.dining.seats)){
    const part={root:{name:'dining-'+key}}
    const [x,y]=seat.at,[u,v]=seat.entry
    const c=Math.cos(seat.face),s=Math.sin(seat.face)
    const p={id:'diner',height:225,zone:'hall',x,y,seatContact:seat,gait:{seat:1}}
    placeChair(part,seat,[p])
    p.seatContact=null
    p.gait.seat=0
    for(const returning of [false,true]){
      p.seatGoal=returning?part.root.name:null
      for(let i=0;i<=40;i++){
        const t=returning?1-i/40:i/40
        p.x=x+(u-x)*t
        p.y=y+(v-y)*t
        placeChair(part,seat,[p])
        const dx=p.x-part.at[0],dz=(feet(p)-part.at[1])/depth
        // The pad extends 25 units to either side, 24 forward and 21 back.
        const side=Math.abs(dx*s-dz*c),front=dx*c+dz*s
        const gap=Math.hypot(Math.max(0,side-25),Math.max(0,front-24,-21-front))
        assert.ok(gap>=17,key+' '+t+' gap '+gap)
      }
    }
  }
})

test('从餐位入口到站稳离开，逐帧检查摆腿时裤腿网格与坐垫的间隙',()=>{
  const dt=1/60,point=new T.Vector3(),material=new T.MeshBasicMaterial()
  for(const [key,seat] of Object.entries(furniture.dining.seats)){
    const id='dining-'+key,part={root:{name:id}}
    const diner=human('zhou',{start:seat.entry,heading:seat.face},[])
    const p=diner.person
    p.zone='hall'
    const rig=actorRig(new T.Group(),p.profile.appearance.model)
    const trousers=[]
    const clothes={cut(parent,name,rows,sign,fold=.036){
      const item=form(parent,material,rows,fold)
      trousers.push(item)
      return item
    }}
    const plant=rig.limbs.map(limb=>miniatureLeg(limb,clothes))
    assert.ok(trousers.length>=4)
    let seated=false
    assert.ok(diner.takeSeat(id,()=>{seated=true}))
    let checked=0,frontMin=Infinity
    for(let frame=0;frame<480;frame++){
      diner.tick(dt)
      rig.update(p,dt)
      rig.pelvis.updateMatrix()
      plant.forEach((adjust,i)=>adjust(p.gait.legs[i].lift))
      rig.root.updateMatrixWorld(true)
      placeChair(part,seat,[p])
      if(seated&&p.seat)diner.go(seat.entry)
      if(p.gait.seat>0)continue
      const c=Math.cos(seat.face),s=Math.sin(seat.face),k=actorScale(p)
      for(const leg of trousers){
        const attr=leg.geometry.attributes.position
        for(let i=0;i<attr.count;i++){
          point.fromBufferAttribute(attr,i).applyMatrix4(leg.matrixWorld).multiplyScalar(k)
          if(point.y<diningPadHeight-5||point.y>diningPadHeight)continue
          const dx=point.x+p.x-part.at[0],dz=point.z+(feet(p)-part.at[1])/depth
          const side=dx*s-dz*c,front=dx*c+dz*s
          if(Math.abs(side)<25&&front>=-21)frontMin=Math.min(frontMin,front)
        }
      }
      if(seated)checked++
      if(seated&&!p.walking&&!p.rising)break
    }
    assert.ok(Number.isFinite(frontMin)&&frontMin>24,key+' front clearance '+(frontMin-24))
    assert.ok(checked>10&&Math.hypot(p.x-seat.entry[0],p.y-seat.entry[1])<1,key)
  }
})
