import * as T from '/three/three.module.js'
import {canvas,cutFabric} from './inspection-shell.js'
import {tailoring,radius} from './inspection-tailoring.js'
import {apronShoulders} from './apron-shoulders.js'

const {lerp,smoothstep}=T.MathUtils
const span=Math.PI*radius
const curve=t=>Math.sin(t*Math.PI)
const cutByStudy={dad:'cardigan',mom:'apron'}

function finish(name,color,roughness=.83){
  return new T.MeshStandardMaterial({name,color,roughness,side:T.DoubleSide})
}

// Rounded horn rim, recessed well and two sewn eyelets. The whole shank
// follows the same opening leaf, even when its centre lies on the split.
export function button({grid},m,x,y,r,z,leaf=1){
  const rings=[[1,0],[.96,.2],[.85,.34],[.71,.32],[.63,.22],[.43,.19],[0,.18]]
  grid(m.horn,18,rings.length-1,(u,v)=>{
    const a=2*Math.PI*u,[d,h]=rings[Math.round(v*(rings.length-1))]
    return [x+r*d*Math.cos(a),y+r*d*Math.sin(a),z+r*h,.81+.15*Math.sin(a*3+v*6+y)]
  },leaf)
  for(const side of [-1,1])grid(m.dark,9,1,(u,v)=>{
    const a=2*Math.PI*u
    return [x+r*(side*.25+.156*v*Math.cos(a)),y+r*.156*v*Math.sin(a),z+.216*r]
  },leaf)
  grid(m.thread,4,2,(u,v)=>[x+(u-.5)*r*.47,y+(v-.5)*.95,z+r*(.22+.065*curve(u))],leaf)
}

function cardigan(cut,m){
  const {grid,hem,stitch}=cut
  const throat=y=>.24+63*Math.pow(smoothstep(y,164,358),.82)
  for(const side of [-1,1]){
    // Separate left and right shirt fronts under the V, with the binding
    // laid on top. The back is a continuous knitted panel.
    grid(m.check,13,32,(u,v)=>{
      const y=lerp(166,cut.top-1,v)
      return [side*u*(throat(y)+5),y,1.18+.98*curve(u),.84+.14*curve(u)]
    },side)
    const band=(u,v)=>{
      const y=lerp(hem+1,cut.top-3,v)
      const edge=throat(y)
      return [side*(edge+u*14),y,2.25+2.4*curve(u)**.54,.64+.39*curve(u)**.48]
    }
    grid(m.rib,7,49,band,side)
    stitch(m.thread,349-hem,t=>band(.84,t))
    grid(m.rib,64,5,(u,v)=>[side*lerp(11,span,u),hem+v*22,1.27+1.74*curve(v)**.5,.69+.27*curve(v)])
    // A sloping welt opens against the pocket lining on the phone side.
    const pocket=(u,v)=>{
      const x=lerp(48,131,u)
      return [side*x,lerp(hem+29,66,v)+12*u,1.4+3.3*curve(u)*curve(.68*v),.64+.37*curve(u)**.4,v**3*9]
    }
    const welt=(u,v)=>{
      const a=pocket(u,1)
      a[1]+=v*14-7
      a[2]+=.85+2.4*curve(v)**.56
      a[4]+=3*v
      return a
    }
    grid(m.trim,14,11,pocket)
    grid(m.rib,16,5,welt)
    stitch(m.thread,88,u=>welt(u,.77))
    for(const u of [.04,.96])stitch(m.thread,77,v=>pocket(u,v))
  }
  for(let y=hem+32;y<174;y+=45)button(cut,m,1.8,y,6.8,4.83)
  for(const y of [210,258,306])button(cut,m,1.8,y,4.4,2.42)
}

