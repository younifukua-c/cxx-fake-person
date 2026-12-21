import * as T from '/three/three.module.js'
import {fits,sheet,skin,surface} from './render/surface.js'

const clamp=T.MathUtils.clamp

export function traveler(id) {
  const fit=fits[id], scale=fit.height/1218
  const body=new T.Group()
  body.scale.setScalar(scale)
  const mat=skin(sheet(id+'-turn'),sheet(id)),knit=skin(sheet('sweater'),sheet(id))
  const layers=[new T.Group(),new T.Group()]
  body.add(...layers)
  const add=(label,rings,origin=[0,0,0])=>{
    const mesh=surface(rings,origin,fit,mat,label)
    body.add(mesh)
    return mesh
  }
  const male=id!=='lin',hood=id==='lu'
  const head=surface([
    [10,0,2,4,-4],[13,0,24,22,-25],[18,0,37,34,-40],[25,0,49,46,-51],[39,0,61,60,-63],
    [51,0,67,67,-70],[68,0,70,71,-74],[84,0,69,70,-71],[105,0,65,68,-65],[124,0,60,65,-54],
    [138,0,52,64,-38],[151,0,42,64,-8],[160,0,33,63,14],[168,0,23,61,27],[172,0,15,56,34],[174,0,2,47,45],
  ].map(([y,x,w,f,b])=>[y,x,w*(male?1.08:1.045)+(hood?10:0),f,b]),[0,155,0],fit,mat,'head',true)
  body.add(head)
  add('neck',[[104,0,28,30,-34],[145,0,35,38,-37],[191,0,38,38,-43],[234,0,66,35,-59]])
  if(id==='lin')head.attach(add('hair',[[63,0,7,-59,-71],[79,0,29,-48,-105],[105,0,30,-52,-112],[134,0,21,-46,-100],[145,0,2,-74,-79]]))
  if(!hood)hairline(head,male)
  for(const sign of [-1,1]){
    const d=id==='lin'?0:12
    const leg=[[514,60,57,75,-69],[625,59,63,88,-65],[720,68,58,85,-65],[818,72,48,71,-58],[858,75,51,69,-51],[895,77,46,60,-53],[965,80,49,59,-67],[1054,80,41,54,-52],[1098,81,45,58,-56],[1136,81,34,39,-45]]
    add('leg',leg.map(([y,x,w,f,b])=>[y,sign*(x+d),w,f,b]))
    add('boot',[[1097,0,34,45,-43],[1155,0,34,56,-53],[1184,0,37,103,-54],[1199,0,39,123,-56],[1225,0,39,120,-55],[1229,0,2,34,32]]
      .map(([y,,w,f,b])=>[y,(81+d)*sign,w,f,b]))
  }
  const arms=[]
  for(const [i,clothes] of [fit,fits.sweater].entries()){
    const layer=layers[i],material=i?knit:mat
    const piece=(zone,rings,origin=[0,0,0])=>{
      const m=surface(rings,origin,clothes,material,zone)
      layer.add(m)
      return m
    }
    const hem=clothes.hem
    piece('coat',[
      [i?183:164,0,49,38,-56],[206,0,98,60,-81],[235,0,128,72,-93],
      [289,0,122,92,-93],[342,0,115,99,-81],[417,0,105,99,-75],
      [hem-36,0,123,108,-81],[hem,0,123,108,-81],[hem+6,0,97,96,-67],
    ])
    for(const sign of [-1,1]){
      const end=clothes.cuff
      const armRings=[[218,107,13,23,-25],[236,115,29,35,-46],[258,125,34,47,-56],[332,131,35,46,-52],[407,134,36,50,-38],[445,141,38,57,-38],[491,149,35,71,-12],[end-44,156,30,74,2],[end,157,24,71,11]]
      const arm=piece('sleeve',armRings.map(([y,x,w,f,b])=>[y,x*sign,w,f,b]),[sign*110,249,0])
      const palm=piece('hand',[[end-4,157,18,65,22],[end+20,156,20,74,12],[end+39,156,17,74,15],[end+48,156,13,71,18],[end+52,156,4,64,20]].map(([y,x,w,f,b])=>[y,x*sign,w,f,b]),[sign*110,249,0])
      for(let k=0;k<5;k++){
        const thumb=k===4
        const root=thumb?end+12:end+39
        const reach=[42,50,53,50,41][k]
        const width=thumb?8.1:6.35
        const a=thumb?143:165-5*k
        const z=thumb?60:22+k*14
        const bend=thumb?3:13
        const bone=[[0,a,width],[.26,a+1,width*1.07],[.64,a-bend*.24,width*.94],[.92,a-bend*.82,width*.84],[1,a-bend,width*.25]]
        const finger=piece('hand',bone.map(([u,x,w])=>[root+reach*u,x*sign,w,z+w*1.12+u*3,z-w*1.12+u*3]),[sign*110,249,0])
        palm.add(finger)
        finger.position.set(0,0,0)
      }
      const meshes=[arm,palm,...palm.children]
      const rest=meshes.map(m=>m.geometry.attributes.position.array.slice())
      let last=-10
      function bend(radians){
        if(Math.abs(last-radians)<.005)return
        last=radians
        meshes.forEach((mesh,i)=>{
          const pos=mesh.geometry.attributes.position
          const base=rest[i]
          for(let a=0;a<base.length;a+=3){
            const dy=base[a+1]+178,dz=base[a+2]-10
            const blend=T.MathUtils.smoothstep(-dy,-41,41)
            const theta=-radians*blend
            pos.array[a+1]=dy*Math.cos(theta)-dz*Math.sin(theta)-178
            pos.array[a+2]=dy*Math.sin(theta)+dz*Math.cos(theta)+10
          }
          pos.needsUpdate=true
          mesh.geometry.computeBoundingSphere()
        })
      }
      arms.push({arm,palm,sign,bend})
    }
  }
  const [x,y,w,h]=id==='lin'?[0,284,88,216]:id==='gu'?[-65,468,66,145]:[-63,451,88,200]
  const bag=add('bag',[[y,x,w*.62,-65,-92],[y+18,x,w,-65,-141],[y+h-24,x,w,-66,-149],[y+h,x,w*.78,-69,-112]])
  let phone=null
  if(id==='gu'){
    const glass=sheet('gu-action')
    const screen=new T.PlaneGeometry(46,93)
    const uvs=screen.attributes.uv
    for(let i=0;i<4;i++)uvs.setXY(i,.405+uvs.getX(i)*.19,.21+uvs.getY(i)*.71)
    phone=new T.Mesh(new T.BoxGeometry(51,99,9),new T.MeshBasicMaterial({color:0x292422}))
    const cracked=new T.Mesh(screen,new T.MeshBasicMaterial({map:glass}))
    cracked.position.z=5
    phone.userData.zone=cracked.userData.zone='pocket'
    phone.add(cracked);body.add(phone)
  }
  const parts=[]
  body.traverse(m=>{if(m.isMesh)parts.push(m)})
  let shirt=false,turn=0,nextBlink=2.2,look=0,age=0,alarm=0,display=0
  function outfit(off){
    shirt=off
    layers[0].visible=!off
    layers[1].visible=off
    bag.visible=!off
  }
  outfit(false)
  return {
    body,parts,outfit,
    zone(hit){
      const y=1230-hit.point.y/scale
      const zone=hit.object.userData.zone
      if(zone==='head' && y>135 && y<158)return 'mouth'
      if(zone==='coat' && y>391 && Math.abs(hit.point.x)>.045)return shirt?'shirt':'pocket'
      if(zone==='coat' && shirt)return 'shirt'
      if(zone==='sleeve' && shirt && hit.point.x>0)return 'bandage'
      return zone
    },
    animate(dt,player,still,stress,writing,armed,showPhone){
      age+=dt
      display=T.MathUtils.damp(display,showPhone?1:0,4.3,dt)
      alarm=T.MathUtils.damp(alarm,armed?1:0,5,dt)
      body.position.z=-alarm*(id==='gu'?.04:.235)
      const a=age
      const delta=Math.atan2(player.x,player.z)
      const angle=Math.atan2(Math.sin(delta-turn),Math.cos(delta-turn))
      if(!still && Math.abs(angle)>1.4 && !writing)turn+=Math.sign(angle)*Math.min(.62*dt,Math.abs(angle))
      if(still)turn=T.MathUtils.damp(turn,0,4,dt)
      body.rotation.y=turn
      const target=still?0:clamp(angle,-1.13,1.13)
      look=T.MathUtils.damp(look,target,4.5,dt)
      head.rotation.y=look+.049*Math.sin(a*.91)
      head.position.x=2.7*Math.sin(a*.84)
      head.rotation.x=.033*Math.sin(a*1.41)+(writing?.38:0)+.05*stress*Math.sin(a*2.2)+alarm*.14
      head.rotation.z=.019*Math.sin(a*.75)
      const breath=Math.sin(a*(id==='gu'?1.1:1.84))
      head.position.y=1075+breath*2.4
      for(const layer of layers){layer.position.y=breath*2.5;layer.rotation.z=-.003*Math.sin(a*.84)}
      for(const {arm,palm,sign,bend} of arms){
        if(!arm.parent.visible)continue
        const raise=sign===-1?display:0
        const alarmed=alarm*(id==='gu'?.15:1)
        arm.rotation.x=palm.rotation.x=-.029*Math.sin(a*1.62+sign)-.015*stress*Math.sin(a*6.8)-(writing&&sign===-1?.67:0)-alarmed*.22-raise*.54
        arm.rotation.z=palm.rotation.z=sign*(.017+.015*Math.sin(a*.96)+.013*stress+alarmed*.42)
        bend(.055+.036*Math.sin(a*1.04+sign)+alarmed*1.99+raise*1.65)
        for(const [k,finger] of palm.children.entries())finger.rotation.z=.006*Math.sin(a*2.8+k*.78)*sign
      }
      if(phone){
        phone.visible=!shirt||display>.04
        phone.position.set(-77-display*77,806+display*217,93+display*225)
        phone.rotation.set(-.1+display*.36,.18,-.14)
      }
      const phase=a-nextBlink
      if(phase>.22)nextBlink=a+(id==='gu'?9:2.4)+Math.random()*2
      const blink=phase>0 && phase<.22?Math.sin(phase*Math.PI/.22):0
      mat.uniforms.anim.value.set(blink,0,clamp((target-look)*3,-1.3,1.3)+Math.sin(a*1.6)*.39)
    },
    dispose(){head.traverse(o=>{if(o.isLineSegments){o.geometry.dispose();o.material.dispose()}});parts.forEach(p=>{p.geometry.dispose();p.material.dispose()})},
  }
}
// Irregular wet flyaways, temple wisps and the crown catch the porch light.
function hairline(head,male){
  const vertices=[],colors=[]
  let seed=72
  const rand=()=>{seed=16807*seed%2147483647;return seed/2147483647}
  function strand(curve,strength){
    const g=new T.CatmullRomCurve3(curve.map(p=>new T.Vector3(...p)))
    const color=new T.Color(strength)
    const path=g.getPoints(18)
    for(let i=1;i<path.length;i++){
      vertices.push(...path[i-1].toArray(),...path[i].toArray())
      colors.push(...color.toArray(),...color.toArray())
    }
  }
  for(let j=0;j<175;j++){
    const side=j%2?1:-1
    const offset=rand()*13-6
    const color=rand()>.91?(side<0?0x344252:0x6e462e):rand()>.5?0x1b1717:0x100e0d
    const z=rand()*64-24
    const thick=1+rand()*.061-z*z*.000078
    const points=[]
    const phase=rand()*2
    for(let i=0;i<9;i++){
      const angle=(-.14+i*.211+phase*.03)
      const x=(male?74:71)*Math.sin(angle)*thick+Math.sin(i*2.9+phase)*1.4
      points.push([x*side,68+77*Math.cos(angle)*thick+offset*.8,z])
    }
    strand(points,color)
    if(j<38){
      const span=rand()*14
      const front=60-span
      strand([[side*18,132,36],[side*44,113,front],[side*(58+offset),84,front+1],[side*(58+span*.42+offset),44,front-11],[side*(51+span*.48+offset),18,front-8],[side*(38+offset),male?16:rand()*60-49,front-9]],color)
    }
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  head.add(new T.LineSegments(geo,new T.LineBasicMaterial({vertexColors:true,transparent:true,opacity:.77})))
}
