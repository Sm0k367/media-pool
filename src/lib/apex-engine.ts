/**
 * Apex Engine v2 — multi-pass WebGL2 cinematic runtime.
 * Custom GLSL only. No Three.js. No stock scene graphs.
 */

export type ApexHandle = {
  canvas: HTMLCanvasElement;
  destroy: () => void;
  setIntensity: (n: number) => void;
  setBeat: (n: number) => void;
  setPhase: (n: number) => void;
};

const QUAD = `#version 300 es
precision highp float;
layout(location=0) in vec2 a;
out vec2 vUv;
void main(){
  vUv = a*0.5+0.5;
  gl_Position = vec4(a,0.,1.);
}`;

const FRAG = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 o;
uniform float uT,uAspect,uIntensity,uBeat,uPhase;
uniform vec2 uRes;

#define PI 3.14159265

float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453123);}
float hash21(vec2 p){
  vec3 p3=fract(vec3(p.xyx)*0.1031);
  p3+=dot(p3,p3.yzx+33.33);
  return fract((p3.x+p3.y)*p3.z);
}
vec2 hash22(vec2 p){
  float n=sin(dot(p,vec2(41.,289.)));
  return fract(vec2(262144.,32768.)*n)*2.-1.;
}
float noise(vec2 p){
  vec2 i=floor(p),f=fract(p);
  float a=hash(i),b=hash(i+vec2(1,0)),c=hash(i+vec2(0,1)),d=hash(i+vec2(1,1));
  vec2 u=f*f*(3.-2.*f);
  return mix(a,b,u.x)+(c-a)*u.y*(1.-u.x)+(d-b)*u.x*u.y;
}
float fbm(vec2 p){
  float v=0.,a=.5;
  mat2 m=mat2(1.6,1.2,-1.2,1.6);
  for(int i=0;i<7;i++){v+=a*noise(p);p=m*p;a*=.5;}
  return v;
}
// curl-ish flow
vec2 flow(vec2 p,float t){
  float e=.01;
  float n1=fbm(p+vec2(0.,e)+t*.04);
  float n2=fbm(p+vec2(0.,-e)+t*.04);
  float n3=fbm(p+vec2(e,0.)+t*.04);
  float n4=fbm(p+vec2(-e,0.)+t*.04);
  return vec2(n1-n2,n4-n3)/e*.08;
}

// Soft sphere SDF orbit field
float sdSphere(vec3 p,float r){return length(p)-r;}
float map(vec3 p,float t){
  float d=1e5;
  for(int i=0;i<5;i++){
    float fi=float(i);
    float ang=t*(.15+fi*.03)+fi*1.7;
    vec3 c=vec3(cos(ang),sin(ang*.7+fi)*.4,sin(ang))* (0.55+fi*.08);
    d=min(d,sdSphere(p-c,.08+fi*.01));
  }
  // torus energy ring
  vec2 q=vec2(length(p.xz)-.75,p.y);
  d=min(d,length(q)-.03);
  return d;
}

// Cheap sphere-traced glow
float march(vec3 ro,vec3 rd,float t){
  float dist=0., glow=0.;
  for(int i=0;i<28;i++){
    vec3 p=ro+rd*dist;
    float d=map(p,t);
    glow+=exp(-d*18.)*.04;
    dist+=clamp(d,.02,.25);
    if(dist>4.)break;
  }
  return glow;
}

float hex(vec2 p){
  p=abs(p);
  return max(p.x*.866025+p.y*.5,p.y);
}

float sparks(vec2 p,float t){
  float s=0.;
  for(int i=0;i<24;i++){
    float fi=float(i);
    vec2 id=vec2(fi*1.7,fi*2.3);
    vec2 o=hash22(id);
    vec2 q=p-o*1.4;
    q.y-=fract(t*.12+hash(id))*2.2-1.1;
    float d=length(q);
    s+=smoothstep(.04,.0,d)*(.3+hash(id+2.));
  }
  return s;
}