function apron(cut,m,daily){
  const {grid,hem,stitch}=cut
  // Gathers ease out towards the hem. The waistband runs behind the
  // wearer, but the bib narrows before it reaches the sleeve heads.
  const tie=x=>99-6*Math.cos(x/radius)+1.5*Math.sin(.055*x)
  const drape=(x,y)=>{
    const w=1-smoothstep(y,hem,118)
    return (1.37*Math.sin(.086*x+.009*y)+.73*Math.sin(.147*x-.017*y))*(.8+.64*w)
  }
  for(const side of [-1,1]){
    grid(m.trim,6,30,(u,v)=>[side*(.23+u*10),lerp(151,345,v),1.2+1.3*curve(u),.77+.23*curve(u)],side)
    stitch(m.thread,192,t=>[side*8.2,154+187*t,2.51])
    const bib=(u,v)=>{
      const x=side*u*lerp(62,53,v)
      return [x,lerp(tie(x),187-3*curve(u),v),3.6+1.1*curve(u)+.74*Math.cos(.096*x+.026*v),.97]
    }
    grid(m.linen,14,16,bib,side)
    stitch(m.floss,55,u=>bib(u,.96))
    // One ribbon sweeps up the chest, across the shoulder and down the
    // back. Its width follows the turn instead of pinching at the apex.
    const strap=(u,v)=>{
      const path=v*Math.PI,bend=Math.sin(path),width=(u-.5)*17
      const arc=Math.cos(path)
      // Route inside the sleeve cap. On a rounded shoulder the rings
      // narrow rapidly, so keep a wider stripe on the last few rings.
      const x=span/2-(span/2-48-width)*arc*(1+(daily?.36:.16)*bend*bend)
      const y=lerp(172,102,v)+(cut.top-155-width*(1-.62*bend**5)+39*(v-.5))*bend
      // On the portrait, run over the sloping yoke between the turned
      // collar and the sleeve, rather than up the neck ring.
      const turn=daily?0:bend**6
      return [side*x,y-11*turn,3.7+1.73*curve(u)+.53*Math.cos(v*16)+2*bend**4,.72+.3*curve(u),0,4*turn]
    }
    grid(m.binding,6,58,strap)
    for(const u of [.16,.84])stitch(m.floss,490,v=>strap(u,v))
    const skirt=(u,v)=>{
      const x=side*u*lerp(241,208,v)
      const y=lerp(hem+8+2*curve(3*u),tie(x),v)
      return [x,y,5.3+drape(x,y),.89+.106*smoothstep(u,0,.75)]
    }
    grid(m.linen,44,26,skirt,side)
    for(const v of [.02,.046])stitch(m.floss,244,u=>skirt(u,v))
    stitch(m.floss,99-hem,v=>skirt(.98,v))
    const sash=(u,v)=>{
      const x=side*span*u
      return [x,tie(x)+19*(v-.5),6.2+2.92*curve(v)**.49+.51*Math.cos(.13*x+3*v),.61+.4*curve(v)**.41]
    }
    grid(m.binding,62,6,sash,side)
    for(const edge of [0,1])grid(m.binding,62,2,(u,v)=>{
      const a=sash(u,edge)
      a[2]*=v
      a[3]=.58+.12*v
      return a
    },side)
    // Uneven ties in a loose half bow at the nape of the apron.
    grid(m.binding,8,18,(u,v)=>[side*(span-4-(24+side*9)*v-16*u),
      108-v*(89+side*11)+5*u,8+2*curve(u)+4*curve(v*2)*v,.7+.31*curve(u)])
    grid(m.binding,8,20,(u,v)=>[side*(span-6-curve(v)*(43+side*5)),
      92+19*u+v*13,11+5*curve(v)+4*Math.cos(v*Math.PI),.68+.29*curve(u)])
    for(const v of [.18,.82])stitch(m.floss,span,t=>sash(t,v))
    const pocket=(u,v)=>{
      const x=side*lerp(14,99,u)
      const y=lerp(hem+42+6*(1-curve(u)),30+9*u,v)
      const roll=curve(u)**.55*curve(.72*v)**.52
      return [x,y,7.8+drape(x,y)+5*roll,.78+.24*curve(u)**.46,v**4*12*curve(u)]
    }
    grid(m.binding,16,14,pocket)
    for(const u of [.043,.957])stitch(m.floss,125,v=>pocket(u,v))
    for(const v of [.04,.916,.962])stitch(m.floss,87,u=>pocket(u,v))
  }
  for(const y of [207,249,291])button(cut,m,1.6,y,4.86,2.76)
}

function cuffBand(lower,sign,m,wool){
  const cuff=tailoring(lower,32)
  const band=(u,v)=>[span*(2*u-1),cuff.hem+1+v*(wool?31:25),
    1.3+1.8*curve(v)**.48,.72+.21*curve(v)**.57]
  cuff.grid(m.rib,48,6,band)
  for(const v of [.16,.83])cuff.stitch(m.thread,169,u=>band(u,v))
  if(!wool)button(cuff,m,sign*136,cuff.hem+13,4.76,3.32)
  cuff.finish('wrist')
}

// The studio tucked the raised outdoor collar in the vertex shader.
// Shape the actual neck opening so its inner edge, trims and ray hits
// all follow the same surface, also when taking off a layer.
function neckline(coat){
  const {position:p,patternPoint:pattern}=coat.geometry.attributes
  // Fold the crown (396) under the shirt facing (357 at the sides).
  // Preserve the sloping shoulder beyond the fold so the apron straps
  // keep riding over the sleeve cap instead of sinking into it.
  const neckDrop=396-354,shoulderDrop=25
  for(let i=0;i<p.count;i++){
    const tuck=smoothstep(pattern.getY(i),321,393)
    if(!tuck)continue
    const x=p.getX(i)*(1-.37*tuck),z=p.getZ(i)*(1-.37*tuck)
    const drop=lerp(neckDrop,shoulderDrop,smoothstep(Math.hypot(x,z-10),44,66))
    p.setXYZ(i,x,p.getY(i)-drop*tuck,z)
  }
  p.needsUpdate=true
  coat.geometry.computeVertexNormals()
  coat.geometry.computeBoundingSphere()
  coat.userData.fitTrim()
}

