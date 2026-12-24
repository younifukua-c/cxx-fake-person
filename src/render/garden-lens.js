import * as T from '/three/three.module.js'

// Depth of field follows the actual camera distance to the midrib.
// Apply it to the world alone so text, tools and the cursor stay readable.
export function gardenLens(renderer,cam){
  const {x:w,y:h}=renderer.getDrawingBufferSize(new T.Vector2())
  const depthTexture=new T.DepthTexture(w,h)
  const surface=new T.WebGLRenderTarget(w,h,{depthTexture})
  const quad=new T.PlaneGeometry(2,2)
  const uniforms={photo:{value:surface.texture},depth:{value:depthTexture},plane:{value:0},
    lens:{value:new T.Vector2(cam.near,cam.far)},texel:{value:new T.Vector2(1/w,1/h)}}
  const shader=new T.ShaderMaterial({uniforms,depthWrite:false,depthTest:false,
    vertexShader:`varying vec2 st;
    void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader:`varying vec2 st;
    uniform sampler2D photo, depth;
    uniform vec2 lens,texel;
    uniform float plane;
    void main(){
      float z=texture2D(depth,st).r;
      float d=lens.x*lens.y/(lens.y-z*(lens.y-lens.x));
      float drift=abs(d-plane)/plane;
      float haze=smoothstep(.09,.53,drift);
      vec3 color=texture2D(photo,st).rgb;
      if(haze>.01){
        vec2 stepUV=texel*(1.+haze*10.);
        vec2 direction=vec2(.23,.0);
        for(int i=0;i<19;i++){
          direction=mat2(-.737,.676,-.676,-.737)*direction;
          color+=texture2D(photo,st+direction*sqrt(float(i)+.45)*stepUV).rgb;
        }
        color*=.05;
      }
      color*=1.-.245*haze;
      color+=vec3(.005,.011,.012)*haze;
      gl_FragColor=vec4(color,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`})
  const pass=new T.Scene()
  const screen=new T.Mesh(quad,shader)
  screen.frustumCulled=false
  pass.add(screen)
  return {focus(scene,aim){
    uniforms.plane.value=aim.distanceTo(cam.position)
    renderer.setRenderTarget(surface)
    renderer.clear();renderer.render(scene,cam)
    renderer.setRenderTarget(null)
    renderer.render(pass,cam)
  },dispose(){surface.dispose();quad.dispose();shader.dispose()}}
}
