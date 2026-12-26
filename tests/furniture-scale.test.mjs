import assert from 'node:assert/strict'
import test from 'node:test'
import {registerHooks} from 'node:module'
import * as T from 'three'
import {centimeters} from '../src/core/home-scale.js'
import {actorScale,depth} from '../src/core/gait.js'
import {furniture,seats} from '../src/core/furniture.js'
import {human} from '../src/core/humans.js'
import {feet,walkY} from '../src/core/walk-plane.js'
import {level} from '../src/core/room.js'
import {diningTable as table} from '../src/render/dining-layout.js'
import {diningTableHeight,tableFoot} from '../src/render/cup-positions.js'
import {cushionPoint,vertical} from '../src/render/actor-contacts.js'

registerHooks({resolve:(id,ctx,next)=>next(id==='/three/three.module.js'?'three':id,ctx)})
const {actorRig}=await import('../src/render/actor-rig.js')
const {miniatureLeg}=await import('../src/render/miniature-costume.js')
const {form}=await import('../src/render/sculpt.js')
const {placeChair}=await import('../src/render/dining-chair.js')
const [originX,originY]=furniture.dining.origin
const c=Math.cos(table.yaw),s=Math.sin(table.yaw)
const near=(a,b)=>assert.ok(Math.abs(a-b)<.01,a+' vs '+b)

test('餐桌实物、碗底和杯底同面，投影随同一组家具移动，四角禁止穿行',async t=>{
  const context={createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData(){},
    createRadialGradient:()=>({addColorStop(){}}),fillRect(){}}
  const previous=globalThis.document
  globalThis.document={createElement:()=>({getContext:()=>context})}
  t.after(()=>{if(previous===undefined)delete globalThis.document;else globalThis.document=previous})
  t.mock.method(T.TextureLoader.prototype,'load',()=>new T.Texture())
  const {buildInterior}=await import('../src/render/interior-models.js')
  const pieces=buildInterior(furniture),piece=name=>pieces.find(p=>p.root.name===name)
  const {root,steam,meal}=piece('dining')
  root.updateMatrixWorld(true)
  const top=meal.parent,plank=top.children.find(o=>o.isMesh&&o.position.y>-4)
  near(new T.Box3().setFromObject(plank,true).max.y,centimeters(77))
  near(new T.Box3().setFromObject(steam.parent.children[0],true).min.y,table.height+1.5)
  const [x,y]=tableFoot(),mug=top.worldToLocal(new T.Vector3(x-originX,diningTableHeight,
    (y-originY+diningTableHeight*vertical)/depth))
  near(mug.y,0)
  assert.ok(Math.abs(mug.x)<table.width/2-12&&Math.abs(mug.z)<table.depth/2-12)
  assert.ok(mug.distanceTo(meal.position)>35&&Math.hypot(mug.x+43,mug.z)>28)
  const [u,v]=tableFoot({dining:{origin:[originX+95,originY-48]}})
  near(u,x+95);near(v,y-48)
  for(const a of [-1,1])for(const b of [-1,1]){
    const corner=top.localToWorld(new T.Vector3(a*table.width/2,0,b*table.depth/2))
    const x=originX+corner.x
    assert.ok(!level.walkable([x,walkY(x,originY+depth*corner.z,'hall')]))
  }
  const chair=piece('dining-east').root.children[0]
  const cloth=chair.children.find(m=>m.material?.name==='oat linen')
  cloth.geometry.computeBoundingBox()
  const width=cloth.geometry.boundingBox.getSize(new T.Vector3()).x*chair.scale.x
  assert.ok(width>=centimeters(41)&&width<centimeters(46))
  near(new T.Box3().setFromObject(piece('stool').root,true).max.y,63)
})

