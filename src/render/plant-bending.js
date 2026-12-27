// Evaluate the travelling wind once at a support, not at each corner of
// a leaf. All lengths below are in world units after instance scaling.
export const crushable=new Set(['meadow','oat','grass'])

// The central bloom follows the interactable stem exactly. Undo the
// shared tilt at the other roots, easing the outer stems out of the
// boot's narrower contact patch. Both colour and shadow use this pivot.
const stemContact=`
  vec3 lean=normalize(basis[1].xyz);
  float slope=length(lean.xz);
  if(slope>.0001 && dot(stemRoot,stemRoot)>.001){
    vec3 axis=vec3(lean.z,0.,-lean.x)/slope;
    vec3 base=mat3(basis)*vec3(stemRoot.x,0.,stemRoot.y);
    vec3 upright=base*lean.y+cross(base,axis)*slope+axis*dot(axis,base)*(1.-lean.y);
    float outside=smoothstep(2.,13.,abs(dot(axis,upright)));
    vec3 arm=world-anchor-base;
    vec3 target=normalize(mix(lean,vec3(0.,1.,0.),.04+.32*outside));
    float c=dot(lean,target),s=length(cross(lean,target));
    vec3 raised=arm*c+cross(arm,axis)*s+axis*dot(axis,arm)*(1.-c);
    offset+=upright-base+raised-arm;
  }
  // Clamp only the bit of a folded stem actually beneath a sole. Do not
  // apply a second sideways shove to the whole plant or change its pivot.
  vec3 laid=world+offset;
  if(slope>.01){
    float foot=-pushAside(laid.xz-yardOffset,1.).y;
    float ceiling=mix(laid.y,anchor.y+1.25,smoothstep(.02,.73,foot));
    offset.y=min(offset.y,ceiling-world.y);
  }
  offset.y=max(offset.y,anchor.y+1.25-world.y);
`

function grass(kind){
  const bend=kind==='shrub'?.068:kind==='autumn'?.083:.175
  return `
    vec3 anchor=basis[3].xyz;
    vec2 root=anchor.xz-yardOffset;
    vec2 push=rainHeading()*gustAt(root);
    float h=max(0.,world.y-anchor.y);
    float flex=h*smoothstep(0.,16.,h);
    vec3 offset=vec3(push.x,-.1*dot(push,push),push.y)*flex*${bend};
    // Sample the overhanging tip, not the common origin of a clump.
    vec2 bladeSite=root+(world-anchor).xz*.78;
    float load=rainKick(vec3(bladeSite.x,anchor.y-yardLevel+min(12.,h*.66),bladeSite.y));
    float fold=min(.82,leafWater*(.08+.32*leafPressure)+.34*load);
    offset.y-=fold*flex;
    offset.xz+=(world-anchor).xz*fold*.22;
    ${kind==='flower'?stemContact:''}
    ${crushable.has(kind)?'offset+=pushAside(land,h);':''}
  `
}

// Bend an entire rosette in one direction. Upwind blades lift while
// downwind blades fold. The two edges of a blade share a midrib angle.
function blade(ivy){
  return `
    vec3 anchor=basis[3].xyz;
    vec2 root=anchor.xz-yardOffset;
    vec3 arm=world-anchor;
    vec2 flow=rainHeading();
    float flex=smoothstep(0.,1.,position.${ivy?'y':'z'});
    float angle=gustAt(root)*${ivy?'.065':'.154'}*flex;
    float lateral=dot(arm.xz,flow);
    vec2 run=flow*(arm.y*sin(angle)+lateral*(cos(angle)-1.));
    vec3 offset=vec3(run.x,arm.y*(cos(angle)-1.)-lateral*sin(angle),run.y);
    vec3 site=anchor+${ivy?'.58*basis[1].xyz':'.58*basis[2].xyz+.53*basis[1].xyz'}-vec3(yardOffset.x,yardLevel,yardOffset.y);
    float load=.39*rainKick(site)+leafWater*(.075+.28*leafPressure);
    offset.y-=max(0.,arm.y+offset.y)*flex*min(.87,load);
    offset.xz+=arm.xz*(load*flex*.13);
  `
}

function deciduousBlade(stock){
  const orchard=stock==='orchard'
  // Local coordinates survive regrowth and instance reordering. Distinct
  // shoots may reuse geometry, so include their own attachment as well.
  const key=stock==='crown'?'vec3(basis[3].xz-yardOffset,0.)+leafBase.xyz':
    stock==='elm'?'instanceMatrix[3].xyz+leafBase.xyz*71.':'site'
  return `
    autumnTone=vec2(0.);
    if(${orchard?'h>5.':'leafBase.w>0. && h>5.'}){
      vec3 site=pivot-vec3(yardOffset.x,yardLevel,yardOffset.y);
      float rank=rankOf(${key});
      float tip=${orchard?'smoothstep(0.,1.,position.z)':stock==='crown'?'smoothstep(.36,1.,length(position-leafBase.xyz)/leafBase.w)':'smoothstep(0.,leafBase.w,length(position-leafBase.xyz))'};
      vec3 arm=world-pivot;
      // Light leaf torsion lags the main branch. It dies with the breeze.
      float phase=windTime*(3.2+rank*2.3)+rank*51.;
      float curl=gust*(.072*sin(phase)+.037*sin(phase*1.61));
      offset.y-=dot(arm.xz,flow)*gust*.095+length(arm)*curl*tip;
      offset.xz+=flow*(arm.y*gust*.095);
      vec3 midrib=site+${orchard?'.58*basis[2].xyz+.08*basis[1].xyz':'mat3(basis)*(leafCenter-leafBase.xyz)'};
      float press=rainKick(midrib)*.26+leafWater*(.045+.18*leafPressure)*(.6+.55*rank);
      float deflect=press*tip;
      float horizontal=length(arm.xz);
      offset.y+=arm.y*(cos(deflect)-1.)-horizontal*sin(deflect);
      offset.xz+=arm.xz*((cos(deflect)-1.)+arm.y*sin(deflect)/max(.25,horizontal));
      autumnTone=vec2(smoothstep(rank*.72,.27+rank*.72,leafYellow),fract(rank*53.77));
      if(rank<=leafLoss){
        offset=shedBlade(pivot,arm,offset,floorY${stock==='crown'?'+.6':'-2.4'},rank)-world;
      }
    }
  `
}

export function plantBending(kind,stock){
  if(crushable.has(kind)||['sedge','shrub','autumn','bentGrass','flower'].includes(kind))return grass(kind)
  if(kind==='leaf'||kind==='creeper')return blade(kind==='creeper')
  const outer=kind.startsWith('outer')
  const base=outer?'basis[3].y':['orchard','pipLeaf','pome'].includes(kind)?'yardLevel':'windBase+yardLevel'
  const pivot=!stock?'world':stock==='orchard'?'basis[3].xyz':'(basis*vec4(leafBase.xyz,1.)).xyz'
  return `
    float floorY=${base};
    vec3 pivot=${pivot};
    float h=max(0.,pivot.y-floorY);
    vec2 flow=rainHeading();
    float gust=gustAt(pivot.xz-yardOffset);
    float travel=h*smoothstep(18.,535.,h)*.036;
    vec3 offset=vec3(flow.x,-.075*gust,flow.y)*gust*travel;
    ${stock?deciduousBlade(stock):kind==='fir'||kind==='outerFir'?`
      float tip=smoothstep(75.,410.,h);
      offset.y-=rainKick(vec3(land.x,world.y-yardLevel,land.y))*tip*1.13;
    `:''}
  `
}
