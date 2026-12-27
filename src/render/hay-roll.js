import * as T from '/three/three.module.js'
import {noise,group} from './garden-craft.js'

const tau=2*Math.PI,radius=73,half=68,contact=-69
const palette=[0x997042,0xd0a66d,0xaf8657,0x805934,0xe0be8a,0xb49b70,0x96734a]
const rim=(angle,z)=>radius+1.6*Math.sin(angle*3+z*.02)+1.1*Math.cos(angle*7+z*.045)
  +.72*Math.sin(angle*23+z*.11)-3*(z/half)**8
const end=(angle,r)=>half+1.2*Math.cos(angle*5)*r/radius+1.4*Math.sin(r*.63-angle)*Math.min(1,r/6)

// Pressed layers spiral outwards on the two cut ends. Flatten the bottom
// against the planks rather than balancing a perfect cylinder on one line.
function winding(){
  const pos=[],uv=[],index=[],colors=[]
  const columns=112
  function sheet(rows,side){
    const start=pos.length/3
    for(let j=0;j<=rows;j++)for(let i=0;i<=columns;i++){
      const u=i/columns,t=j/rows,a=u*tau
      let z=side?side*half:half*(t*2-1)
      const r=rim(a,z)*(side?t:1)
      if(side)z+=side*(end(a,r)-half)*Math.min(1,(1-t)*9)
      const x=r*Math.cos(a),y=Math.max(contact,r*Math.sin(a))
      const shade=(1+.12*Math.sin(a*23+t*11)+.14*Math.cos(t*59-a))*
        (.57+.43*Math.min(1,(y-contact)/26))
      pos.push(x,y,z)
      colors.push(shade,shade*.69,shade*.4)
      if(side)uv.push(.5+x/210,.5+y/210)
      else uv.push(u*2,.64*t)
      if(i&&j){
        const d=start+j*(columns+1)+i,c=d-1,b=c-columns,k=b-1
        if(side===1)index.push(k,c,d,k,d,b)
        else index.push(k,b,d,k,d,c)
      }
    }
  }
  sheet(28,0)
  for(const sign of [-1,1])sheet(48,sign)
  const geo=new T.BufferGeometry()
  geo.setIndex(index)
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  geo.computeVertexNormals()
  return geo
}

// One instanced draw for the curved blades. A kink and loose tip catch
// raking light; the root is embedded in the pressed layer or the bundle.
function blade(){
  const geo=new T.PlaneGeometry(1,1,1,4).translate(0,.5,0)
  const p=geo.attributes.position
  for(let i=0;i<p.count;i++){
    const t=p.getY(i)
    p.setXYZ(i,p.getX(i)*(1-.86*t)+.28*Math.sin(7*t),t,t*(1.5-t)+.18*t**6)
  }
  geo.computeVertexNormals()
  return geo
}

export function frayedHay(parent,handful=false){
  const rng=noise(handful?1821:3036)
  const mesh=new T.InstancedMesh(blade(),new T.MeshStandardMaterial({
    side:T.DoubleSide,roughness:.96
  }),handful?1550:9500)
  const local=new T.Object3D(),color=new T.Color()
  for(let i=0;i<mesh.count;i++){
    const a=tau*rng(),c=Math.cos(a),s=Math.sin(a),tuft=rng()**5
    const len=11*(1+rng()+.7*tuft)
    const lift=1.5+tuft*10
    if(handful){
      const x=(rng()-.5)*109,r=i%3?29+rng()*4:Math.sqrt(rng())*29
      local.position.set(i%3?x:Math.sign(x)*55,r*c,1.09*r*s)
      local.rotation.set(a-Math.PI/2,0,x>0?-1.57:1.57,'XYZ')
    }else if(i%2){
      const sign=rng()<.5?-1:1,r=Math.sqrt(rng())*(radius-2)
      local.position.set(r*c,r*s,sign*(end(a,r)-1.8))
      local.rotation.set(0,sign>0?0:Math.PI,a,'ZXY')
    }else{
      const z=(rng()-.5)*2*half,r=rim(a,z)-1.35
      local.position.set(c*r,s*r,z)
      local.rotation.set(0,Math.PI/2,a,'ZYX')
    }
    local.rotateZ((rng()-.5)*(handful?.4:1.63)+(rng()<.5&&!handful?Math.PI:0))
    local.rotateY((rng()-.5)*1.1)
    local.scale.set((handful?.39:.29)*(1+rng()),len,lift)
    local.updateMatrix()
    // Clip dangling wisps to the plank before uploading instance transforms.
    if(!handful){
      const m=local.matrix.elements
      const dy=m[5],room=local.position.y-contact
      if(room<1)local.matrix.makeScale(0,0,0)
      else if(dy<0&&room<-dy+lift+1)local.matrix.scale(new T.Vector3(1,room/(-dy+lift+1),room/(-dy+lift+1)))
    }
    mesh.setMatrixAt(i,local.matrix)
    mesh.setColorAt(i,color.setHex(palette[Math.floor(rng()*palette.length)]).multiplyScalar(.7+rng()*.48))
  }
  mesh.name='Loose hay fibres'
  mesh.receiveShadow=true
  parent.add(mesh)
  return mesh
}

export function winterHay(a,room){
  const roll=group(room,-309,76,-165)
  roll.name='Winter hay roll'
  const mat=a.surfaces.straw.clone()
  mat.vertexColors=true
  const core=new T.Mesh(winding(),mat)
  core.castShadow=core.receiveShadow=true
  roll.add(core)
  a.shade(roll,0,0,172,193,contact+.25)
  let fibres
  return (remaining,near)=>{
    roll.visible=remaining>0
    if(near&&roll.visible&&!fibres)fibres=frayedHay(roll)
    if(fibres)fibres.visible=near
  }
}
