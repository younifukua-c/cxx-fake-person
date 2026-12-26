import * as T from '/three/three.module.js'
import {reflectedNeedles} from './pine-sprays.js'

// One field across both sashes. Use the yard's current pine texture,
// rain state and clock so the reflections never restart at a pane edge.
export function insideGlass(a,p,x,y,w,h){
  const raised={value:1}
  const mat=new T.MeshStandardMaterial({roughness:.27,metalness:.11})
  mat.name='Parlour • inner glass'
  // Back pane is also the location picked up by the daylight pass.
  a.beam(p,'windowGlass',0x2d4451,x,y,-19,w,h,1.2)
  a.surfaces.innerPane=mat
  a.piece(p,new T.PlaneGeometry(w,h),'innerPane',0x273b47,x,y,-17,1,1,1)
  const previous=a.bindHearthWindow
  a.bindHearthWindow=(weather,needles)=>{
    previous?.(weather,needles)
    mat.onBeforeCompile=shader=>{
      const {wet,daylight,windTime,windVector}=weather
      Object.assign(shader.uniforms,{wet,daylight,windTime,windVector,raised,needles:{value:needles}})
      shader.vertexShader='varying vec2 sashUV;\n'+shader.vertexShader.replace('#include <uv_vertex>',`
        #include <uv_vertex>
        sashUV=uv;
      `)
      shader.fragmentShader=`
        varying vec2 sashUV;
        uniform float wet,daylight,windTime,raised;
        uniform vec2 windVector;
        uniform sampler2D needles;
        ${reflectedNeedles}
        vec2 beads(vec2 p,float speed){
          float lane=fract(sin(floor(p.x)*37.26)*438.325);
          p.y+=speed*windTime*lane*lane;
          vec3 seed=fract(floor(p).xyx*vec3(.1043,.1279,.2023));
          seed+=dot(seed,seed.yxz+33.2);
          vec3 rnd=fract((seed.xxy+seed.yzz)*seed.zyx);
          vec2 d=fract(p)-(.16+.68*rnd.xy);
          d.x+=.015*sin(p.y*9.);
          d*=vec2(1.,.78)/(rnd.z*.132+.025);
          float lens=(1.-smoothstep(.55,1.35,dot(d,d)))*smoothstep(.2,.87,rnd.z);
          float trail=(1.-smoothstep(.0,.45,abs(d.x)))*smoothstep(.0,.7,d.y)*
            (1.-smoothstep(.7,3.,d.y))*lane*lane;
          float glint=1.-smoothstep(.02,.22,dot(d+vec2(.24,.48),d+vec2(.24,.48)));
          return vec2(lens+.3*trail,lens*(.22-.32*d.y+.58*glint)+.074*trail);
        }
      `+shader.fragmentShader.replace('#include <opaque_fragment>',`
        vec2 p=sashUV;
        float glazed=smoothstep(raised*.45-.01,raised*.45,p.y);
        vec2 drop=wet*glazed*(beads(p*vec2(44.,40.),.28)+beads(p*vec2(85.,94.)+13.2,.015)*.57);
        vec2 at=p+.008*drop;
        float sway=windVector.x*(.009+.005*sin(windTime*.85+at.y*4.));
        vec2 sky=vec2(.92-.77*at.x+sway,at.y*.89+.065);
        float bough=texture2D(needles,sprigUV(sky),1.3).a;
        float canopy=texture2D(needles,sprigUV(vec2(.1,.94)+vec2(.94,-.69)*sky),2.2).a;
        vec3 view=mix(vec3(.022,.057,.071),vec3(.225,.365,.52),smoothstep(.0,1.3,at.y+.22*at.x));
        // Backlit edges of the surrounding trees remain readable in the damp glass.
        float dusk=sin(at.y*4.4+.71);
        vec2 twigs=vec2(at.y*.8+.1,.16+.72*at.x+sway);
        float leaves=texture2D(needles,sprigUV(twigs),1.).a;
        view*=vec3(.66,.88,1.)*(1.-.66*bough-.25*canopy)*(1.-.65*leaves);
        view+=vec3(.03,.036,.05)*max(0.,dusk);
        vec2 border=min(p,1.-p);
        float fade=smoothstep(0.,.085,min(border.x,border.y));
        float haze=1.-smoothstep(0.,.18,min(border.x,p.y));
        view=mix(view,vec3(.24,.32,.39),.27*wet*haze*glazed);
        vec2 reflection=(p-vec2(.365,.51))*vec2(.94,1.);
        float lamp=exp(-41.*dot(reflection,reflection));
        float shade=length(max(abs(reflection)-vec2(.10-.28*reflection.y,.047),0.));
        vec2 flame=(p-vec2(.96,.47))*vec2(4.,1.7);
        vec3 glow=vec3(.19,.093,.032)*(lamp*.46+.24*(1.-smoothstep(.0,.053,shade)))+
          vec3(.128,.041,.01)*exp(-dot(flame,flame))*(.88+.06*sin(9.*windTime));
        outgoingLight=(.27*outgoingLight+view*(.07+.52*daylight)+glow*glazed)*(.36+.64*fade);
        outgoingLight+=vec3(.21,.29,.38)*(.22+.78*daylight)*drop.y;
        #include <opaque_fragment>
      `)
    }
  }
  return open=>raised.value=open
}
