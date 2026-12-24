import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'

const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL||'chrome',headless:true})
try{
  const page=await browser.newPage()
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('response',r=>{if(r.status()>=400)errors.push(r.url())})
  await page.goto('http://127.0.0.1:'+(process.env.PORT||2050)+'/')
  await page.waitForSelector('body[data-view=title]')
  const samples=await page.evaluate(async()=>{
    const T=await import('/three/three.module.js')
    const {miniatureLeg,legClothes}=await import('/src/render/miniature-costume.js')
    const {batchParts}=await import('/src/render/sculpt.js')
    const {actorRig}=await import('/src/render/actor-rig.js')
    const {fitBoot,levelAnkle,standingFloor,standingHip,soleHeight}=await import('/src/render/footwear.js')
    const {human}=await import('/src/core/humans.js')
    const {wardrobe}=await import('/src/render/miniature-fabric.js')
    const ids=['zhou','dad','mom','gu']
    const outfits=await wardrobe(ids,true)
    const result=[]
    function footprint(mesh){
      const pos=mesh.geometry.attributes.position
      const low={heel:Infinity,arch:Infinity,ball:Infinity,tip:Infinity}
      let z=-Infinity,x,width=0
      for(let i=0;i<pos.count;i++){
        const v=new T.Vector3().fromBufferAttribute(pos,i)
        if(!Number.isFinite(v.lengthSq()))throw Error('non-finite sole')
        if(v.z>z){z=v.z;x=v.x}
        width=Math.max(width,Math.abs(v.x))
        const part=v.z<0?'heel':v.z>130?'tip':v.z>58&&v.z<95?'ball':v.z>22&&v.z<31?'arch':null
        if(part)low[part]=Math.min(low[part],v.y)
      }
      return {...low,x,z,width}
    }
    const close=actorRig(new T.Scene(),'gu')
    const closeFeet=close.limbs.map(l=>footprint(legClothes(l,outfits.gu,true,true)))
    close.pelvis.position.y=standingHip
    let fitted=0,drift=0
    for(const {thigh,shin,boot,sign} of close.limbs){
      const positions=boot.getObjectByName('outsole').geometry.attributes.position
      for(const studio of [false,true]){
        thigh.rotation.set(studio?(sign<0?-.17:.035):-.065,0,.048*sign)
        shin.rotation.x=studio?(sign<0?.195:.096):.134
        levelAnkle(thigh,shin,boot,sign*(studio&&sign<0?.22:.12))
        for(const length of [-1,0,1])for(const size of [-1,0,1])for(const width of [-1,0,1]){
          thigh.position.y=length*60
          thigh.scale.y=1+length*60/555
          boot.scale.set((1+.15*size)*(1+.14*width),(1+.045*size)/thigh.scale.y,1+.15*size)
          fitBoot(thigh,shin,boot,1+.12*width)
          close.root.updateMatrixWorld(true)
          drift=Math.max(drift,Math.abs(soleHeight(positions,boot.matrixWorld)-standingFloor))
          fitted++
        }
      }
      boot.traverse(o=>{
        if(o.isMesh&&!o.geometry.attributes.position.array.every(Number.isFinite))throw Error('invalid attached trim')
      })
    }
    for(const id of ids){
      const rig=actorRig(new T.Scene(),id)
      const plant=rig.limbs.map(l=>miniatureLeg(l,outfits[id]))
      batchParts(rig.root)
      const h=human(id,{},[]),p=h.person
      const soles=rig.limbs.map(l=>l.boot.getObjectByName('outsole'))
      const feet=soles.map(footprint)
      let frames=0,min=Infinity,max=-Infinity,peak=0
      const tick=()=>{
        h.tick(1/60)
        rig.update(p,1/60)
        if(!Number.isFinite(rig.spine.quaternion.lengthSq()))throw Error(id+' invalid upper body in gait')
        rig.pelvis.updateMatrix()
        plant.forEach((fn,i)=>fn(p.gait.legs[i].lift))
        rig.root.updateMatrixWorld(true)
        for(const [i,sole] of soles.entries()){
          const a=sole.geometry.attributes.position,m=sole.matrixWorld.elements
          let y=Infinity
          for(let j=0;j<a.count;j++)y=Math.min(y,m[1]*a.getX(j)+m[5]*a.getY(j)+m[9]*a.getZ(j)+m[13])
          min=Math.min(min,y)
          if(!p.gait.legs[i].lift)max=Math.max(max,y)
          peak=Math.max(peak,y)
        }
        frames++
      }
      tick()
      for(const dest of [[680,750],[1220,716]]){
        h.go(dest)
        for(let j=0;j<720&&p.walking;j++)tick()
        for(let j=0;j<60;j++)tick()
      }
      result.push({id,frames,min,max,peak,feet})
    }
    return {result,closeFeet,fitted,drift}
  })
  console.table(samples.result.map(({feet,...stats})=>stats))
  assert.ok(samples.drift<.001,'stationary foot vertical drift '+samples.drift)
  console.log(samples.fitted,'standing fits, largest floor offset',samples.drift)
  for(const pair of [samples.closeFeet,...samples.result.map(r=>r.feet)]){
    assert.ok(pair[0].x>4&&pair[1].x< -4,'toe bias must mirror')
    for(const f of pair){
      assert.ok(Math.abs(f.heel+108)<.1&&Math.abs(f.ball+108)<.1,JSON.stringify(f))
      assert.ok(f.arch>f.heel+3&&f.tip>f.ball+3&&f.z>130&&f.width<49,JSON.stringify(f))
    }
  }
  for(const r of samples.result){
    assert.ok(r.frames>200&&r.peak>30,r.id+' walk')
    assert.ok(r.min>-.15&&r.max<.15,r.id+' sole clearance')
  }
  assert.deepEqual(errors,[])
  console.log('PASS mirrored toes, heel, arch, outsole and planted/airborne contacts')
}finally{await browser.close()}
