export const FULLSCREEN = `#version 300 es
void main(){ vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(p * 2. - 1., 0., 1.); }`;

// Movement that belongs to one scene, applied in that scene's own space.
const SCENE_MOTION = `
uniform float uTime, uLevel, uFlip;
uniform vec4 uRipple; // xz in the flood scene, age, strength
float wave(vec2 p){
  float w = .055*sin(p.x*2.6+uTime*1.3) + .045*sin(p.y*3.4-uTime*1.05+p.x) + .03*sin((p.x+p.y)*5.-uTime*1.8);
  float d = distance(p, uRipple.xy);
  return w + uRipple.w*.16*sin(d*9.-uRipple.z*9.)*exp(-d*1.3-uRipple.z*1.1);
}
vec3 motion(int kind, vec3 p, float a){
  if (kind == 1) {                                  // flood: water, phones floating on it
    p.y += wave(p.xz);
    if (a > .1 && a > uLevel - .1) p.y += .2 + .03*sin(uTime*3. + p.x*7.);
  } else if (kind == 2) {                           // auction: the middle card turns over
    float i = floor(a*5.01);
    p.y += .035*sin(uTime*1.1 + i*1.3);
    if (i == 2.) {
      float c = cos(uFlip*3.14159), s = sin(uFlip*3.14159);
      p.z -= .55; p.xz = mat2(c,-s,s,c)*p.xz; p.z += .55 + .5*s;
    }
  } else if (kind == 3 && a > 0.) {                 // bowl: steam
    float t = fract(a + uTime*.09);
    p.y += t*1.25; p.x += .16*sin(t*5. + uTime*.7 + floor(p.x/.42+.5)*2.)*t; p.xz *= 1. + t*.35;
  } else if (kind == 4 && a > 0.) {                 // maze: ghosts and dots bob
    p.z += .07*sin(uTime*2.2 + a*20.);
  }
  return p;
}`;

export const SIM = `#version 300 es
precision highp float; precision highp int;
layout(location=0) out vec4 oPos;
layout(location=1) out vec4 oVel;
uniform sampler2D uPos, uVel, uPosA, uPosB, uColA, uColB;
uniform mat4 uMatA, uMatB;
uniform int uKindA, uKindB;
uniform float uDt, uFront, uSnap;
uniform vec4 uPointer;   // xy world, radius, strength
uniform vec4 uBurst;     // xy world, age, strength
${SCENE_MOTION}
float hash(float n){ return fract(sin(n)*43758.5453); }
vec3 swirl(vec3 p, float t){ // divergence-free, cheap
  return vec3(
    cos(p.y*1.7+t) - sin(p.z*2.1-t*.7),
    cos(p.z*1.9-t*.8) - sin(p.x*1.6+t),
    cos(p.x*2.0+t*.6) - sin(p.y*1.8-t));
}
void main(){
  ivec2 c = ivec2(gl_FragCoord.xy);
  float id = gl_FragCoord.x + gl_FragCoord.y*512.;
  float seed = hash(id*.0137), seed2 = hash(id*.0291+3.);
  vec4 P = texelFetch(uPos,c,0), V = texelFetch(uVel,c,0);
  vec4 a = texelFetch(uPosA,c,0), b = texelFetch(uPosB,c,0);
  vec3 A = (uMatA*vec4(motion(uKindA,a.xyz,texelFetch(uColA,c,0).a),1.)).xyz;
  vec3 B = (uMatB*vec4(motion(uKindB,b.xyz,texelFetch(uColB,c,0).a),1.)).xyz;
  // The colour boundary sweeps up the screen; a grain changes scene when it passes.
  float m = smoothstep(-.45,.45, uFront - A.y + (seed-.5)*1.1);
  if (uSnap > .5) { oPos = vec4(mix(A,B,step(.5,m)), step(.5,m)); oVel = vec4(0.); return; }
  float mid = 4.*m*(1.-m);
  vec3 T = mix(A,B,m);
  T.z += mid*(seed2*1.6);
  vec3 p = P.xyz, v = V.xyz;
  float k = mix(26.,70.,seed);
  vec3 f = (T-p)*k - v*mix(6.5,10.5,seed2);
  f += swirl(p*1.1 + seed*.6, uTime*.5)*(mid*9. + .10);
  vec2 d = p.xy - uPointer.xy;
  float q = 1. - smoothstep(0.,uPointer.z,length(d));
  f += vec3(normalize(d+1e-4)*1., .55+seed)*q*q*uPointer.w;
  vec2 e = p.xy - uBurst.xy; float r = length(e);
  float ring = exp(-pow((r-uBurst.z*5.)*2.6,2.));
  f += vec3(normalize(e+1e-4)*.7,.9*seed2+.3)*ring*uBurst.w*exp(-uBurst.z*2.2);
  v += f*uDt;
  v *= min(1., 26./max(length(v),1e-3));
  p += v*uDt;
  oPos = vec4(p,m); oVel = vec4(v,0.);
}`;

