export const FULLSCREEN = `#version 300 es
void main(){ vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(p * 2. - 1., 0., 1.); }`;

// Movement that belongs to one scene, applied in that scene's own space.
const SCENE_MOTION = `
uniform float uTime, uLevel, uFlip;
uniform vec4 uRipple; // xz in the flood scene, age, strength
uniform vec4 uMover[5]; // maze: each ghost, then the player: place and heading
uniform vec2 uSpeed[5]; uniform float uBeat;
int gId;                 // the grain's number, set before use
// Phones change colour one by one, not all at once.
float lit(float a){ return a > .1 && a < .9 ? smoothstep(-.02,.02, a - uLevel + .1 + (fract(float(gId)*.61803)-.5)*.17) : 0.; }
float wave(vec2 p){
  float w = .055*sin(p.x*2.6+uTime*1.3) + .045*sin(p.y*3.4-uTime*1.05+p.x) + .03*sin((p.x+p.y)*5.-uTime*1.8);
  float d = distance(p, uRipple.xy);
  return w + uRipple.w*.16*sin(d*9.-uRipple.z*9.)*exp(-d*1.3-uRipple.z*1.1);
}
vec3 pace; // how fast the target itself travels, so a grain can keep up with it
vec3 motion(int kind, vec4 q, float a){
  vec3 p = q.xyz; pace = vec3(0.);
  if (kind == 1) {                                  // flood: the river rises over the village and falls back
    float tide = .12 + .11*sin(uTime*.42);
    if (a > .97) p.y += tide + wave(p.xz);          // water
    else if (a > .9) {                              // rescue boat, along the flooded street
      float s = uTime*.23, c = cos(s); p.x += sin(s)*.62; pace.x = c*.143;
      p.y += tide + wave(vec2(sin(s)*.62, 1.5)) + p.x*.02*sin(uTime*1.3);
    } else if (a > .02 && a < .1) {                 // rain
      float t = fract(q.w + uTime*.55); p.y = mix(2.3,tide,smoothstep(.3,1.,t)*(.3+.7*t)); p.x -= t*.12;
    } else p.y += lit(a)*(.1 + .05*abs(sin(uTime*4. + floor(p.x*2.)*1.7)));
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
  } else if (kind == 4 && a > 0.) {                 // maze: everyone runs, and the player eats
    int who = a < .15 ? 4 : int(a*5.+.5)-1;
    vec4 m = uMover[who];
    if (a < .15) {                                  // a dot: q.w is the beat at which it is eaten
      if (q.w > uBeat) return p;
      p = vec3(m.xy, .2) + (p - vec3(p.xy, 0.))*.2;
    } else {
      if (who == 4) {                               // the mouth opens and shuts around the heading
        float r = length(p.xy), t = atan(p.y,p.x), gape = .1 + .62*abs(sin(uTime*9.));
        t = sign(t)*(gape + abs(t)*(1.-gape/3.14159));
        p.xy = r*vec2(cos(t),sin(t)); p.xy = mat2(m.z,m.w,-m.w,m.z)*p.xy;
      } else p.y += .02*sin(uTime*7. + a*20.);
      p.xy += m.xy;
    }
    pace.xy = uSpeed[who];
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
uniform vec2 uTrail;     // where the pointer was a frame ago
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
  ivec2 c = ivec2(gl_FragCoord.xy); gId = c.x + c.y*512;
  float id = gl_FragCoord.x + gl_FragCoord.y*512.;
  float seed = hash(id*.0137), seed2 = hash(id*.0291+3.);
  vec4 P = texelFetch(uPos,c,0), V = texelFetch(uVel,c,0);
  vec4 a = texelFetch(uPosA,c,0), b = texelFetch(uPosB,c,0);
  vec3 A = (uMatA*vec4(motion(uKindA,a,texelFetch(uColA,c,0).a),1.)).xyz; vec3 pA = mat3(uMatA)*pace;
  vec3 B = (uMatB*vec4(motion(uKindB,b,texelFetch(uColB,c,0).a),1.)).xyz; vec3 pB = mat3(uMatB)*pace;
  // The colour boundary sweeps up the screen; a grain changes scene when it passes.
  float m = smoothstep(-.45,.45, uFront - A.y + (seed-.5)*1.1);
  if (uSnap > .5) { oPos = vec4(mix(A,B,step(.5,m)), step(.5,m)); oVel = vec4(0.); return; }
  float mid = 4.*m*(1.-m);
  vec3 T = mix(A,B,m);
  T.z += mid*(seed2*1.6);
  vec3 p = P.xyz, v = V.xyz;
  float k = mix(26.,70.,seed);
  vec3 f = (T-p)*k - (v-mix(pA,pB,m))*mix(6.5,10.5,seed2);
  f += swirl(p*1.1 + seed*.6, uTime*.5)*(mid*9. + .10);
  // Push from the whole stroke, not only where it ended, or a fast pointer leaves ribs.
  vec2 w = uPointer.xy - uTrail;
  vec2 d = p.xy - uTrail - w*clamp(dot(p.xy-uTrail,w)/max(dot(w,w),1e-6),0.,1.);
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

/** Everything about a grain that its four corners share is worked out here, once per grain. */
export const DRESS = `#version 300 es
precision highp float; precision highp int;
layout(location=0) out vec4 oAxis;  // direction and half-length
layout(location=1) out vec4 oCol;
uniform sampler2D uPos, uVel, uColA, uColB, uPosA, uPosB;
uniform vec2 uSize, uFlat;          // grain half-length and flatness for scene A and B
uniform int uKindA, uKindB; uniform float uTime, uLevel; uniform vec3 uLit;
float h1(float n){ return fract(sin(n)*43758.5453); }
float lit(float a, int id){ return a > .1 && a < .9 ? smoothstep(-.02,.02, a - uLevel + .1 + (fract(float(id)*.61803)-.5)*.17) : 0.; }
vec4 tint(int kind, vec4 c, float w, int id, out float size){
  size = 1.;
  if (kind == 1) { float k = lit(c.a,id); c.rgb = mix(c.rgb,uLit,k); size = 1. + .45*k; }
  if (kind == 1 && c.a > .02 && c.a < .1) { float t = fract(w + uTime*.55); size = smoothstep(.45,.55,t)*(1.-smoothstep(.96,1.,t))*.8; }
  if (kind == 1 && c.a > .97) size = 1.55;
  if (kind == 5 && c.a > 0.) size = .35 + 1.5*smoothstep(.55,1.,fract(c.a*3.-uTime*.35));
  if (kind == 3 && c.a > 0.) { float t = fract(c.a+uTime*.09); size = sin(t*3.14159)*(1.-t*.5); }
  return c;
}
void main(){
  ivec2 c = ivec2(gl_FragCoord.xy); int id = c.x + c.y*512; float n = float(id);
  float m = texelFetch(uPos,c,0).w; vec3 v = texelFetch(uVel,c,0).xyz;
  float seed = h1(n*.0137+1.), th = h1(n*.0173+2.)*6.28318, z = h1(n*.0119+5.)*2.-1.;
  z *= 1. - .8*mix(uFlat.x,uFlat.y,m);
  vec3 axis = normalize(vec3(cos(th),sin(th),z));
  float s = length(v);
  axis = normalize(mix(axis, v/max(s,1e-3), .85*smoothstep(.6,4.,s)) + 1e-4);
  float za, zb;
  vec4 ca = tint(uKindA,texelFetch(uColA,c,0),texelFetch(uPosA,c,0).w,id,za), cb = tint(uKindB,texelFetch(uColB,c,0),texelFetch(uPosB,c,0).w,id,zb);
  oAxis = vec4(axis, mix(uSize.x,uSize.y,m)*(.8+.45*seed)*mix(za,zb,m));
  oCol = vec4(mix(ca.rgb,cb.rgb,m)*sqrt(.86+.22*seed), 1.);
}`;

/** How much light reaches each grain. */
export const LIGHTING = `#version 300 es
precision highp float; precision highp sampler2DShadow;
uniform sampler2D uPos, uAxis; uniform sampler2DShadow uShadow; uniform mat4 uLightVP; uniform float uTexel; uniform vec3 uLight;
out vec4 o;
void main(){
  ivec2 c = ivec2(gl_FragCoord.xy);
  vec3 l = (uLightVP*vec4(texelFetch(uPos,c,0).xyz + uLight*texelFetch(uAxis,c,0).w*.36,1.)).xyz*.5+.5;
  float s = 0.;
  for (int i=0;i<8;i++){ float a = float(i)*2.39996, r = sqrt((float(i)+.5)/8.)*1.6; s += texture(uShadow, l - vec3(vec2(cos(a),sin(a))*r*uTexel,.0016)); }
  o = vec4(s/8.,0.,0.,1.);
}`;

const GRAIN_VERTEX = `#version 300 es
precision highp float; precision highp int;
#define GRAIN (gl_VertexID >> 2)   // four corners each, all in one call
uniform sampler2D uPos, uAxis;
uniform mat4 uVP;
uniform vec3 uEye;       // xyz of the camera, or the light direction when uOrtho is 1
uniform float uOrtho, uGrow;
const vec2 Q[4] = vec2[4](vec2(-1,-1),vec2(1,-1),vec2(-1,1),vec2(1,1));
vec3 side, up, view; vec2 r, corner; ivec2 cell;
vec3 place(){
  cell = ivec2(GRAIN % 512, GRAIN / 512); corner = Q[gl_VertexID & 3];
  vec3 p = texelFetch(uPos,cell,0).xyz; vec4 a = texelFetch(uAxis,cell,0);
  view = uOrtho > .5 ? uEye : normalize(uEye - p);
  side = normalize(cross(a.xyz,view)+1e-5); up = cross(view,side);
  float L = a.w*uGrow, R = L*.36;
  r = vec2(R, mix(R,L,abs(dot(a.xyz,up))));
  return p + side*corner.x*r.x + up*corner.y*r.y;
}`;

export const GRAIN_VS = `${GRAIN_VERTEX}
uniform sampler2D uCol, uShade;
out vec2 q; flat out vec3 vCol; flat out vec3 vS; flat out vec3 vU; flat out vec3 vV; flat out float vShade; flat out float vRatio;
void main(){
  gl_Position = uVP*vec4(place(),1.);
  q = corner; vS = side; vU = up; vV = view; vRatio = r.x/max(r.y,1e-6);
  vec3 c = texelFetch(uCol,cell,0).rgb; vCol = c*c;      // to linear, near enough
  vShade = texelFetch(uShade,cell,0).r;
}`;

export const GRAIN_FS = `#version 300 es
precision highp float;
in vec2 q; flat in vec3 vCol; flat in vec3 vS; flat in vec3 vU; flat in vec3 vV; flat in float vShade; flat in float vRatio;
uniform vec3 uLight, uBounce;
out vec4 o;
void main(){
  float r2 = dot(q,q); float aa = fwidth(r2);
  float cover = 1.-smoothstep(1.-aa,1.+aa*.2,r2);
  if (cover < .05) discard;
  vec3 n = normalize(vS*q.x + vU*q.y*vRatio + vV*sqrt(max(0.,1.-r2)));
  float sh = vShade;
  float d = max(0.,dot(n,uLight)*.8+.2);
  vec3 amb = mix(uBounce,vec3(1.),.5+.35*n.y)*.5;
  float spec = pow(max(0.,dot(n,normalize(uLight+vV))),40.)*.22*sh;
  vec3 col = vCol*(amb + d*sh*vec3(.92,.88,.82)) + spec;
  o = vec4(sqrt(min(col,1.)),cover);
}`;

export const SHADOW_VS = `${GRAIN_VERTEX}
out vec2 q;
void main(){ gl_Position = uVP*vec4(place(),1.); q = corner; }`;
export const SHADOW_FS = `#version 300 es
precision mediump float; in vec2 q; void main(){ if (dot(q,q) > 1.) discard; }`;
