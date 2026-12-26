import * as T from '/three/three.module.js'
import {group} from './estate-craft.js'
import {oakWork} from './hearth-joinery.js'
import {finishSurface} from './estate-surfaces.js'
import {linen} from './estate-textiles.js'

const brass=0xb68951,dark=0x6b4625
const sides=[-1,1]
const turned=(points,n=32)=>new T.LatheGeometry(points.map(v=>new T.Vector2(...v)),n)

function volumes(a,p){
  // Worn bindings wrap the fore-edge. The books rest on the lower shelf.
  a.surfaces.binding=finishSurface('hide')
  let level=14
  for(const [x,width,h,d,yaw,c] of [[3,30,4.6,34,.12,0x65412f],[-1,33,5.1,31,-.06,0x324745],
      [1,27,4,33,.04,0x79342c]]){
    const book=group(p,x,level,2)
    book.rotation.y=yaw
    a.beam(book,'linen',0xbda384,0,h*.5,0,width-.9,h-.7,d-1)
    a.beam(book,'binding',c,0,h*.5,d*.5-.19,width,h,.85)
    for(const y of [.21,h-.21])a.beam(book,'binding',c,0,y,0,width,.42,d)
    for(const side of sides)for(const inset of [2.3,3.1])
      a.beam(book,'brass',0xc49558,side*(width*.5-inset),h*.5,d*.5+.28,.34,h,.2)
    if(level>22){
      for(const inset of [1.3,1.72])for(const sign of sides){
        a.beam(book,'brass',0xa17d49,0,h+.02,sign*(d/2-inset),width-2*inset,.05,.13)
        a.beam(book,'brass',0xa17d49,sign*(width/2-inset),h+.02,0,.13,.05,d-2*inset)
      }
      a.oval(book,'brass',0x9a753f,0,h+.036,0,2.8,.075,3.61)
      a.oval(book,'linen',c,0,h+.083,0,2.51,.089,3.34)
      a.shade(p,x,2,width*1.64,d*1.48,14.03)
    }
    level+=h
  }
}