const GRAIN_VERTEX = `#version 300 es
precision highp float; precision highp int;
uniform sampler2D uPos, uVel;
uniform mat4 uVP;
uniform vec3 uEye;       // xyz of the camera, or the light direction when uOrtho is 1
uniform float uOrtho;
uniform vec2 uSize;      // grain half-length for scene A and B
uniform vec2 uFlat;
float h1(float n){ return fract(sin(n)*43758.5453); }
vec4 gPos; vec3 gAxis; float gSeed;
vec2 grain(out vec3 side, out vec3 up, out vec3 view){
  ivec2 c = ivec2(gl_InstanceID % 512, gl_InstanceID / 512);
  gPos = texelFetch(uPos,c,0); vec3 v = texelFetch(uVel,c,0).xyz;
  float n = float(gl_InstanceID);
  gSeed = h1(n*.0137+1.);
  float th = h1(n*.0173+2.)*6.28318, z = h1(n*.0119+5.)*2.-1.;
  z *= 1. - .8*mix(uFlat.x,uFlat.y,gPos.w);
  gAxis = normalize(vec3(cos(th),sin(th),z));
  float s = length(v);
  gAxis = normalize(mix(gAxis, v/max(s,1e-3), .85*smoothstep(.6,4.,s)) + 1e-4);
  view = uOrtho > .5 ? uEye : normalize(uEye - gPos.xyz);
  side = normalize(cross(gAxis,view)+1e-5); up = cross(view,side);
  float L = mix(uSize.x,uSize.y,gPos.w)*(.8+.45*gSeed), R = L*.36;
  return vec2(R, mix(R,L,abs(dot(gAxis,up))));
}
const vec2 Q[4] = vec2[4](vec2(-1,-1),vec2(1,-1),vec2(-1,1),vec2(1,1));`;

export const GRAIN_VS = `${GRAIN_VERTEX}
uniform sampler2D uColA, uColB;
uniform int uKindA, uKindB;
uniform float uTime, uLevel;
uniform vec3 uLit;
uniform mat4 uLightVP;
out vec2 q; flat out vec3 vCol; flat out vec3 vS; flat out vec3 vU; flat out vec3 vV; out vec3 vShadow; flat out float vRatio;
vec4 tint(int kind, vec4 c, out float size){
  size = 1.;
  if (kind == 1 && c.a > .1 && c.a > uLevel-.1) { c.rgb = uLit; size = 1.45; }
  if (kind == 5 && c.a > 0.) size = .35 + 1.5*smoothstep(.55,1.,fract(c.a*3.-uTime*.35));
  if (kind == 3 && c.a > 0.) { float t = fract(c.a+uTime*.09); size = sin(t*3.14159)*(1.-t*.5); }
  return c;
}
void main(){
  vec3 s,u,w; vec2 r = grain(s,u,w);
  ivec2 c = ivec2(gl_InstanceID % 512, gl_InstanceID / 512);
  float za, zb;
  vec4 ca = tint(uKindA,texelFetch(uColA,c,0),za), cb = tint(uKindB,texelFetch(uColB,c,0),zb);
  r *= mix(za,zb,gPos.w);
  q = Q[gl_VertexID]; vS=s; vU=u; vV=w; vRatio = r.x/r.y;
  vec3 col = mix(ca.rgb,cb.rgb,gPos.w); col *= col;      // to linear, near enough
  vCol = col*(.86+.22*gSeed);
  vec3 p = gPos.xyz + s*q.x*r.x + u*q.y*r.y;
  vec4 l = uLightVP*vec4(p + w*r.x,1.); vShadow = l.xyz*.5+.5;
  gl_Position = uVP*vec4(p,1.);
}`;

