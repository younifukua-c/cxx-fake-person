import * as T from '/three/three.module.js'
import {smooth} from '../core/gait.js'
import {bouquet,petals} from './flower-geometry.js'
import {noise} from './garden-craft.js'
import {fruitEdge,handFruit} from './hand-fruit.js'

const {cos,sin}=Math
const forms=new Map()
// The folded hand scan spans just under 12 estate units along the shaft.
// Keep the same compressed stalk section when the clump leaves the hand.
const palmHalf=7
const live=new T.MeshStandardMaterial({side:T.DoubleSide,vertexColors:true,roughness:.79})
const dry=live.clone()
dry.color.set(0xd69552)

// Shape dimensions are in estate units, independent of actor height. The
// distance from the grip to the tips is shared with the mouth contact.
export function plantSize(item){
  const fruit=item.kind==='fruit'
  const height=fruit?2*item.radius:Math.max(6,item.height||(item.kind==='flower'?42:17))
  const portion=T.MathUtils.clamp(item.portion??1,0,1)
  const broad=item.kind==='weed'||item.sourceId?.startsWith('leaf:')
  const width=fruit?item.radius:Math.min(1.9,.53+height*.026+(broad?.24:0))
  const tip=fruit?item.radius*fruitEdge(portion):palmHalf+Math.max(8,height-palmHalf)*(.2+.8*portion)
  return {fruit,height,width,broad,tip}
}

// Each blade has a folded midrib and a hanging tip. Roots grow out of
// the same pinched clump below the hand, with a dark fibrous end.
function blades(broad,roots){
  const random=noise(roots?931:broad?231:620)
  const pos=[],rgb=[],index=[]
  const count=roots?23:broad?8:26
  for(let n=0;n<count;n++){
    const a=n*2.4+.32*random(),turn=random()-.5
    const height=n===0?1:.58+.41*random()
    const reach=n===0?0:.15+.47*random()
    const shade=new T.Color(roots?0x97704c:n%3?0x839744:0xb2ad60)
    for(let i=0;i<=12;i++){
      const u=i/12,y=u*height-.31*reach*u**4
      const radius=.072+.028*sin(8*u+n)+reach*smooth(.05,1,u)
      const r=roots?radius:.052+.012*sin(u*9)+reach*smooth(.15,1,u)
      const angle=a+u*turn
      const width=roots?.024*(1-.94*u):broad?.104*(.08+sin(Math.PI*u)**1.5):.027*(1-u**2)
      for(let j=-1;j<=1;j++){
        const d=r-(j===0?.28*width:0)
        pos.push(d*cos(angle)-j*width*sin(angle),y,d*sin(angle)+j*width*cos(angle))
        const l=(.42+.65*u)*(j===0?1.08:.91)
        rgb.push(shade.r*l,shade.g*l,shade.b*l)
        if(i&&j>-1){
          const k=pos.length/3-1
          index.push(k-4,k-1,k,k,k-3,k-4)
        }
      }
    }
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  g.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
  g.setIndex(index)
  g.computeVertexNormals()
  return g
}

function flower(kind){
  const g=bouquet(kind,true),pos=g.attributes.position
  for(let i=0;i<pos.count;i++){
    const h=pos.getY(i)/42
    const spread=(.13+.87*smooth(.24,.82,h))/42
    pos.setXYZ(i,pos.getX(i)*spread,h,pos.getZ(i)*spread)
  }
  g.computeVertexNormals()
  return g
}

function stems(){
  const g=new T.CylinderGeometry(1,1,palmHalf*2,24,4)
  const pos=g.attributes.position,rgb=[]
  for(let i=0;i<pos.count;i++){
    const h=pos.getY(i)/palmHalf
    const ridge=cos(Math.atan2(pos.getZ(i),pos.getX(i))*12)
    const flare=.83+.14*h*h+.055*ridge
    pos.setXYZ(i,pos.getX(i)*flare,pos.getY(i),pos.getZ(i)*flare)
    const tint=new T.Color(0xbba572).lerp(new T.Color(0x778b3d),(h+1)/2)
    rgb.push(...tint.multiplyScalar(.78+.17*ridge).toArray())
  }
  g.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
  g.computeVertexNormals()
  return g
}

function form(id){
  if(!forms.has(id))forms.set(id,id==='stems'?stems():petals[id]?flower(id):blades(id==='broad',id==='roots'))
  return forms.get(id)
}

export function plantModel(root,item){
  const {fruit,height,width,broad}=plantSize(item)
  if(fruit)return handFruit(root,item)
  const type=item.kind==='flower'&&petals[item.bloom]?item.bloom:broad?'broad':'grass'
  const top=new T.Mesh(form(type),item.dead?dry:live)
  const lower=new T.Mesh(form('roots'),live)
  const shaft=new T.Mesh(form('stems'),top.material)
  shaft.name='Bundled stems'
  shaft.castShadow=shaft.receiveShadow=true
  shaft.scale.x=shaft.scale.z=Math.min(1.05,width)
  top.name='Picked '+type
  lower.name='Fibrous roots'
  top.castShadow=top.receiveShadow=lower.castShadow=lower.receiveShadow=true
  root.add(top,lower,shaft)
  function update(next){
    const h=plantSize(next).tip-palmHalf
    const w=Math.min(height,width*13)*(.75+.25*(next.portion??1))
    top.scale.set(w,h,w)
    top.position.y=palmHalf
    lower.position.y=-palmHalf
    lower.rotation.x=Math.PI
    lower.scale.set(width*5,Math.max(4,Math.min(7,height*.32)),width*5)
    root.visible=next.portion!==0
  }
  update(item)
  return {update,dispose(){root.remove(top,lower,shaft)}}
}

// Keep the lowest real vertex on the board even after biting, dropping
// and picking up the same item. No scan or rebuild on ordinary frames.
export function restingPlant(parent,item){
  const body=new T.Group()
  parent.add(body)
  const model=plantModel(body,item)
  parent.userData.disposePlant=model.dispose
  if(item.kind!=='fruit')body.rotation.x=Math.PI/2
  let portion
  parent.userData.updatePlant=next=>{
    if(portion===(next.portion??1))return
    portion=next.portion??1
    model.update(next)
    body.position.y=0
    const box=new T.Box3()
    body.updateWorldMatrix(true,true)
    const inverse=parent.matrixWorld.clone().invert()
    body.traverse(mesh=>{
      if(!mesh.geometry)return
      const pos=mesh.geometry.attributes.position
      const q=new T.Vector3()
      const transform=new T.Matrix4().multiplyMatrices(inverse,mesh.matrixWorld)
      for(let i=0;i<pos.count;i++)box.expandByPoint(q.fromBufferAttribute(pos,i).applyMatrix4(transform))
    })
    body.position.y=-box.min.y
  }
  parent.userData.updatePlant(item)
}
