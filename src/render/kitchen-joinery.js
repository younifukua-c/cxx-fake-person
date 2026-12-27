import {MeshPhongMaterial} from '/three/three.module.js'
import {finishSurface} from './estate-surfaces.js'
import {counterLift} from '../core/kitchen-layout.js'
import {spiceRack} from '../core/spice-layout.js'
import {group} from './estate-craft.js'

const walnut=0x66361e,oak=0xaa693c,edge=0xc08952,bronze=0x866342
const shadow=0x2d2119,ivory=0xf0e5ca,olive=0x69725b
const sides=[-1,1]

// Cut adjacent worktop slabs from one piece of limestone. The stamp is in
// the counter frame so the mineral grain continues over the rolled edge.
function honedStone(material,run){
  run.updateWorldMatrix(true,false)
  const toWorktop=run.matrixWorld.clone().invert()
  material.name='Kitchen • honed limestone'
  material.onBeforeCompile=shader=>{
    shader.uniforms.toWorktop={value:toWorktop}
    shader.vertexShader='uniform mat4 toWorktop; varying vec3 slab;\n'+shader.vertexShader
      .replace('#include <begin_vertex>',`
        #include <begin_vertex>
        vec4 pSlab=vec4(position,1.);
        #ifdef USE_INSTANCING
          pSlab=instanceMatrix*pSlab;
        #endif
        slab=(toWorktop*modelMatrix*pSlab).xyz;
      `)
    shader.fragmentShader='varying vec3 slab;\n'+shader.fragmentShader
      .replace('#include <map_fragment>',`
        vec2 p=slab.xz;
        vec2 uvStone=vec2(p.x+.5*slab.y,p.y+.76*slab.y)/154.;
        vec3 lime=texture2D(map,uvStone).rgb;
        float band=texture2D(roughnessMap,uvStone*vec2(.48,1.37)).g;
        float fleck=texture2D(roughnessMap,uvStone*4.1).g;
        float seam=abs(fract(dot(uvStone,vec2(.71,1.36))+.62*band+.075*fleck)-.5);
        float vein=1.-smoothstep(.002,.022+fwidth(seam),seam);
        diffuseColor.rgb*=lime*mix(vec3(.88,.83,.77),vec3(1.05),band);
        diffuseColor.rgb*=1.-.16*vein-.07*fleck;
        // Occluded skylight at the wall return, shelf feet and cooker seam.
        float wall=smoothstep(-90.,-56.,p.y);
        vec2 rackBase=vec2(${spiceRack.x},${spiceRack.z});
        float shelf=length(max(abs(p-rackBase)-vec2(${spiceRack.width/2+1.5},${spiceRack.depth/2}),0.));
        float cooker=length(max(abs(p)-vec2(41.,30.),0.));
        float ao=(.62+.38*wall)*(.46+.54*smoothstep(0.,14.,shelf))*(.61+.39*smoothstep(0.,6.,cooker));
        diffuseColor.rgb*=ao;
      `)
  }
}

export function kitchenFinishes(a,run){
  const worktop=a.surfaces.worktop=finishSurface('glaze')
  worktop.normalScale.setScalar(.16)
  worktop.roughness=.55
  honedStone(worktop,run)
  const tin=a.surfaces.burnished=finishSurface('brass')
  tin.roughness=.62
  tin.metalness=.37
  a.surfaces.ovenGlass=new MeshPhongMaterial({
    color:0x40392d,transparent:true,opacity:.53,specular:0x8f908d,depthWrite:false
  })
}