// A sewn linen shade with a warm lining. Fold radii narrow towards
// the upper hoop. The high point of each fold shares the bound edges.
function shade(a,l){
  const g=new T.CylinderGeometry(11.8,20,25,144,12,true)
  const {position:p,uv}=g.attributes
  const tint=new T.BufferAttribute(new Float32Array(3*p.count),3)
  for(let i=0;i<p.count;i++){
    const u=uv.getX(i),v=uv.getY(i),theta=u*2*Math.PI
    const pleat=Math.cos(theta*36)
    const r=11.8+(1-v)*8.2+(.19+.25*(1-v))*pleat+.09*Math.sin(theta*6+v)
    p.setXYZ(i,Math.sin(theta)*r,p.getY(i),Math.cos(theta)*r)
    const k=(.83+.16*pleat)*(1-.93*(v-.54)**2)
    tint.setXYZ(i,k,k,k)
    uv.setXY(i,2.2*u,v*.57)
  }
  g.computeVertexNormals()
  g.setAttribute('color',tint)
  const silk=linen()
  silk.name='Reading lamp • pleated linen'
  silk.vertexColors=true
  silk.emissiveMap=silk.map
  silk.emissive.setRGB(3.16,1.81,.71)
  silk.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <emissivemap_fragment>',`
      #include <emissivemap_fragment>
      totalEmissiveRadiance*=vColor.rgb*(gl_FrontFacing?1.:1.24);
    `)
  }
  a.surfaces.softShade=silk
  a.piece(l,g,'softShade',0xc39d68,0,43,0,1,1,1)
  for(const [r,y] of [[11.88,55.5],[20.08,30.5]]){
    a.piece(l,new T.TorusGeometry(r,.64,6,64),'linen',0x95633c,0,y,0,1,1,1,Math.PI/2)
    a.piece(l,new T.TorusGeometry(r+.14,.27,5,64),'brass',brass,0,y+.47,0,1,1,1,Math.PI/2)
  }
  for(let i=0;i<3;i++){
    const q=2*Math.PI*i/3
    a.rod(l,'brass',dark,[0,51,0],[11.7*Math.cos(q),55.2,11.7*Math.sin(q)],.52)
  }
  a.rod(l,'brass',dark,[0,48,0],[0,54,0],1.55)
  a.oval(l,'brass',brass,0,55,0,1.61,2.24,1.61)
  a.oval(l,'bulb',0xffe3ac,0,40,0,5.5,7.55,5.5)
}

function lamp(a,p,top){
  const l=group(p,-3,top,2)
  const {piece,rod,oval}=a
  a.shade(l,0,0,71,48,.14)
  a.shade(l,.25,0,46,39,.18)
  piece(l,turned([[0,0],[10.4,0],[11,.69],[11,1.41],[10.4,1.92],[9,2.1],[8.5,3.3],[5,3.9],[0,3.9]]),
    'brass',brass,0,0,0,1,1,1)
  const profile=[[0,3.6],[7.2,3.6],[7.6,4.9],[6.83,5.61],[7.1,6.5],[8.8,9],[9.4,11.5],[9.5,14.2],
    [9,16.4],[7.73,18.2],[4.64,20.4],[3.69,21.9],[3.4,24.3],[4.32,25.15],[4.24,26.1],[0,26.1]]
  const vase=turned(profile,96)
  const v=vase.attributes.position
  for(let i=0;i<v.count;i++){
    const scale=1+.024*Math.cos(24*Math.atan2(v.getZ(i),v.getX(i)))
    v.setXYZ(i,v.getX(i)*scale,v.getY(i),v.getZ(i)*scale)
  }
  vase.computeVertexNormals()
  const ceramic=a.surfaces.glaze.clone()
  ceramic.roughness=.42
  ceramic.name='Parlour • celadon'
  // The lamp neck blocks direct bulb light. Keep the fine fluting
  // visible across the terminator rather than a bright band at the top.
  ceramic.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
      outgoingLight=outgoingLight/(1.+.91*outgoingLight)+.24*diffuseColor.rgb;
      #include <opaque_fragment>
    `)
  }
  a.surfaces.celadon=ceramic
  piece(l,vase,'celadon',0x497466,0,0,0,1,1,1)
  for(const [y,r] of [[4.6,7.88],[6.63,7.38],[20.8,4.63],[25.4,4.64]])
    piece(l,new T.TorusGeometry(r,.36,6,64),'brass',0xe7c791,0,y,0,1,1,1,Math.PI/2)
  rod(l,'brass',dark,[0,25.7,0],[0,33.1,0],4.83)
  rod(l,'brass',brass,[3,29,0],[13.8,33,0],.69)
  for(let i=0;i<14;i++)oval(l,'brass',brass,13.8,32.5-i,0,.55,.59,.55)
  oval(l,'brass',brass,13.8,18.3,0,1.41,2.06,1.41)
  shade(a,l)
  a.glow(l,0,42,14,78,0xffb866,.12)
  const light=new T.PointLight(0xffce90,21100,258)
  light.position.set(-3.8,46,4.2)
  l.add(light)
}

export function lampTable(a,parent,x,z){
  const p=group(parent,x,0,z)
  p.name='Parlour • reading table'
  const {rail,finish}=oakWork(a,p,1566)
  a.shade(p,0,0,106,85,.5)
  const leg=turned([[0,0],[2.63,0],[2.76,.9],[2.26,1.65],[1.92,6],[2.48,8],[2.48,14],
    [3.1,15],[2.55,16.4],[1.67,20.1],[2.2,30],[3.02,36],[2.38,38],[3.46,40],[3.46,45],[0,45]],16)
  for(const s of sides){
    for(const t of sides){
      a.piece(p,leg,'wood',0x794324,s*26.5,0,t*20,1,1,1)
      a.shade(p,s*26.5,t*20,21,20,.43)
    }
    rail(26.5*s,50.4,0,5,12.7,45,0x6c3f23)
    rail(0,58.7,s*13.45,65.8,3.8,26.9,0x895431,.64)
    rail(24*s,50.8,22.4,2,10,3,0x99613d)
  }
  rail(0,12,0,57,4,45,0x6b4127)
  rail(0,44.25,0,59.2,2.56,46,0x6e3d25)
  rail(0,51,-1.5,49.8,12.6,45.2,0x432512)
  rail(0,50.9,22.09,46.6,9.69,2,0x915b36)
  rail(0,50.9,23.18,41.8,6.9,1.3,0x744121)
  rail(0,56.3,0,62,1.66,50,0x633419)
  rail(0,57.7,26.82,65.5,.87,.68,0xb58858)
  for(const s of sides)a.oval(p,'brass',brass,s*3.4,51.3,24.4,1.27,1.35,1.16)
  a.piece(p,new T.TorusGeometry(3.4,.51,5,24,Math.PI),'brass',brass,0,51.3,25.17,1,.8,1,0,0,Math.PI)
  finish()
  volumes(a,p)
  lamp(a,p,60.6)
}
