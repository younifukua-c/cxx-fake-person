// Calibration for the private test machine. Full-surface colour changes
// force a real display update. This never counts as game throughput.
export async function presentationProbe(){
  const canvas=document.createElement('canvas')
  canvas.width=7680
  canvas.height=4320
  document.body.style.margin='0'
  document.body.style.overflow='hidden'
  canvas.style.display='block'
  document.body.append(canvas)
  const gl=canvas.getContext('webgl2',{alpha:true,antialias:true,powerPreference:'high-performance'})
  const size=[gl.drawingBufferWidth,gl.drawingBufferHeight]
  const samples=gl.getParameter(gl.SAMPLES)
  if(size[0]!==7680||size[1]!==4320||!samples)throw Error('native calibration unavailable')
  const p=gl.createProgram()
  const shader=(type,src)=>{
    const s=gl.createShader(type)
    gl.shaderSource(s,'#version 300 es\n'+src)
    gl.compileShader(s)
    gl.attachShader(p,s)
  }
  shader(gl.VERTEX_SHADER,`
    void main(){
      vec2 uv=vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
      gl_Position=vec4(uv*2.0-1.0,0.0,1.0);
    }`)
  shader(gl.FRAGMENT_SHADER,`
    precision highp float;
    uniform float shift;
    out vec4 pixel;
    void main(){pixel=vec4(gl_FragCoord.xy/vec2(7680,4320),shift,1.0);}`)
  gl.linkProgram(p)
  if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error('native shader unavailable')
  gl.useProgram(p)
  const colour=gl.getUniformLocation(p,'shift')
  const intervals=[]
  let previous
  for(let i=0;i<46;i++){
    await new Promise(requestAnimationFrame)
    gl.uniform1f(colour,.4+.002*i)
    gl.drawArrays(gl.TRIANGLES,0,3)
    const now=performance.now()
    if(i>=6)intervals.push(now-previous)
    previous=now
  }
  if(gl.isContextLost()||gl.getError())throw Error('GPU error')
  intervals.sort((a,b)=>a-b)
  const fps=1000*intervals.length/intervals.reduce((a,b)=>a+b,0)
  return {size,samples,n:intervals.length,fps,ms:[intervals[19],intervals[37],intervals[39]]}
}
