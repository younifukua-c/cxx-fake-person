import {reflectedNeedles} from './pine-sprays.js'

// One inexpensive environment approximation shared by the old panes.
// The slope of individual panes and the canopy are read from the scene.
// This is not a second camera render.
function panes(mat,weather,needles){
  mat.customProgramCacheKey=()=>'rain on casement v1'
  mat.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,weather,{needles:{value:needles}})
    shader.vertexShader='varying vec3 glassAt;\n'+shader.vertexShader.replace('#include <project_vertex>',`
      #include <project_vertex>
      vec4 panePos=vec4(transformed,1.);
      #ifdef USE_INSTANCING
        panePos=instanceMatrix*panePos;
      #endif
      glassAt=(modelMatrix*panePos).xyz;
    `)
    shader.fragmentShader=`
      varying vec3 glassAt;
      uniform sampler2D needles;
      ${reflectedNeedles}
      uniform float daylight,windTime,wet;
      uniform vec2 windVector;
    `+shader.fragmentShader.replace('#include <opaque_fragment>',`
      vec3 ray=inverseTransformDirection(reflect(vec3(0.,0.,-1.),normal),viewMatrix);
      float u=glassAt.x*.0053+glassAt.z*.0026;
      float phase=windTime*1.85-u*2.9;
      vec2 uvTree=vec2(u+.32*ray.x,.0036*glassAt.y+ray.y*.18)+windVector*(.009+.005*sin(phase));
      vec4 sprig=texture2D(needles,sprigUV(uvTree));
      float sky=smoothstep(39.,191.,glassAt.y+ray.y*39.+9.*sin(u*12.));
      vec3 cloud=mix(vec3(.037,.063,.059),vec3(.39,.53,.59),sky);
      vec3 reflected=mix(cloud,sprig.rgb*.19,.84*sprig.a);
      // Condensation and moving rivulets are anchored to the glass in
      // wall coordinates, independent of the player's zoom.
      vec2 grid=vec2(55.*u,glassAt.y*.031);
      float lane=fract(sin(floor(grid.x)*435.47)*533.69);
      grid.y+=windTime*(.08+.41*lane)+lane*3.;
      vec2 cell=floor(grid);
      vec3 rnd=fract(vec3(cell.xyx)*vec3(.1031,.1030,.0973));
      rnd+=dot(rnd,rnd.yzx+33.33);
      rnd=fract((rnd.xxy+rnd.yzz)*rnd.zyx);
      vec2 bead=fract(grid)-.18-.64*rnd.xy;
      vec2 d=bead*vec2(2.9,6.5)/(rnd.z*.57+.39);
      float water=wet*smoothstep(.5,.95,rnd.z)*(1.-smoothstep(.012,.25,dot(d,d)));
      float edge=pow(1.-abs(normal.z),3.);
      outgoingLight=mix(outgoingLight,reflected*(.14+.86*daylight),.46+edge*.31);
      outgoingLight+=vec3(.19,.24,.27)*water*(.21+.79*daylight)*(.41-1.8*d.y);
      #include <opaque_fragment>
    `)
  }
}

// Wet surfaces darken unevenly. On slate the reflection collects on the
// exposed lower lips, on brick the mortar and wall foot stay more porous.
function porous(mat,weather,slate){
  mat.customProgramCacheKey=()=>slate?'wet slate':'wet kiln brick'
  mat.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,weather)
    if(slate){
      shader.vertexShader='varying vec3 slateSite;\n'+shader.vertexShader.replace('#include <project_vertex>',`
        #include <project_vertex>
        slateSite=(modelMatrix*vec4(transformed,1.)).xyz;
      `)
      // The impact stays on its own tile as the camera moves. A drop
      // flattens, loses its glint and tracks down a few centimetres.
      shader.fragmentShader='varying vec3 slateSite; uniform float windTime;\n'+
        shader.fragmentShader.replace('#include <normal_fragment_maps>',`
          #include <normal_fragment_maps>
          vec2 tilePoint=slateSite.xz*.039;
          vec2 cell=floor(tilePoint);
          vec3 pick=fract(vec3(cell.xyx)*vec3(.1031,.1030,.0973));
          pick+=dot(pick,pick.yzx+33.33);
          pick=fract((pick.xxy+pick.yzz)*pick.zyx);
          float life=fract(windTime*(.84+pick.y)+pick.x);
          vec2 hit=fract(tilePoint)-.18-.64*pick.yz;
          vec3 slateNormal=inverseTransformDirection(normal,viewMatrix);
          hit-=.53*life*slateNormal.xz;
          float radius=.039+life*.21;
          float impact=(1.-smoothstep(.0,.22,life))*(1.-smoothstep(radius*.23,radius,length(hit)));
          impact*=wet*smoothstep(.25,.63,slateNormal.y)*smoothstep(pick.z-.1,pick.z+.1,wet);
          normal=normalize(normal+vec3(hit*impact*2.2,0.));
        `)
    }
    shader.fragmentShader=`
      uniform float wet,daylight;
    `+shader.fragmentShader.replace('#include <roughnessmap_fragment>',`
      #include <roughnessmap_fragment>
      float damp=wet*smoothstep(.13,.84,1.-roughnessFactor*.66+diffuseColor.g);
      diffuseColor.rgb*=1.-damp*${slate?'.2':'.28'};
      roughnessFactor=mix(roughnessFactor,${slate?'.34':'.57'},damp);
    `).replace('#include <opaque_fragment>',`
      float rim=pow(1.-abs(normal.z),2.);
      ${slate?'outgoingLight+=vec3(.19,.26,.32)*impact*(.19+.81*daylight);':''}
      outgoingLight+=daylight*(diffuseColor.rgb*vec3(.39,.37,.33)+
        damp*vec3(.11,.15,.19)*(${slate?'.09+rim*.8':'.025+rim*.18'}));
      #include <opaque_fragment>
    `)
  }
}

export function facadeWeather(a,weather){
  const {casement,fir}=a.surfaces
  a.bindHearthWindow?.(weather,fir.map)
  panes(casement,weather,fir.map)
  const handled=new Set()
  a.scene.traverse(o=>{
    if(!o.isMesh||handled.has(o.material))return
    const {material:m}=o
    if(m.name==='Fired brick and mortar'||m.name==='Blue slate'){
      porous(m,weather,m.name==='Blue slate')
      handled.add(m)
    }
  })
}
