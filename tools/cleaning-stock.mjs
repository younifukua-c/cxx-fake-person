// Authoring only. Read actual instanced corn, yarn, rail and shaft transforms.
// Do not import the browser scene or any JS into the packaged game.
import {registerHooks} from 'node:module'
import {writeFileSync} from 'node:fs'
import {Group, Matrix4, Vector3, Color} from 'three'

const hooks=registerHooks({resolve:(id,ctx,next)=>next(id==='/three/three.module.js'?'three':id,ctx)})
const {cleaningTools}=await import('../src/render/housekeeping-tools.js')
hooks.deregister()
const room=new Group()
cleaningTools(room)
const names={'Cleaning stand':'Stand','Household broom':'Broom','Household mop':'Mop'}
const pieces={}
for(const part of room.children){
  const key=names[part.name]
  if(!key||pieces[key])throw Error('Inspect changed cleaning tool '+part.name)
  part.position.set(0,0,0)
  part.rotation.set(0,0,0)
  part.updateMatrixWorld(true)
  const rods=pieces[key]=[]
  part.traverse(mesh=>{
    if(!mesh.isInstancedMesh)return
    const mat=new Matrix4(),color=new Color()
    if(mesh.geometry.type!=='CylinderGeometry')throw Error('Tool profile changed')
    const local=y=>{
      const p=new Vector3(0,y,0).applyMatrix4(mat)
      return key==='Stand'?[p.z,p.x,p.y]:[p.x,-p.z,p.y]
    }
    for(let i=0;i<mesh.count;i++){
      mesh.getMatrixAt(i,mat)
      mesh.getColorAt(i,color)
      mat.premultiply(mesh.matrixWorld)
      const size=new Vector3().setFromMatrixScale(mat)
      if(Math.abs(size.z-size.x)>.001||size.y<=0)throw Error('Non-round stock')
      rods.push([local(-.5),local(.5),size.x,color.getHexString()])
    }
  })
}
if(pieces.Stand?.length!==13||pieces.Broom?.length!==74||pieces.Mop?.length!==97)
  throw Error('Re-measure tool supports')
writeFileSync(process.argv[2],JSON.stringify(pieces))