function materials(study){
  const style=cutByStudy[study]
  const wool=style==='cardigan',yarn=wool?'wool':'poplin'
  // Charcoal mélange and madder poplin. The neutral flax scan contributes
  // the weave, while windows and lamps supply the colour of the light.
  const dye=wool?0x595a5b:0x8e4d59
  const m={
    body:canvas(style,dye,true,yarn,'blouse'),
    arm:canvas('sleeves',dye,true,yarn),
    trim:canvas('placket',dye,false,yarn),
    rib:canvas('cuff',wool?0x4d4e50:0x814651,false,wool?'rib':yarn),
    trousers:canvas('trousers',wool?0x484a48:0x5c493c,true,'twill'),
    horn:finish('horn',wool?0x684b37:0x633835,.46),
    dark:finish('eyelet',0x1f1411),
    thread:finish('thread',wool?0x64544a:0x8c5554)
  }
  if(wool){
    m.check=canvas('shirt-front',0x975b4a,false,'check')
  }else{
    m.linen=canvas('apron-front',0xead4b5)
    m.binding=canvas('apron-seam',0xdfc5a3)
    m.floss=finish('floss',0xac855f)
  }
  return m
}

function upper(coat,m,daily=false,limbs){
  cutFabric(coat,m.body,radius)
  const cut=tailoring(coat,32)
  // The contact rig runs continuously, including across the room.
  // Preserve the cut, seams and buttons, omit subpixel individual stitches.
  if(daily)cut.stitch=()=>{}
  if(m.check)cardigan(cut,m)
  else apron(cut,m,daily)
  cut.finish(m.body.name,limbs&&m.binding?apronShoulders(coat,limbs,m):null)
}

// The folded leaves live on the outer hanger, not the torso mesh. Lay
// them out on the same bolt as the shirt front, including its check,
// edge shading, rain response and scan swaps during a close inspection.
function foldedCollar(root,fabric){
  const collar=root.getObjectByName('shirt-collar')
  if(!collar?.visible)return
  for(const piece of collar.children){
    const geo=piece.geometry,p=geo.attributes.position
    const uv=new T.BufferAttribute(new Float32Array(p.count*2),2)
    const shade=new T.BufferAttribute(new Float32Array(p.count*3),3)
    const weight=piece.name==='collar-edge'?.66:1
    const side=Math.sign(p.getX(0))
    for(let i=0;i<p.count;i++){
      // Both leaves overlap by a stitch past the centre back.
      const a=Math.atan2(p.getX(i)*side,p.getZ(i))
      const arc=side*(a<0?a+2*Math.PI:a)*58
      uv.setXY(i,arc/360,p.getY(i)/360)
      shade.setXYZ(i,weight,weight,weight)
    }
    geo.setAttribute('uv',uv)
    geo.setAttribute('color',shade)
    piece.material=fabric
  }
}

// Only fitted portrait panels carry these ring coordinates. The original
// visitor fallback and the portrait editor keep their own wardrobe UVs.
export function householdTailoring({study,root,coat,limbs}){
  if(!cutByStudy[study]||!coat?.geometry?.attributes.patternPoint||limbs?.length!==2)return false
  const m=materials(study)
  upper(coat,m,false,limbs)
  neckline(coat)
  foldedCollar(root,m.check??m.trim)
  for(const {sleeve,sign,thigh} of limbs){
    for(const part of [sleeve.top,sleeve.lower])cutFabric(part,m.arm,42,sign*86)
    cuffBand(sleeve.lower,sign,m,!!m.check)
    for(const trouser of thigh.children.filter(c=>c.geometry?.attributes.tailoring)){
      if(trouser.geometry.attributes.position.count>512)cutFabric(trouser,m.trousers,57,sign*113,64)
      else cutFabric(trouser,m.trousers,38,sign*212)
    }
  }
  return true
}

// The sitting and tool rigs have distinct thigh/calf rings. Bind trims
// to those original rings, leaving the colliders and hand targets alone.
export function householdPanels(study){
  if(!cutByStudy[study])return
  const m=materials(study)
  return (piece,key,sign)=>{
    if(key==='body'){
      const g=piece.geometry,p=g.attributes.position
      // The shared outdoor block reaches the chin on an indoor shirt.
      // Keep its shoulder line while folding the high collar down.
      for(let i=0;i<p.count;i++){
        const ease=smoothstep(p.getY(i),348,396)
        p.setY(i,p.getY(i)-22*ease)
      }
      p.needsUpdate=true
      g.computeVertexNormals()
      upper(piece,m,true)
    }
    else if(key==='thigh')cutFabric(piece,m.trousers,57,sign*113)
    else if(key==='calf')cutFabric(piece,m.trousers,38,sign*212)
    else{
      cutFabric(piece,m.arm,42,sign*86)
      if(key==='sleeve')cuffBand(piece,sign,m,!!m.check)
    }
  }
}