export const GRAIN_FS = `#version 300 es
precision highp float; precision highp sampler2DShadow;
in vec2 q; flat in vec3 vCol; flat in vec3 vS; flat in vec3 vU; flat in vec3 vV; in vec3 vShadow; flat in float vRatio;
uniform sampler2DShadow uShadow; uniform float uTexel; uniform vec3 uLight, uBounce;
out vec4 o;
void main(){
  float r2 = dot(q,q); float aa = fwidth(r2);
  float cover = 1.-smoothstep(1.-aa,1.+aa*.2,r2);
  if (cover < .05) discard;
  vec3 n = normalize(vS*q.x + vU*q.y*vRatio + vV*sqrt(max(0.,1.-r2)));
  float sh = 0.;
  sh += texture(uShadow, vShadow - vec3( uTexel, uTexel*.4,.0016));
  sh += texture(uShadow, vShadow - vec3(-uTexel*.4, uTexel,.0016));
  sh += texture(uShadow, vShadow - vec3(-uTexel,-uTexel*.4,.0016));
  sh += texture(uShadow, vShadow - vec3( uTexel*.4,-uTexel,.0016));
  sh *= .25;
  float d = max(0.,dot(n,uLight)*.8+.2);
  vec3 amb = mix(uBounce,vec3(1.),.5+.35*n.y)*.5;
  float spec = pow(max(0.,dot(n,normalize(uLight+vV))),40.)*.22*sh;
  vec3 col = vCol*(amb + d*sh*vec3(.92,.88,.82)) + spec;
  o = vec4(sqrt(min(col,1.)),cover);
}`;

export const SHADOW_VS = `${GRAIN_VERTEX}
out vec2 q;
void main(){ vec3 s,u,w; vec2 r = grain(s,u,w); q = Q[gl_VertexID];
  gl_Position = uVP*vec4(gPos.xyz + s*q.x*r.x + u*q.y*r.y,1.); }`;
export const SHADOW_FS = `#version 300 es
precision mediump float; in vec2 q; void main(){ if (dot(q,q) > 1.) discard; }`;

// The coloured tabletop, with a liquid edge where one chapter meets the next.
export const GROUND_FS = `#version 300 es
precision highp float; precision highp sampler2DShadow;
uniform vec2 uRes; uniform vec3 uGroundA, uGroundB, uCam; uniform vec2 uView; // half-size of the view at z=0
uniform float uEdge, uTime, uTexel, uMotion; uniform mat4 uLightVP; uniform sampler2DShadow uShadow; uniform float uCamZ;
out vec4 o;
void main(){
  vec2 uv = gl_FragCoord.xy/uRes;
  float x = uv.x*uRes.x/uRes.y;
  float open = smoothstep(0.,.12,uEdge)*smoothstep(1.,.88,uEdge)*uMotion;
  float e = uEdge + open*(.016*sin(x*5.+uTime*.9)+.010*sin(x*11.-uTime*1.4)+.006*sin(x*23.+uTime*2.));
  float k = smoothstep(-.5,.5,(e-uv.y)*uRes.y);
  vec3 g = mix(uGroundA,uGroundB,k); g *= g;
  vec3 dir = vec3((uv*2.-1.)*uView, -uCamZ);
  vec3 p = vec3(uCam.xy,uCamZ) + dir*((uCamZ+.62)/uCamZ);
  vec3 s = (uLightVP*vec4(p,1.)).xyz*.5+.5;
  float sh = 0., R = uTexel*7.;
  for (int i=0;i<12;i++){ float a = float(i)*2.39996, r = sqrt((float(i)+.5)/12.)*R; sh += texture(uShadow, vec3(s.xy+vec2(cos(a),sin(a))*r, s.z-.004)); }
  sh /= 12.;
  if (s.x<0.||s.x>1.||s.y<0.||s.y>1.) sh = 1.;
  g *= mix(.56,1.,sh)*(1.02-.16*distance(uv,vec2(.35,.75)));
  o = vec4(sqrt(g),1.);
}`;