// A deep-set field surrounded by a narrow quirk, rails and stiles.
function door(a,p,x,y,z,w,h,side,upperDoor=false){
  const {beam,rod,oval,rounded}=a
  const rim=Math.min(4.6,w*.14)
  beam(p,'wood',walnut,x,y,z-1,w,h,3)
  rounded(p,'wood',edge,x,y,z+.55,w-rim*2-1,h-rim*2-1,2,1)
  for(const s of sides){
    beam(p,'wood',oak,x+s*(w-rim)*.5,y,z+1,rim,h,3.4)
    beam(p,'wood',oak,x,y+s*(h-rim)*.5,z+1,w-rim*2,rim,3.4)
    beam(p,'wood',edge,x+s*(w*.5-rim),y,z+2.6,1,h-rim*2,1.1)
    beam(p,'wood',edge,x,y+s*(h*.5-rim),z+2.6,w-rim*2,1,1.1)
    const hinge=x-side*(w/2-.7),cy=y+s*h*.31
    rod(p,'brass',bronze,[hinge,cy-3,z+2.45],[hinge,cy+3,z+2.45],1.6)
  }
  const u=x+side*(w*.5-rim-3),v=y+(upperDoor?-1:1)*h*.28
  oval(p,'brass',bronze,u,v,z+1.85,2.9,2.9,.7)
  rod(p,'brass',bronze,[u,v,z+1.6],[u,v,z+4.2],1.7)
  oval(p,'brass',0xd6ae72,u,v,z+4.6,2.2,2.2,1.4)
}

export function cabinet(a,run,x,w,d,top,doors){
  const p=group(run,0,-counterLift,0),h=top+counterLift
  const {beam,rounded,shade,pipe,oval}=a,z=d/2
  shade(p,x,1,w*1.55,d*1.8,1.3)
  beam(p,'wood',shadow,x,5,-2,w-6,10,d-8)
  beam(p,'wood',walnut,x,h/2+4,-2,w-.4,h-8,d-4)
  for(const y of [9,h-2])beam(p,'wood',walnut,x,y,0,w,4,d)
  const width=w/doors
  for(let i=0;i<doors;i++){
    const cx=x+width*(i+.5-doors/2)
    door(a,p,cx,11+(h-31)/2,z-.5,width-1.3,h-31,i%2?-1:1)
    rounded(p,'wood',oak,cx,h-11,z-1,width-1.4,15,4,.8)
    rounded(p,'wood',edge,cx,h-11,z+1,width-7,10,1.8,.7)
    for(const s of sides)oval(p,'brass',bronze,cx+s*6,h-11,z+2,1.75,1.75,.7)
    pipe(p,'burnished',0xce9c61,cx,h-11,z+2,.95,[[-6,0,0],[-5,-1,3],[0,-1,3.5],[5,-1,3],[6,0,0]])
  }
}

function upper(a,p,x,w,n){
  const {beam}=a
  beam(p,'wood',walnut,x,202,-103,w,89,65)
  for(let i=0;i<n;i++)door(a,p,x+w*((i+.5)/n-.5),202,-70,w/n-1.2,85,i%2?-1:1,true)
  for(const [y,h,out,c] of [[156,5,2,walnut],[159,1,3,edge],[246,4,2,oak],[250,4,4,walnut],[253,2,5,edge]])
    beam(p,'wood',c,x,y,-103,w+out,h,67+out*2)
}

// The tiles finish beside the window reveal. All coordinates are in the
// range's frame, so moving the worktop carries its splashback and cupboards.
export function kitchenWall(a,p){
  const {beam,rounded,rod}=a
  beam(p,'wood',walnut,43,44-counterLift/2,-82,390,87+counterLift,102)
  rounded(p,'worktop',ivory,43,88,-81,390,6,101,1.75)
  beam(p,'matte',0x99917f,-23,128,-112,258,74,42)
  const colors=[0xe1d9be,0xe7ddc2,0xd9d4bb,0xc8cbb4,0xe4dac4]
  for(let row=0;row<6;row++)for(let i=0;i<12;i++){
    const begin=Math.max(-152,-152+24*i-12*(row%2))
    const end=Math.min(106,-152+24*(i+1)-12*(row%2))
    if(end<=begin)continue
    rounded(p,'glaze',colors[(7*i+3*row)%5],(begin+end)/2,97+12*row,-90,end-begin-.65,11.45,2.1,.66)
  }
  for(const y of [93,150])beam(p,'enamel',olive,-23,y,-89,258,2,2.4)
  upper(a,p,-101,99,2)
  upper(a,p,78,53,1)
  // Window board over the deep stone sink return.
  beam(p,'wood',oak,173,106,-118,136,5,52)
  beam(p,'wood',edge,173,105,-92,137,3,3)
  for(const s of sides)rod(p,'brass',bronze,[174+s*49,93,-121],[174+s*49,104,-97],3)
}