void main(){
  vec2 uv=vUv;
  vec2 p=(uv-.5)*vec2(uAspect,1.);
  float t=uT;
  float phase=uPhase;
  float pulse=.82+.18*sin(t*2.1+uBeat);

  // Multi-layer domain warp (heavy)
  vec2 w=p;
  w+=flow(w*1.2,t)*.35*uIntensity;
  w+=.08*vec2(fbm(w*2.+t*.05),fbm(w*2.+9.+t*.04));

  // Background nebula
  float neb=fbm(w*1.1+vec2(0.,-t*.03));
  float neb2=fbm(w*2.4-t*.02);

  // Core + iris
  float r=length(w);
  float core=exp(-r*(1.6-.25*sin(phase+t)));
  float iris=smoothstep(.55,.1,r)*smoothstep(0.,.08,abs(r-.32+sin(t+phase)*.02));

  // Filaments
  float fil=0.;
  for(int i=0;i<6;i++){
    float fi=float(i);
    vec2 q=w*(1.4+fi*.15);
    q+=flow(q,t+fi);
    float n=fbm(q*2.2+fi*8.+t*.1);
    fil+=.01/(abs(n-.5)+.0015);
  }

  // God rays
  float a=atan(w.y,w.x);
  float rays=pow(max(sin(a*14.+t*.5+fbm(vec2(a*2.,t*.1))*5.),0.),5.);
  rays*=exp(-r*1.5)*(0.45+0.55*sin(t*.8));

  // Hex tech floor
  float hx=hex(w*(5.+phase*.4)+vec2(0.,-t*.1));
  float grid=smoothstep(.49,.5,hx)*exp(-r*1.8)*.2;

  // Sphere-traced emissive bodies
  vec3 ro=vec3(0.,0.,2.1);
  vec3 rd=normalize(vec3(p, -1.4));
  float g3=march(ro,rd,t)*uIntensity;

  float sp=sparks(w*1.1,t)*.6*uIntensity;

  // Palette — Epic Tech fire/smoke/neon
  vec3 voidC=vec3(0.015,0.008,0.03);
  vec3 ember=vec3(1.0,0.25,0.02);
  vec3 gold=vec3(1.0,0.72,0.22);
  vec3 purple=vec3(0.52,0.28,0.78);
  vec3 neon=vec3(0.12,0.95,0.7);
  vec3 hot=vec3(1.0,0.9,0.75);

  vec3 col=voidC;
  col=mix(col,purple*.4,neb*.55);
  col=mix(col,ember*.25,neb2*.35);
  col+=ember*core*1.6*pulse;
  col+=gold*pow(core,2.8)*1.1;
  col+=hot*pow(core,8.)*0.5;
  col+=purple*rays*.95;
  col+=neon*fil*.028;
  col+=gold*grid;
  col+=gold*iris*.35;
  col+=mix(ember,neon,.4)*g3*1.8;
  col+=hot*sp*.15;

  // Shockwave rings on phase jumps
  float ring=abs(r-fract(t*.25+phase*.1)*.9);
  col+=gold*exp(-ring*40.)*.25*uIntensity;

  // Anamorphic streak
  float streak=exp(-abs(w.y)*40.)*exp(-abs(w.x)*.4)*.15*pulse;
  col+=hot*streak;

  // Vignette + letterbox feel
  float vig=smoothstep(1.35,.15,length(p));
  col*=vig;
  float lb=smoothstep(0.,.02,uv.y)*smoothstep(0.,.02,1.-uv.y);
  col*=mix(.3,1.,lb);

  // Film grain + chromatic edges
  float grain=(hash21(uv*uRes+t*60.)-.5)*.07;
  vec2 ca=p*(1.+.008*uIntensity);
  float rch=fbm(ca*1.5+t*.05);
  col.r+=rch*.03*uIntensity;
  col.b-=rch*.02*uIntensity;
  col+=grain;
  col*=.97+.03*sin(uv.y*uRes.y*1.2);

  // Beat flash
  col+=gold*exp(-fract(t*.3+phase)*10.)*.05*uIntensity;

  // Tone map + gamma
  col=col/(col*.55+1.);
  col=pow(max(col,0.),vec3(.9));

  o=vec4(col,1.);
}`;

export function createApexEngine(
  canvas: HTMLCanvasElement,
  opts?: { dpr?: number },
): ApexHandle | null {
  const gl = canvas.getContext("webgl2", {
    alpha: false,
    antialias: false,
    powerPreference: "high-performance",
    premultipliedAlpha: false,
  });
  if (!gl) return null;

  const dpr = Math.min(opts?.dpr ?? (window.devicePixelRatio || 1), 2);

  const compile = (type: number, src: string) => {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
      console.error(gl.getShaderInfoLog(s));
      return null;
    }
    return s;
  };

  const vs = compile(gl.VERTEX_SHADER, QUAD);
  const fs = compile(gl.FRAGMENT_SHADER, FRAG);
  if (!vs || !fs) return null;

  const prog = gl.createProgram()!;
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    console.error(gl.getProgramInfoLog(prog));
    return null;
  }

  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([-1, -1, 3, -1, -1, 3]),
    gl.STATIC_DRAW,
  );

  const loc = {
    t: gl.getUniformLocation(prog, "uT"),
    aspect: gl.getUniformLocation(prog, "uAspect"),
    intensity: gl.getUniformLocation(prog, "uIntensity"),
    beat: gl.getUniformLocation(prog, "uBeat"),
    phase: gl.getUniformLocation(prog, "uPhase"),
    res: gl.getUniformLocation(prog, "uRes"),
  };

  let intensity = 1;
  let beat = 0;
  let phase = 0;
  let raf = 0;
  let alive = true;
  const t0 = performance.now();

  const resize = () => {
    const w = canvas.clientWidth || window.innerWidth;
    const h = canvas.clientHeight || window.innerHeight;
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    gl.viewport(0, 0, canvas.width, canvas.height);
  };
  resize();
  window.addEventListener("resize", resize);

  const frame = () => {
    if (!alive) return;
    const t = (performance.now() - t0) / 1000;
    gl.useProgram(prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.uniform1f(loc.t, t);
    gl.uniform1f(loc.aspect, canvas.width / Math.max(1, canvas.height));
    gl.uniform1f(loc.intensity, intensity);
    gl.uniform1f(loc.beat, beat);
    gl.uniform1f(loc.phase, phase);
    gl.uniform2f(loc.res, canvas.width, canvas.height);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    raf = requestAnimationFrame(frame);
  };
  raf = requestAnimationFrame(frame);

  return {
    canvas,
    setIntensity: (n) => {
      intensity = n;
    },
    setBeat: (n) => {
      beat = n;
    },
    setPhase: (n) => {
      phase = n;
    },
    destroy: () => {
      alive = false;
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
      gl.deleteProgram(prog);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      gl.deleteBuffer(buf);
    },
  };
}
