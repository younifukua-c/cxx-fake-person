// Look for framing candidates on the real draw list. This is a low resolution
// survey only. A candidate still needs a normal, unmodified native capture.
import {W,H} from '../src/render/lens.js'
import {yardOrigin} from '../src/core/property-space.js'

function sample({x,y,targets,width,height,origin,W,H}){
  const {renderer,scene,camera,visibleSet,T}=window.detailProbe
  const list=renderer.renderLists.get(scene,0)
  const candidate=new Set(targets),points=new Map()
  const xy=new T.Vector3(),matrix=new T.Matrix4(),at=new T.Matrix4()
  const dir=new T.Vector3().setFromMatrixColumn(camera.matrixWorld,1)
  for(const {object,material} of [...list.opaque,...list.transparent]){
    const key=material.map?.name?.split('/').pop().replace('-diff.webp','')
    if(!candidate.has(key))continue
    if(!points.has(key))points.set(key,[])
    const bucket=points.get(key),g=object.geometry
    const positions=g.attributes.position
    const count=object.count??1
    if(!g.boundingSphere)g.computeBoundingSphere()
    for(let j=0;j<count;j+=Math.ceil(count/16)){
      if(object.isInstancedMesh){
        object.getMatrixAt(j,at)
        matrix.multiplyMatrices(object.matrixWorld,at)
      }else matrix.copy(object.matrixWorld)
      if(key==='white-pine'){
        xy.setFromMatrixPosition(matrix)
        const u=Math.round(xy.x-origin[0]),v=Math.round(-dir.dot(xy)-origin[1])
        if(Math.abs(u-x)<width*.45&&Math.abs(v-y)<height*.58)
          bucket.push([u,v-30],[u,v-80],[u,v-140])
      }
      for(let i=-1;i<12;i++){
        if(i<0)xy.copy(g.boundingSphere.center)
        else xy.fromBufferAttribute(positions,Math.floor((i+.5)*positions.count/12))
        xy.applyMatrix4(matrix)
        const sx=Math.round(xy.x-origin[0]),sy=Math.round(-dir.dot(xy)-origin[1])
        if(Math.abs(sx-x)>width*.45||Math.abs(sy-y)>height*.45)continue
        if(bucket.every(([u,v])=>Math.hypot(sx-u,sy-v)>12))bucket.push([sx,sy])
      }
    }
  }
  const clone=camera.clone(),result={}
  for(const [k,options] of points){
    for(const [u,v] of [[x,y],...options.slice(0,28)]){
      const cx=(camera.right+camera.left)*.5+u-x,cy=(camera.top+camera.bottom)*.5-v+y
      Object.assign(clone,{left:cx-W/10,right:cx+W/10,top:cy+H/10,bottom:cy-H/10})
      clone.updateProjectionMatrix()
      const {chosen}=visibleSet(renderer,scene,clone)
      if(!result[k])result[k]={near:[],other:{}}
      const {near,other}=result[k]
      if(chosen===k)near.push([u,v])
      else if((other[chosen]??=[]).length<4)other[chosen].push([u,v])
      if(near.length>=3)break
    }
  }
  return result
}

export async function surveyDetail(p,report){
  const spots=[
    [-1140,120,['tile','white-pine','duff']],[-374,157,['rug']],
    [245,721,['soil','bark','thatch','rocks','scree']],[-200,870,['orchard-bark-brown','pome-pear']],
    [204,866,['orchard-bark-sakura']],[-1488,21,['white-pine','duff']],[-1820,380,['white-pine']],
    [2850,-230,['white-pine']],[4540,1120,['white-pine']],
    [12650,81,['duff','white-pine']],[770,760,['duff','road']],
    [-186,1030,['orchard-bark-brown','pome-pear']],[310,827,['soil','orchard-bark-sakura']]
  ]
  report.survey=[]
  for(const [x,y,targets] of spots){
    await p.evaluate(([x,y,w,h])=>{
      const {room}=farm
      room.homestead()
      room.zoom(1.34/room.frame().scale,0,0)
      const f=room.frame().yard
      room.pan(w/2-f.x-x*f.scale,h/2-f.y-y*f.scale)
      window.studying=true
      window.detailProbe=null
    },[x,y,W,H])
    await p.waitForFunction(()=>window.detailProbe)
    await p.waitForTimeout(560)
    const result=await p.evaluate(sample,{x,y,targets,width:W/1.34,height:H/1.34,origin:yardOrigin,W,H})
    report.survey.push({x,y,result})
    console.log(x,y,JSON.stringify(result))
  }
}