// Check the actual trouser vertices through the turn, hip drop and return.
// The seat compresses under the thigh. The joinery below must stay clear.
function takePlace(id,seat,model){
  const person=human(model,{start:seat.entry,heading:seat.face},[]),p=person.person
  p.zone='hall'
  const rig=actorRig(new T.Group(),p.profile.appearance.model)
  const trouser=[],cloth=new T.MeshBasicMaterial()
  const clothes={cut(parent,name,rows,sign,fold=.036){
    const item=form(parent,cloth,rows,fold)
    trouser.push(item)
    return item
  }}
  const adjust=rig.limbs.map(limb=>miniatureLeg(limb,clothes))
  const part={root:{name:id}},moving=id.startsWith('dining-')
  const a=Math.cos(seat.face),b=Math.sin(seat.face)
  const point=new T.Vector3(),scale=actorScale(p),dt=1/60
  let sat=false,done=false,lowest=Infinity,clearance=Infinity
  assert.ok(person.takeSeat(id,()=>{sat=true}))
  for(let frame=0;frame<480;frame++){
    person.tick(dt)
    rig.update(p,dt)
    rig.pelvis.updateMatrix()
    adjust.forEach((plant,i)=>plant(p.gait.legs[i].lift))
    rig.root.updateMatrixWorld(true)
    if(moving)placeChair(part,seat,[p])
    const [cx,cy]=moving?part.at:furniture[id].origin
    const floor=feet(p)
    for(const leg of trouser){
      const vertices=leg.geometry.attributes.position
      for(let i=0;i<vertices.count;i++){
        point.fromBufferAttribute(vertices,i).applyMatrix4(leg.matrixWorld).multiplyScalar(scale)
        const x=point.x+p.x,z=point.z+floor/depth,y=point.y
        if(moving&&y<table.height){
          const dx=x-originX-table.x,dz=z-originY/depth-table.z
          const u=Math.abs(dx*c-dz*s),v=Math.abs(dx*s+dz*c)
          const edgeX=table.width/2-u,edgeZ=table.depth/2-v
          if(y>table.height-10)clearance=Math.min(clearance,Math.max(-edgeX,-edgeZ))
          if(Math.min(edgeX,edgeZ)>table.inset+4&&y>table.height-7.5-table.apron)
            assert.fail(id+' '+model+' touches the apron')
          if(Math.max(Math.abs(edgeX-table.inset-10),Math.abs(edgeZ-table.inset-10))<7)
            assert.fail(id+' '+model+' touches a table leg')
        }
        const dx=x-cx,dz=z-cy/depth
        if(id==='stool'){
          if(dx*dx+dz*dz<23*23)lowest=Math.min(lowest,y)
        }else{
          const u=dx-(moving?0:5),v=dz-(moving?0:77)
          const side=Math.abs(u*b-v*a),front=u*a+v*b
          if(side<(moving?26:35)&&front>-20&&front<(moving?24:45))lowest=Math.min(lowest,y)
        }
      }
    }
    if(sat&&p.seat){
      const [u,v]=cushionPoint(p)
      if(moving){near(u,cx);near(v,cy-57.5*vertical)}
      else assert.ok(Math.hypot(u-seat.pad[0],v-seat.pad[1])<15,id+' seat marker')
      person.go(seat.entry)
    }
    if(sat&&!p.walking&&!p.rising){done=true;break}
  }
  const surface=id==='stool'?63:57.5
  assert.ok(done&&Math.hypot(p.x-seat.entry[0],p.y-seat.entry[1])<1,id+' '+model+' exit')
  assert.ok(lowest>surface-5&&lowest<surface+2,id+' '+model+' contact '+lowest)
  if(moving)assert.ok(Number.isFinite(clearance)&&clearance>2,id+' '+model+' edge '+clearance)
}

test('四人轮流入座、起身、离开，双膝避开桌沿、桌腿及椅垫下的硬框',()=>{
  for(const [id,seat] of Object.entries(seats))for(const model of ['zhou','mom','dad','gu'])
    takePlace(id,seat,model)
})
