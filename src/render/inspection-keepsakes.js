import * as T from '/three/three.module.js'
import {joint,mesh,seam,oval,panel} from './sculpt.js'
import {finishSurface,surface} from './estate-surfaces.js'
import {batchFurniture} from './estate-batches.js'

// Dimensions are relative to the opening, with the shoulder of the bit
// facing the red knot. Both the preview and the lifted object use this key.
function keeperKey(root,metal){
  const bow=mesh(root,new T.TorusGeometry(.14,.022,14,64),metal,-.077,.256,0)
  bow.scale.y=.64
  const profile=[
    [.012,-.425],[.024,-.422],[.03,-.414],[.03,-.211],[.036,-.207],[.036,-.196],
    [.031,-.191],[.029,.059],[.038,.066],[.039,.076],[.033,.081],[.032,.112],
    [.048,.126],[.046,.14],[.026,.151],[.026,.18],[.012,.184]
  ]
  const shaft=new T.LatheGeometry(profile.map(p=>new T.Vector2(...p)),48)
  const {uv,position}=shaft.attributes
  // Ring spacing varies with the turned mouldings. Preserve an even wear
  // scale on the long shank rather than stretching one band between rings.
  for(let i=0;i<position.count;i++)uv.setXY(i,uv.getX(i)*.28,.64+position.getY(i)*1.32)
  mesh(root,shaft,metal,-.077,0,0)
  const bit=new T.Shape()
  bit.moveTo(0,0)
  for(const [x,y] of [[-.13,0],[-.13,-.03],[-.094,-.03],[-.094,-.084],
    [-.13,-.084],[-.13,-.106],[-.105,-.106],[-.105,-.144],[-.135,-.144],
    [-.135,-.166],[-.089,-.166],[-.089,-.146],[0,-.146]])bit.lineTo(x,y)
  bit.closePath()
  mesh(root,new T.ExtrudeGeometry(bit,{depth:.023,bevelSegments:3,bevelSize:.004,
    bevelThickness:.004}),metal,-.079,-.226,-.012)
  const cord=joint(root)
  const dyes=[0x781d14,0xa0392b,0x521613].map(tint=>surface('flax',{tint,normal:1.25,rough:1}))
  // Twist the plies in the local frame of each hanging cord.
  function twist(points){
    const path=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)))
    const steps=44,frames=path.computeFrenetFrames(steps,false)
    for(const [j,dye] of dyes.entries()){
      const knots=Array.from({length:steps+1},(_,i)=>{
        const u=i/steps,a=2*Math.PI*(j/3+u*6)
        return path.getPointAt(u).addScaledVector(frames.normals[i],.005*Math.cos(a))
          .addScaledVector(frames.binormals[i],.005*Math.sin(a)).toArray()
      })
      const ply=seam(cord,dye,.0056,knots)
      const tex=ply.geometry.attributes.uv
      for(let i=0;i<tex.count;i++)tex.setXY(i,tex.getX(i),tex.getY(i)*.08)
    }
  }
  for(const sign of [-1,1]){
    const x=sign<0?.118:.213,y=sign<0?-.058:-.12
    twist([[-.067,.342,-.031],[-.041,.389,-.021],[.038+.012*sign,.351,.029],
      [.084+.021*sign,.22,.024],[x,y,.012]])
    for(let i=-2;i<=2;i++){
      mesh(cord,new T.TorusGeometry(.025,.0068,7,20),dyes[(i+3)%3],x,y+i*.009,.012)
        .rotation.set(Math.PI*.5+.16*Math.sin(i),0,0)
    }
    for(let i=0;i<94;i++){
      const a=2.4*i,span=.005+.051*Math.sqrt(i/94),dx=span*Math.cos(a)
      const z=.012+span*Math.sin(a)
      const drop=.225+.034*Math.cos(4*i)+.012*Math.sin(7*i)
      const tail=seam(cord,dyes[i%3],.00165,[[x+dx*.23,y-.009,.012],[x+dx*.49,y-.068,z*.62],
        [x+dx*.84+.006*Math.sin(i),y-.144,z],[x+dx+.018+.009*Math.sin(a),y-drop,z]])
      const {position:p,uv:chart}=tail.geometry.attributes
      for(let j=0;j<p.count;j++){
        const u=chart.getX(j),tip=T.MathUtils.smoothstep(u,.62,1)
        p.setY(j,p.getY(j)-tip*.002*Math.cos(chart.getY(j)*Math.PI*2))
        chart.setY(j,chart.getY(j)*.065)
      }
    }
  }
  for(let i=-2;i<=2;i++)mesh(cord,new T.TorusGeometry(.034,.009,7,20),dyes[(i+3)%3],
    -.063+i*.012,.345,.002).rotation.set(.27,Math.PI*.5+i*.12,0)
  twist([[-.03,.344,.04],[-.1,.31,.015],[-.11,.198,-.02],[-.061,.14,.04],
    [.073,.114,.029],[.095,.126,.028],[.1,.145,.014]])
  for(let i=0;i<5;i++)mesh(cord,new T.TorusGeometry(.048,.008,10,32),dyes[i%3],
    -.077,.135+.011*i,.001).rotation.set(Math.PI/2,.16,i*.16)
  batchFurniture([{root:cord}])
}

