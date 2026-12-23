import assert from 'node:assert/strict'
import {chromium} from 'playwright-core'
import {mkdir,writeFile} from 'node:fs/promises'
import {resolve} from 'node:path'

const out=resolve(process.env.INSPECTION_OUTPUT||'')
for(const path of [out,process.env.TEMP])assert.match(path??'',/^E:[/\\]/i)
const flags=process.argv.slice(2)
const prefix=flags.includes('before')?'before-':''
await mkdir(out,{recursive:true})
const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL||'chrome',headless:true})
try{
  const page=await browser.newPage()
  const faults=[]
  page.on('pageerror',err=>faults.push(err.message))
  page.on('console',msg=>{if(/造型资源未能装配|Shader Error|VALIDATE_STATUS|NaN/.test(msg.text()))faults.push(msg.text())})
  page.on('response',r=>{if(r.status()>=400)faults.push(r.url())})
  await page.goto('http://127.0.0.1:'+(process.env.PORT||2050)+'/art/interior.webp'+(flags.includes('olive')?'?figures=olive':''))
  await page.exposeFunction('capture',async(name,data)=>{
    assert.match(name,/^[\w-]+$/)
    await writeFile(out+'/'+prefix+name+'.jpg',Buffer.from(data.split(',')[1],'base64'))
  })
  const result=await page.evaluate(async flags=>{
    const {newHousehold}=await import('/src/core/household.js')
    const world=newHousehold(0,true)
    world.tick(.03)
    function frame(w,h){
      const c=document.createElement('canvas');c.width=w;c.height=h
      const ctx=c.getContext('2d');ctx.fillStyle='#2a3337';ctx.fillRect(0,0,w,h)
      return ctx
    }
    const save=(name,ctx)=>window.capture(name,ctx.canvas.toDataURL('image/jpeg',.96))
    const results={}
    if(flags.includes('geometry')){
      const T=await import('/three/three.module.js')
      const {inspectionPerson}=await import('/studio/game-cast.js')
      const {belongings}=await import('/src/core/search.js')
      for(const id of ['gu','dad','mom']){
        const p=world.people[id].person
        const snapshot=()=>JSON.stringify([p.effect,p.memory,p.phoneHand,p.profile])
        const initial=snapshot()
        const actor=await inspectionPerson(id,!flags.includes('olive'))
        if(actor.study!==id)throw Error('Unexpected fallback '+id)
        const check=results[id]={maps:actor.face.userData.skinSizes(),frames:0}
        if(!belongings(p.profile,'coat')?.remove)continue
        const coat=actor.hairFit.coat,spine=coat.parent
        const visible=()=>spine.children.filter(o=>o.visible&&o.userData.part==='coat')
        const target=new T.Vector3(),point=new T.Vector3()
        let peak=0,gap=0,drift=0
        for(const phoneHand of ['left','right']){
          const fixture={...p,phoneHand}
          const sign=phoneHand==='left'?-1:1
          const limb=actor.limbs.find(o=>o.sign===sign)
          let prev
          for(let frame=0;frame<=40;frame++){
            const u=frame/40
            let forward
            for(const removed of [false,true]){
              actor.pose(fixture,1,0,removed,removed?1-u:u,0)
              actor.root.updateMatrixWorld(true)
              check.frames++
              const [layer]=visible()
              if(visible().length!==1||(layer===coat)!==(u===0))throw Error('Missing or duplicate coat '+id)
              if(!u)continue
              const bag=layer.children.find(o=>o.userData.part==='pack')
              if(!!bag?.visible!==(id==='gu'))throw Error('Incorrect bag '+id)
              layer.traverseVisible(o=>{
                if(o.geometry&&!o.geometry.boundingSphere)o.geometry.computeBoundingSphere()
                if(o.geometry&&!Number.isFinite(o.geometry.boundingSphere.radius))throw Error('Invalid garment bounds '+id+' '+frame)
              })
              const cloth=layer.children.find(o=>o.geometry?.attributes.tailoring)
              const pos=cloth.geometry.attributes.position
              const verts=pos.array
              for(let i=0;i<verts.length;i++){
                if(!Number.isFinite(verts[i]))throw Error('Invalid cloth vertex')
                if(removed)drift=Math.max(drift,Math.abs(verts[i]-forward[i]))
                else if(prev)peak=Math.max(peak,Math.abs(verts[i]-prev[i]))
              }
              if(!removed)forward=verts.slice()
              if(u===1){
                target.set(-sign*19,-63,-3).applyMatrix4(limb.hand.matrixWorld)
                let nearest=Infinity
                for(let i=0;i<pos.count;i++){
                  point.fromBufferAttribute(pos,i).applyMatrix4(cloth.matrixWorld)
                  nearest=Math.min(nearest,point.distanceTo(target))
                }
                gap=Math.max(gap,nearest)
              }
            }
            prev=forward
          }
          actor.pose(fixture,2,0,false,0,0)
          if(visible().length!==1||visible()[0]!==coat)throw Error('Coat not restored')
        }
        Object.assign(check,{peak,gap,drift})
        if(drift>.001||peak>95||gap>38||snapshot()!==initial)throw Error(id+' '+JSON.stringify(check))
      }
    }
    if(flags.includes('lodge')){
      const {cast}=await import('/src/render/cast.js')
      const {makeGait}=await import('/src/core/gait.js')
      const actors=await cast(),card=frame(4*306,3*302)
      const full=frame(4*320,692)
      const start=world.all.map(p=>({...p,gait:makeGait(p,p.y)}))
      const feet=()=>JSON.stringify(start.map(p=>p.gait))
      const initialFeet=feet()
      actors.frame(start,1)
      if(feet()!==initialFeet)throw Error('First render changed gait')
      for(const p of world.all){
        p.daily=true;p.gait.seat=0;p.seat=p.seatContact=p.seatTask=null
        p.task='idle';p.gesture=null;p.active={duration:5,started:true}
        p.signal=null;p.transfer=null;p.sip=0;p.holding=false;p.x=p.y=0
      }
      let time=0
      for(const [r,angle] of [.03,.82,-1.55].entries()){
        for(let i=0;i<8;i++){
          time+=.08
          for(const p of world.all){
            p.heading=p.gaze=p.target=Math.PI/2+angle
            p.elapsed=time;p.phase=.22
          }
          actors.frame(world.all,3)
        }
        for(const [col,p] of world.all.entries()){
          card.save();card.translate(col*306,r*302)
          card.beginPath();card.rect(0,0,306,302);card.clip()
          card.translate(153,1053);actors.paint(card,p,1010);card.restore()
          if(r===1){
            full.save();full.translate(col*320+160,647);actors.paint(full,p,581);full.restore()
            const chest=full.getImageData(col*320+122,200,76,86).data
            let lit=0
            for(let i=0;i<chest.length;i+=4)if(chest[i]+chest[i+1]+chest[i+2]>92)lit++
            if(lit<640)throw Error('Unlit clothing on first frame '+p.id)
          }
        }
      }
      await save('daily',card);await save('bodies',full)
    }
    if(!flags.includes('close')&&!flags.includes('wear'))return results
    const {inspectionStage}=await import('/src/render/inspection-stage.js')
    const {belongings}=await import('/src/core/search.js')
    const render=frame(1040,584),stage=inspectionStage(render.canvas)
    const faces=frame(3*444,2*451)
    for(const [index,id] of ['gu','dad','mom'].entries()){
      const p=world.people[id].person
      const removable=belongings(p.profile,'coat')?.remove
      if(flags.includes('olive')&&id!=='gu')continue
      if(flags.includes('guest')&&id!=='gu')continue
      await stage.show(id,false,undefined,{subjectHeight:p.height,height:225,hand:p.phoneHand})
      const angle=(yaw,zoom,vertical)=>{
        stage.lens.cut()
        stage.lens.zoom(zoom/stage.lens.frame().scale,836,470)
        stage.lens.rotate((yaw-stage.lens.frame().yaw)/.005,0)
        stage.lens.pan(0,vertical)
      }
      stage.paint(p,0,0,false,0)
      if(flags.includes('close'))for(const [row,yaw] of [.08,-.99].entries()){
        angle(yaw,1.56,id==='gu'?190:62)
        stage.paint(p,1,0,false,0)
        faces.drawImage(render.canvas,240,0,560,566,index*444,row*451,444,451)
      }
      if(!flags.includes('wear')||!removable)continue
      const series=[0,.08,.17,.26,.35,.44,.52,.6,.68,.76,.85,1]
      const trace=frame(6*244,4*310)
      for(const [view,yaw] of [.24,-2.18].entries()){
        angle(yaw,.48,26)
        for(const [j,u] of series.entries()){
          stage.paint(p,.3+1.36*u,0,false,u)
          trace.drawImage(render.canvas,301,0,438,560,(j%6)*244,(view*2+Math.floor(j/6))*310,244,310)
        }
      }
      await save((flags.includes('olive')?'olive-':'')+'shift-'+id,trace)
    }
    if(flags.includes('close'))await save('near',faces)
    return results
  },flags)
  assert.deepEqual(faults,[])
  console.log('Captured',flags,result)
}finally{await browser.close()}
