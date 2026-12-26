import * as T from '/three/three.module.js'
import {form,oval} from './sculpt.js'

// Keep the original hand and finger joints so motion and the existing
// anatomy effect stay in charge. The close-up meshes belong to this view.
function handSkin(id,tone,palm=false){
  const color=tone??{dad:0xc99071,gu:0x825748,mom:0xd59778,zhou:0xbc8261}[id]??0xbc8261
  const skin=new T.MeshStandardMaterial({color,roughness:id==='gu'?.53:.64})
  skin.onBeforeCompile=shader=>{
    shader.uniforms.weathering={value:id==='dad'?.88:id==='mom'?.46:.72}
    shader.uniforms.palmSurface={value:palm}
    shader.vertexShader='varying vec3 handPos;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nhandPos=position;')
    shader.fragmentShader='varying vec3 handPos; uniform float weathering; uniform bool palmSurface;\n'+shader.fragmentShader
      .replace('#include <color_fragment>',`
        #include <color_fragment>
        vec3 q=handPos;
        float t=-q.y+.39*sin(q.z*1.3)+.72*sin(q.x*.7);
        float pore=fract(156.17*sin(dot(floor(q*2.),vec3(5.97,13.44,27.66))))-.5;
        float detail=1.-smoothstep(.18,1.5,length(fwidth(q)));
        diffuseColor.rgb*=1.-weathering*.15*pore*detail;
        if(palmSurface){
          float mottling=sin(q.y*.21+sin(q.x*.45))*cos(q.z*.33+sin(q.y*.41));
          diffuseColor.rgb*=vec3(1.,.99,.98)+vec3(.012,.023,.026)*mottling;
        }else{
          float crease=exp(-pow(abs(t-13.),2.)*.46)+exp(-pow(abs(t-26.),2.)*.21);
          float fold=sin(t*6.+.46*sin(t*11.))*.13*detail+.15;
          diffuseColor.rgb*=1.-weathering*(.145+crease*fold);
          diffuseColor.rgb*=.81+.19*smoothstep(-9.,19.,t);
          diffuseColor.rgb*=mix(vec3(1.),vec3(.94,.75,.69),smoothstep(26.,43.,t));
        }
      `)
  }
  return skin
}

// Shape only the back of the hand. The pads and the joints are shared with
// the handle solver and must stay at the same local coordinates.
function shapeWrist(palm,sign,fingers){
  const geo=palm.geometry,p=geo.attributes.position
  const color=new T.BufferAttribute(new Float32Array(p.count*3),3)
  const bell=(delta,width)=>Math.exp(-((delta/width)**2))
  for(let i=0;i<p.count;i++){
    const x=p.getX(i)*sign,y=p.getY(i),z=p.getZ(i)
    const back=T.MathUtils.smoothstep(x,0,11),fan=.48+.52*T.MathUtils.smoothstep(-y,0,45)
    let ridge=0
    for(const finger of fingers)ridge+=bell(z-finger.position.z*fan,3.5)
    const knuckle=back*bell(y+44,8)*ridge
    const tendon=back*bell(y+24,19)*ridge
    const wrist=back*(bell(z+16,6)*bell(y-7,8)+.65*bell(z-15,7)*bell(y-14,9))
    p.setX(i,sign*(x+1.75*knuckle+.84*tendon+1.55*wrist))
    const edge=T.MathUtils.smoothstep(y,117,152)
    const light=.82+.084*tendon+.045*wrist-.27*edge
    const warm=.11*knuckle+.045*T.MathUtils.smoothstep(-y,20,49)
    color.setXYZ(i,light,light*(1-warm),light*(1-warm*1.18))
  }
  geo.setAttribute('color',color)
  geo.computeVertexNormals()
  // The distal crease shader stays on the fingers, clear of the wrist.
  palm.material.vertexColors=true
}