function badge(root,metal,backing){
  const mount=joint(root)
  mesh(mount,new T.CylinderGeometry(.31,.31,.023,80).rotateX(Math.PI/2),metal,0,0,.021)
  mesh(mount,new T.TorusGeometry(.303,.008,10,88),metal,0,0,.034)
  // Keep the centre against the metal. Only the unfastened cloth beyond
  // the plate can curl. Project the weave across the whole piece.
  function edge(a,u){
    const fold=T.MathUtils.smoothstep(u,.82,1)
    const r=.37*u+fold*(.016*Math.sin(5*a)+.01*Math.sin(11*a))
    return [r*Math.cos(a),r*Math.sin(a)*(1+.054*fold),.008+fold*(.014*Math.sin(7*a)-.009)]
  }
  const geo=new T.RingGeometry(0,1,96,16)
  const {position:p,uv}=geo.attributes
  for(let i=0;i<p.count;i++){
    const [x,y,z]=edge(i%97*Math.PI/48,Math.floor(i/97)/16)
    p.setXYZ(i,x,y,z)
    uv.setXY(i,.5+x,.5+y)
  }
  geo.computeVertexNormals()
  mesh(mount,geo,backing)
  const thread=surface('flax',{tint:0xb3996f,rough:1})
  for(let i=0;i<64;i++){
    const a=i*Math.PI/32
    const points=[-.032,0,.032].map((d,j)=>{
      const [x,y,z]=edge(a+d,.875)
      return [x,y,z+(j===1?-.006:.004)]
    })
    seam(mount,thread,.003,points)
  }
  for(let i=0;i<4;i++){
    const a=i*Math.PI/2
    for(const z of [.036,.003])oval(mount,metal,.27*Math.cos(a),.27*Math.sin(a),z,.018,.018,.012)
  }
  // Spring hinge and hook sit on the reverse, with a gap under the pin.
  for(const x of [-.182,.182])panel(mount,metal,x,.071,-.003,.057,.092,.011,.004)
  for(const y of [.054,.066,.078,.09])
    mesh(mount,new T.TorusGeometry(.019,.005,8,24),metal,-.182,y,-.026).rotation.x=Math.PI/2
  seam(mount,metal,.005,[[-.182,.09,-.043],[-.09,.09,-.046],[.187,.09,-.038],[.21,.09,-.037]])
  seam(mount,metal,.007,[[.182,.067,-.008],[.182,.067,-.043],[.182,.092,-.05],[.182,.103,-.031]])
  batchFurniture([{root:mount}])
}

// The old botanical print only covers the front face. Give the paper
// both a physical edge and a blank reverse so the ink never reads backwards.
export function foldedPaper(atlas,tile){
  const paper=surface('paper',{normal:1,rough:1})
  paper.onBeforeCompile=shader=>{
    shader.uniforms.printAtlas={value:atlas}
    shader.uniforms.printOffset={value:new T.Vector2(tile%2,1-(tile>>1))}
    shader.vertexShader='varying float printedFace;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>','#include <begin_vertex>\nprintedFace=step(.5,normal.z);')
    shader.fragmentShader=`
      uniform sampler2D printAtlas;
      uniform vec2 printOffset;
      varying float printedFace;
    `+shader.fragmentShader.replace('#include <map_fragment>',`
      #include <map_fragment>
      vec2 printUV=.5*(printOffset+vec2(.147,.178)+vec2(.71,.676)*vMapUv);
      vec3 ink=texture2D(printAtlas,printUV).rgb;
      diffuseColor.rgb*=mix(vec3(.48,.31,.16),ink*1.16,printedFace);
    `)
  }
  return paper
}

export function keepsake(parent,atlas,{id,tile},metal,backing,paper){
  const object=joint(parent)
  function imprint(geometry,x,y,w,h,z){
    const uv=geometry.attributes.uv
    for(let i=0;i<uv.count;i++){
      uv.setXY(i,((tile%2)+x+w*uv.getX(i))/2,(1-(tile>>1)+1-y-h*(1-uv.getY(i)))/2)
    }
    const face=new T.MeshStandardMaterial({map:atlas,roughness:.62,side:T.DoubleSide})
    return mesh(object,geometry,face,0,0,z)
  }
  if(id==='patch'){
    badge(object,metal,backing)
    imprint(new T.CircleGeometry(.3,88),.22,.209,.402,.421,.034)
  }else if(id==='key'){
    keeperKey(object,metal)
  }else if(id==='phone'){
    panel(object,0x161418,0,0,0,.45,.84,.022,.02)
    imprint(new T.PlaneGeometry(.412,.767),.37,.109,.299,.77,.036)
  }else{
    const note=new T.BoxGeometry(.87,.75,.003,112,96,1)
    const {position:p,uv,normal}=note.attributes
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),y=p.getY(i)
      // The print was folded twice. Match those creases and let the same
      // fibres and edge thickness follow both sides across the valley.
      if(normal.getZ(i)<0)uv.setX(i,1-uv.getX(i))
      const u=Math.abs(x+.031+.05*y),v=Math.abs(y-.041-.012*x)
      const crease=.006*Math.exp(-u/.012)-.006*Math.exp(-v/.012)
      const bend=.196*u-.158*v+.17*x*y
      p.setZ(i,p.getZ(i)+bend-crease)
    }
    note.computeVertexNormals()
    mesh(object,note,paper,0,0,.003)
  }
  return object
}

export const agedBrass=()=>finishSurface('brass',0xb88748)
export function wornCloth(){
  const cloth=surface('flax',{tint:0x706347,normal:.7})
  cloth.side=T.DoubleSide
  return cloth
}
