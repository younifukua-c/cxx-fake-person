// Bake one daily action from the live motor, hand IK and dressed character.
// The origin is the first planted position in manor units. No save or editor is touched.
import {chromium} from 'playwright-core'
import {mkdir,writeFile} from 'node:fs/promises'
import {join} from 'node:path'
import assert from 'node:assert/strict'

const out=process.env.UE_PINEVEIL_OUTPUT||'E:/temp/Pineveil/ManorLight/Unreal'
const table=process.argv.includes('--table')
const name=table?'Table':'Father'
await mkdir(out,{recursive:true})
const browser=await chromium.launch({headless:true,channel:process.env.CHROME_CHANNEL||'chrome'})
try{
  const page=await browser.newPage()
  if(table)await page.route('**/ue-table.mjs',r=>r.fulfill({path:'tools/ue-table.mjs',contentType:'text/javascript'}))
  const url='http://127.0.0.1:'+(process.env.PORT||2050)+'/father-take'
  await page.route(url,r=>r.fulfill({body:'<!doctype html><script type="importmap">{"imports":{"three":"/three/three.module.js"}}</script>',contentType:'text/html'}))
  for(const path of ['exporters/GLTFExporter.js','utils/BufferGeometryUtils.js']){
    await page.route('**/'+path,r=>r.fulfill({path:'node_modules/three/examples/jsm/'+path,contentType:'text/javascript'}))
  }
  page.on('console',m=>{if(m.type()!=='debug')console.log(m.text().slice(0,260))})
  await page.goto(url)
  const chunks=[]
  await page.exposeFunction('append',s=>{chunks.push(Buffer.from(s,'base64'))})
  await page.exposeFunction('snapshot',(frame,s)=>writeFile(join(out,name+'_'+frame+'.png'),Buffer.from(s.split(',')[1],'base64')))
  const take=await page.evaluate(async table=>{
    const T=await import('/three/three.module.js')
    const {GLTFExporter}=await import('/exporters/GLTFExporter.js')
    const {mergeGeometries}=await import('/utils/BufferGeometryUtils.js')
    const {human}=await import('/src/core/humans.js')
    const {feet}=await import('/src/core/room.js')
    const {actorScale,depth,smooth}=await import('/src/core/gait.js')
    const {cast}=await import('/src/render/cast.js')
    const company=await cast()
    const move=table?await import('/ue-table.mjs'):null
    const start=move?.start||[1030,708],end=move?.end||[851,740],fps=30,duration=move?.duration||6,unit=.008
    const performer=human('dad',{traits:[],start,heading:move?.heading??2.77},[])
    const p=performer.person,scale=actorScale(p)*unit
    const cup={id:'mug',holder:p.id,place:'hand',ml:200}
    Object.assign(p,{zone:'hall',daily:true,cupId:cup.id})
    const stage=new T.Scene(),origin=new T.Bone(),carrier=new T.Bone()
    origin.name='Root';carrier.name='Motion'
    stage.add(origin);origin.add(carrier)
    const channels=new Map(),bones=[origin,carrier],groups=new Map()
    const materials=[],batches=new Map()
    let arrival,mesh
    const arms=['UpperArm','Elbow','Hand','Index','Middle','Ring','Little','Thumb','Sleeve']
    const legs=['Thigh','Shin','Ankle','Boot','Laces']
    const bilateral=names=>['R','L'].flatMap(side=>names.map(n=>n+'_'+side))
    const mask=['Body','Hips','Chest','Head','Face',...bilateral(arms),
      'Jacket','EnamelCup',...bilateral(legs)]
    function bind(node,rig){
      if(node===rig)return carrier
      if(groups.has(node))return groups.get(node)
      const parent=bind(node.parent,rig)
      const bone=new T.Bone()
      bone.name=mask[bones.length-2]||('Part_'+bones.length)
      bones.push(bone)
      parent.add(bone);groups.set(node,bone)
      return bone
    }
    function pose(){
      carrier.position.set((p.x-start[0])*unit,0,(feet(p)-start[1])*unit/depth).divideScalar(move?.size??1)
      for(const [src,bone] of groups){
        bone.position.copy(src.position).multiplyScalar(scale)
        bone.quaternion.copy(src.quaternion)
        bone.scale.copy(src.scale)
      }
      origin.updateMatrixWorld(true)
    }
    function iris(tint){
      // The original fragment shader uses eye-local millimetres. Preserve
      // that optical scale in glTF, where the shader itself is unavailable.
      const n=128,pixels=new Uint8Array(n*n*4)
      for(let j=0;j<n;j++)for(let i=0;i<n;i++){
        const x=32*(i/n-.5),y=32*(.5-j/n),radius=Math.hypot(x,y)
        const c=new T.Color(.003,.002,.001).lerp(tint,smooth(1.8,3.25,radius))
        c.lerp(new T.Color(.35,.29,.24),smooth(5.3,6.5,radius))
        c.multiplyScalar(1-.78*smooth(-1.8,3.5,y+x*x*.026))
        c.addScalar(.61*Math.exp(-3*((x-.5)**2+(y-1.1)**2)))
        c.convertLinearToSRGB()
        pixels.set([255*c.r,255*c.g,255*c.b,255],(j*n+i)*4)
      }
      const tex=new T.DataTexture(pixels,n,n)
      tex.colorSpace=T.SRGBColorSpace;tex.needsUpdate=true
      return tex
    }
    function cloth(m){
      const mat=new T.MeshStandardMaterial({
        color:m.color?.clone()||m.uniforms?.iris?.value||0x473c30,
        side:T.DoubleSide,roughness:m.roughness??.74,metalness:m.metalness||0,
        map:m.map||null,alphaTest:m.alphaTest||0,vertexColors:!!m.vertexColors
      })
      if(m.isMeshBasicMaterial&&m.vertexColors)mat.color.setHex(0xb2a393)
      if(m.uniforms?.iris){
        mat.map=iris(m.uniforms.iris.value)
        mat.color.setHex(0xffffff)
      }
      mat.name='DadSurface'+materials.length
      materials.push(mat)
      return mat
    }
    // Every rigid piece uses the same bind transform as its source assembly.
    // Convert translations to metres once, without scaling the skeleton hierarchy.
    function triangles(g,mirrored){
      const points=g.attributes.position
      const a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3()
      const faces=[]
      for(let i=0;i<g.index.count;i+=3){
        const x=g.index.getX(i),y=g.index.getX(i+1),z=g.index.getX(i+2)
        a.fromBufferAttribute(points,x);b.fromBufferAttribute(points,y);c.fromBufferAttribute(points,z)
        // The poles of a lathed cup and a closed shoe last can have distinct
        // UVs at the same point. Skip triangles that collapse on import.
        if(Math.min(a.distanceToSquared(b),b.distanceToSquared(c),c.distanceToSquared(a))<1e-12)continue
        faces.push(mirrored?y:x,mirrored?x:y,z)
      }
      g.setIndex(faces)
    }
    function build(rig){
      rig.traverseVisible(o=>{
        if(!o.isMesh||o.material.opacity<.15||o.material.visible===false)return
        const bone=bind(o.parent,rig)
        const attr=o.geometry.attributes
        const g=new T.BufferGeometry(),n=attr.position.count
        g.setAttribute('position',attr.position.clone())
        if(attr.normal)g.setAttribute('normal',attr.normal.clone())
        if(o.geometry.index)g.setIndex(o.geometry.index.clone())
        else g.setIndex(Array.from({length:n},(_,i)=>i))
        if(!attr.normal)g.computeVertexNormals()
        const uv=attr.uv?.clone()||new T.Float32BufferAttribute(new Float32Array(n*2),2)
        if(attr.optical){
          for(let k=0;k<n;k++)uv.setXY(k,.5+attr.optical.getX(k)/32,.5-attr.optical.getY(k)/32)
        }
        g.setAttribute('uv',uv)
        const colours=new Float32Array(n*3).fill(1)
        if(attr.color)for(let j=0;j<n;j++){
          colours.set([attr.color.getX(j),attr.color.getY(j),attr.color.getZ(j)],j*3)
        }
        g.setAttribute('color',new T.BufferAttribute(colours,3))
        const matrix=new T.Matrix4().makeScale(scale,scale,scale).multiply(o.matrixWorld)
        g.applyMatrix4(matrix)
        triangles(g,matrix.determinant()<0)
        const joints=new Uint16Array(n*4),weights=new Float32Array(n*4)
        for(let j=0;j<n;j++){joints[j*4]=bones.indexOf(bone);weights[j*4]=1}
        g.setAttribute('skinIndex',new T.BufferAttribute(joints,4))
        g.setAttribute('skinWeight',new T.BufferAttribute(weights,4))
        if(!batches.has(o.material)){
          cloth(o.material)
          batches.set(o.material,[])
        }
        batches.get(o.material).push(g)
      })
      pose()
      const geometry=mergeGeometries([...batches.values()].map(batch=>mergeGeometries(batch)),true)
      mesh=new T.SkinnedMesh(geometry,materials)
      mesh.name='HouseholdFather'
      stage.add(mesh)
      // The geometry above is in rig-local space. A corrected starting foot
      // position belongs in the animation only, never in the inverse bind.
      if(table){
        carrier.position.set(0,0,0)
        origin.updateMatrixWorld(true)
      }
      mesh.bind(new T.Skeleton(bones))
      for(const b of bones.slice(1))channels.set(b,{r:[],t:[]})
    }
    function record(){
      for(const [bone,{r,t}] of channels){
        const q=bone.quaternion.clone()
        if(r.length&&q.dot(new T.Quaternion().fromArray(r,r.length-4))<0)q.set(-q.x,-q.y,-q.z,-q.w)
        r.push(...q.toArray());t.push(...bone.position.toArray())
      }
    }
    const times=[]
    const draw=new T.Scene(),camera=new T.PerspectiveCamera(39,1,.01,30)
    draw.add(new T.HemisphereLight(0xfff4ec,0x887759,1.65))
    const key=new T.DirectionalLight(0xffe4b0,2.3)
    key.position.set(1,3,4);draw.add(key)
    draw.background=new T.Color(0x252732)
    for(let i=0;i<=duration*fps;i++){
      const s=i/fps
      if(i===7)performer.go(end,()=>{arrival=p.elapsed})
      for(let j=0;j<3;j++)performer.tick(1/(fps*3))
      if(arrival!=null)p.target=move?.turn??(2.77-1.61*smooth(0,.81,p.elapsed-arrival))
      const sip=(s-(move?.drinkAt??2.8))/2.68
      p.cupMotion=sip>=0&&sip<=1?'drink':null
      p.cupProgress=Math.max(0,Math.min(sip,1))
      if(!i&&table)company.world([p],[cup],(renderer,[rig])=>{
        rig.removeFromParent()
        rig.updateMatrixWorld(true)
        build(rig)
      })
      company.world([p],!move||move.holding(s)?[cup]:[],(renderer,[rig])=>{
        rig.removeFromParent()
        rig.updateMatrixWorld(true)
        if(move)move.adjust(groups,p,s,scale/unit)
        if(!i&&!table)build(rig)
        else pose()
        record()
        if((move?.shots||[0,32,118,132,180]).includes(i)){
          draw.add(mesh)
          camera.position.set(carrier.position.x+1.25,1.41,carrier.position.z+3.47)
          camera.lookAt(carrier.position.x,1,carrier.position.z)
          renderer.setSize(640,640,false)
          renderer.render(draw,camera)
          window.snapshot(i,renderer.domElement.toDataURL())
          stage.add(mesh)
        }
      })
      times.push(s)
    }
    const tracks=[]
    for(const [b,{r,t}] of channels){
      if(!r.every(Number.isFinite)||!t.every(Number.isFinite))throw Error('Bad transform '+b.name)
      tracks.push(new T.QuaternionKeyframeTrack(b.name+'.quaternion',times,r))
      tracks.push(new T.VectorKeyframeTrack(b.name+'.position',times,t))
    }
    if(!arrival||arrival>2||Math.hypot(p.x-end[0],p.y-end[1])>.1)throw Error('Path incomplete')
    const clip=new T.AnimationClip(table?'WalkTakeSipReturn':'WalkAndDrink',duration,tracks)
    if(!clip.validate())throw Error('Invalid clip')
    mesh.skeleton.pose()
    stage.updateMatrixWorld(true)
    const result=await new GLTFExporter().parseAsync(stage,{binary:true,animations:[clip],maxTextureSize:2048})
    const bytes=new Uint8Array(result)
    for(let i=0;i<bytes.length;i+=1048576){
      let chunk=''
      for(let j=i;j<Math.min(bytes.length,i+1048576);j+=16384)chunk+=String.fromCharCode(...bytes.subarray(j,j+16384))
      await window.append(btoa(chunk))
    }
    return {start:[start[0]*unit*100,start[1]*unit*100/depth,0],end:[end[0]*unit*100,end[1]*unit*100/depth,0],
      fps,duration,arrival,frames:times.length,bones:bones.length,vertices:mesh.geometry.attributes.position.count,
      ...move?.results()}
  },table)
  const glb=Buffer.concat(chunks)
  assert.equal(glb.readUInt32LE(8),glb.length)
  const json=JSON.parse(glb.subarray(20,20+glb.readUInt32LE(12)))
  assert.equal(json.skins[0].joints.length,take.bones)
  assert.equal(json.animations[0].channels.length,2*(take.bones-1))
  assert(json.meshes[0].primitives.every(p=>p.attributes.JOINTS_0!=null&&p.attributes.WEIGHTS_0!=null))
  await writeFile(join(out,name+'.glb'),glb)
  await writeFile(join(out,name+'.json'),JSON.stringify(take,null,2))
  console.log('PINEVEIL '+name,take,glb.length)
}finally{await browser.close()}