// Bend the finger rings around the leather loop. The nail follows the
// distal phalanx. Keep the rest shape intact for the phone and idle poses.
function gripShape(finger,mesh,nail,rows,sign,length,width){
  const geo=mesh.geometry,live=geo.attributes.position,p=live.clone()
  const rest=live.array.slice(),segments=p.count/rows.length
  const gap=56+finger.position.y
  const angle=t=>t*(2.6+length*.01)-Math.atan2(gap,18)
  const radius=t=>14+Math.pow(1-t,3)*(Math.hypot(18,gap)-14)
  for(let j=0;j<rows.length;j++){
    const [y,,,,x]=rows[j],t=Math.max(0,-y/length)
    const a=angle(t),start=j*segments
    for(let i=start;i<start+segments;i++){
      const r=radius(t)+sign*(p.getX(i)-x)
      const k=T.MathUtils.smoothstep(t,0,.23)
      p.setX(i,T.MathUtils.lerp(p.getX(i),sign*(r*Math.cos(a)-18),k))
      p.setY(i,T.MathUtils.lerp(y,-gap-r*Math.sin(a),k))
    }
  }
  const open=nail.position.clone(),tilt=nail.rotation.z
  const a=angle(.84),r=radius(.84)+width*.92
  const closed=new T.Vector3(sign*(r*Math.cos(a)-18),-gap-r*Math.sin(a),0)
  let last=0
  finger.userData.curlHandle=amount=>{
    if(amount===last)return
    last=amount
    for(let i=0;i<rest.length;i++)live.array[i]=T.MathUtils.lerp(rest[i],p.array[i],amount)
    live.needsUpdate=true
    geo.computeVertexNormals()
    geo.computeBoundingSphere()
    nail.position.lerpVectors(open,closed,amount)
    nail.rotation.z=T.MathUtils.lerp(tilt,-sign*a,amount)
  }
}

export function detailHand({sign:s,hand,fingers,thumb},id,wrist=[[17,18,22],[27,19,23],[34,19,23]],tone){
  const skin=handSkin(id,tone)
  const nail=new T.MeshStandardMaterial({color:id==='gu'?0xb58371:0xd9a18b,roughness:.37})
  for(const o of [...hand.children])if(o.isMesh)hand.remove(o)
  const palm=form(hand,handSkin(id,tone,true),[[-55,6,23],[-52,10,27],[-45,13,29],[-38,14,29],
    [-29,14,28],[-19,15,25],[-12,16,22],[-7,16,21],[-4,17,21],
    [1,16,20],[7,17,21],...wrist],.019,48)
  for(const [i,finger] of fingers.entries()){
    finger.clear()
    const length=[49,54,51,41,37][i],w=[6.7,6.95,6.65,5.8,5.55][i]
    const row=(t,r,dx)=>[-length*t,r*w,r*w*.94,0,-s*dx]
    const rows=[row(1,.26,13),row(.975,.62,12.2),row(.93,.86,11.2),row(.85,.98,9),
      row(.74,.9,6.8),row(.7,.96,6.1),row(.64,.92,5),row(.56,.97,3.8),row(.5,1.08,3.1),
      row(.44,1.05,2.2),row(.33,.99,1.1),row(.22,1.03,.52),row(.08,1.09,0),
      row(.01,1.25,0),row(-.22,1.38,0)]
    const mesh=form(finger,skin,rows,.014,20)
    const plate=oval(finger,nail,-s*(9.1-w*.91),-length*.84,0,.94,length*.112,w*.62)
    plate.rotation.z=-s*.45
    gripShape(finger,mesh,plate,rows,s,length,w)
  }
  if(thumb){
    thumb.clear()
    thumb.position.set(-s*6,-16,17)
    thumb.rotation.set(-.54,-s*.35,-s*.31)
    form(thumb,skin,[[-48,2],[-47,5],[-44,7.3],[-38,8.3],[-33,8.15],[-29,8.6],
      [-26,9],[-23,9.1],[-17,10],[-9,12],[0,13],[8,7]],.012,22)
    oval(thumb,nail,0,-39,7.4,5.3,6.7,1.15)
  }
  shapeWrist(palm,s,fingers)
}
