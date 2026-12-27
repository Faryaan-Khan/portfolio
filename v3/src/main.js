import * as THREE from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {EffectComposer} from 'three/examples/jsm/postprocessing/EffectComposer.js';
import {RenderPass} from 'three/examples/jsm/postprocessing/RenderPass.js';
import {ShaderPass} from 'three/examples/jsm/postprocessing/ShaderPass.js';
import {UnrealBloomPass} from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import {glassVert,glassFrag} from './glass.js';
import {Score} from './score.js';
import SCREENS from './screens.json';

const $=q=>document.querySelector(q), A=import.meta.env.BASE_URL+'a/';
const phone=matchMedia('(pointer:coarse)').matches, calm=matchMedia('(prefers-reduced-motion:reduce)').matches, still=new URLSearchParams(location.search).has('still');
const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x)), ss=(a,b,x)=>{x=clamp((x-a)/(b-a));return x*x*(3-2*x)}, mix=(a,b,t)=>a+(b-a)*t;
document.body.classList.add('locked'); history.scrollRestoration='manual'; scrollTo(0,0);

const canvas=$('#view'); let R;
try{ R=new THREE.WebGLRenderer({canvas,antialias:false,powerPreference:'high-performance',preserveDrawingBuffer:still}); }
catch{ $('#load').textContent='This browser cannot draw 3D. Please open the page in a current version of Chrome, Edge, Safari or Firefox.'; throw new Error('no webgl2'); }
R.toneMapping=THREE.NoToneMapping; R.outputColorSpace=THREE.LinearSRGBColorSpace;
let scaleQ=phone?1.25:1.5;
const scene=new THREE.Scene(); scene.background=new THREE.Color(0); const cam=new THREE.PerspectiveCamera(40,1,.05,60);

// ---------- the city: one large render, with live screens drawn into it ----------
const D2R=Math.PI/180, FR=[-100*D2R,58*D2R,-36*D2R,42*D2R]; // the render covers this much of the horizon
const cityScene=new THREE.Scene(), cityCam=new THREE.PerspectiveCamera();
const cw=phone?2560:4096, cityRT=new THREE.WebGLRenderTarget(cw,Math.round(cw*78/158),{type:THREE.HalfFloatType,generateMipmaps:true,minFilter:THREE.LinearMipmapLinearFilter,depthBuffer:false}); cityRT.texture.anisotropy=4;
const plateU={t:{value:null},uT:{value:0},uFlash:{value:0},uLift:{value:1}};
const plate=new THREE.Mesh(new THREE.PlaneGeometry(2,2),new THREE.ShaderMaterial({uniforms:plateU,depthTest:false,depthWrite:false,vertexShader:`varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}`,
fragmentShader:`varying vec2 u;uniform sampler2D t;uniform float uT,uFlash,uLift; float h(vec2 p){p=fract(p*vec2(234.34,435.35));p+=dot(p,p+34.23);return fract(p.x*p.y);}
void main(){ vec3 c=texture2D(t,u).rgb; c=c*c*c*6.; float l=max(c.r,max(c.g,c.b));
  // a few windows change, distant ones shimmer in the rain
  vec2 g=floor(u*vec2(900.,570.)); float r=h(g); float tw=step(.965,r)*smoothstep(.35,.8,sin(uT*(.12+r*.2)+r*90.)); c*=1.-.8*tw*step(.12,l)*step(u.y,.62);
  c*=1.+.10*sin(uT*5.+r*60.)*smoothstep(.36,.44,u.y)*step(u.y,.47);
  float sky=smoothstep(.47,.62,u.y)*(1.-smoothstep(.15,.5,l)); c+=c*uFlash*sky*7.+vec3(.05,.065,.095)*uFlash*sky; gl_FragColor=vec4(c*uLift,1.);}`})); plate.frustumCulled=false; plate.renderOrder=-1; cityScene.add(plate);

// a screen is a canvas shown on a building: adverts first, then static, then the name
const panels=SCREENS.map((s,i)=>{
  const c=document.createElement('canvas'); c.width=s.w; c.height=s.h; const tex=new THREE.CanvasTexture(c); tex.generateMipmaps=true; tex.minFilter=THREE.LinearMipmapLinearFilter; tex.anisotropy=8; tex.colorSpace=THREE.SRGBColorSpace;
  const g=new THREE.BufferGeometry(); g.setAttribute('position',new THREE.Float32BufferAttribute(s.p.flat(),3)); g.setAttribute('uv',new THREE.Float32BufferAttribute([0,0,1,0,1,1,0,1],2)); g.setIndex([0,1,2,0,2,3]);
  const u={t:{value:tex},uK:{value:0},uT:{value:0},uSeed:{value:i*3.7+1},uF:{value:new THREE.Vector4(...FR)},uRes:{value:new THREE.Vector2(s.w,s.h)}};
  const m=new THREE.Mesh(g,new THREE.ShaderMaterial({uniforms:u,side:THREE.DoubleSide,depthTest:false,depthWrite:false,transparent:true,vertexShader:`varying vec2 u;uniform vec4 uF;void main(){u=uv;vec3 d=normalize(position);vec2 q=vec2(atan(d.x,-d.z),asin(d.y));gl_Position=vec4((q.x-uF.x)/(uF.y-uF.x)*2.-1.,(q.y-uF.z)/(uF.w-uF.z)*2.-1.,0.,1.);}`,
  fragmentShader:`varying vec2 u;uniform sampler2D t;uniform float uK,uT,uSeed;uniform vec2 uRes; float h(vec2 p){p=fract(p*vec2(234.34,435.35)+uSeed);p+=dot(p,p+34.23);return fract(p.x*p.y);}
  void main(){ float tm=floor(uT*18.);
    vec2 q=u; vec3 ad=mix(vec3(.02,.05,.11),vec3(.36,.09,.05),smoothstep(.2,.8,q.y+.35*sin(uT*.35+uSeed+q.x*2.)))+vec3(.55,.42,.25)*smoothstep(.22,.0,abs(length(q-vec2(.5+.2*sin(uT*.3),.5))-.28))*.7;
    // uK: 0 adverts, 0..1 they fail, 1..2 the name comes up
    float cut=step(h(vec2(floor(q.y*14.),tm)),uK*1.35-.2); vec3 noise=vec3(h(floor(q*uRes/6.)+tm))*vec3(.32,.38,.46)*step(.5,h(vec2(floor(q.y*40.),tm)));
    vec3 c=mix(ad,noise,cut*step(uK,.98)); if(uK>=.98) c=vec3(0.);
    float on=clamp(uK-1.,0.,1.); float roll=step(h(vec2(floor(q.y*9.),tm+3.)),on*1.5-.1); vec2 off=vec2((h(vec2(floor(q.y*22.),tm))-.5)*.16*(1.-on),0.); vec3 name=texture2D(t,q+off).rgb; c=mix(c,name*vec3(1.,.93,.80)*1.15+vec3(.012,.013,.016),roll*step(.98,uK));
    vec2 led=fract(q*uRes/4.); c*=.75+.25*smoothstep(.5,.25,length(led-.5)); vec2 b=step(.012,q)*step(q,vec2(.988)); gl_FragColor=vec4(c*b.x*b.y*1.15,1.);}`})); m.frustumCulled=false; cityScene.add(m); return{c,tex,u,s};
});
function drawNames(){ for(const {c,tex,s} of panels){ const x=c.getContext('2d'); x.fillStyle='#000'; x.fillRect(0,0,s.w,s.h); x.fillStyle='#fff'; x.textAlign='center'; x.textBaseline='middle';
  const fit=(t,w,h)=>{let z=h; x.font=`700 ${z}px 'Archivo Variable',Arial`; z*=Math.min(1,w/x.measureText(t).width); x.font=`700 ${z}px 'Archivo Variable',Arial`; return z};
  x.fontStretch='expanded';
  if(s.h>s.w*1.5){ x.save(); x.translate(s.w/2,s.h/2); x.rotate(-Math.PI/2); fit('FARYAAN KHAN',s.h*.88,s.w*.66); x.fillText('FARYAAN KHAN',0,s.w*.02); x.restore(); }
  else { const z=fit('FARYAAN',s.w*.86,s.h*.42); x.fillText('FARYAAN',s.w/2,s.h/2-z*.52); x.fillText('KHAN',s.w/2,s.h/2+z*.52); }
  tex.needsUpdate=true; } }

// ---------- the room ----------
const glassU={tCity:{value:cityRT.texture},uT:{value:0},uFog:{value:.5},uGain:{value:1},uWarm:{value:1},uF:{value:new THREE.Vector4(...FR)},uSize:{value:new THREE.Vector2(16,5)}};
const glass=new THREE.Mesh(new THREE.PlaneGeometry(16,5),new THREE.ShaderMaterial({uniforms:glassU,vertexShader:glassVert,fragmentShader:glassFrag})); glass.position.set(0,2.5,0); scene.add(glass);
const side=new THREE.Mesh(new THREE.PlaneGeometry(10.5,5),new THREE.ShaderMaterial({uniforms:{...glassU,uSize:{value:new THREE.Vector2(10.5,5)}},vertexShader:glassVert,fragmentShader:glassFrag})); side.position.set(-8,2.5,5.25); side.rotation.y=Math.PI/2; scene.add(side);
const bake={uA:{value:null},uB:{value:null},uKA:{value:1},uKB:{value:0}};
const LOOK={plaster:[.8,0],ceiling:[.9,0],walnut:[.42,0],blackmetal:[.35,.6],brass:[.30,1],lacquer:[.05,0],leather:[.42,0],rug:[.95,0],stone:[.32,0],ivory:[.3,0],glass:[.04,0],glow:[1,0]};
function baked(name){ const [rough,metal]=LOOK[name]||[.7,0]; const m=new THREE.MeshStandardMaterial({color:metal?(name=='brass'?0xc08a48:0x222226):0x000000,roughness:rough,metalness:metal,envMapIntensity:name=='rug'||name=='plaster'||name=='ceiling'?0:1});
  m.onBeforeCompile=s=>{Object.assign(s.uniforms,bake); s.vertexShader='varying vec2 vL;\n'+s.vertexShader.replace('#include <uv_vertex>','#include <uv_vertex>\nvL=uv;'); s.fragmentShader='varying vec2 vL;uniform sampler2D uA,uB;uniform float uKA,uKB;\n'+s.fragmentShader.replace('#include <emissivemap_fragment>','vec3 la=texture2D(uA,vL).rgb,lb=texture2D(uB,vL).rgb;totalEmissiveRadiance+=la*la*uKA*AK+lb*lb*uKB*BK;'.replace('AK','float('+BAKE[0]+')').replace('BK','float('+BAKE[1]+')'));}; return m; }
let BAKE=[1,1];
const paintU={value:.1};
// polished black stone: a mirror whose reflection softens, with honed joints and faint veins
const mirRT=new THREE.WebGLRenderTarget(512,512,{type:THREE.HalfFloatType,generateMipmaps:true,minFilter:THREE.LinearMipmapLinearFilter,samples:0}); const mirCam=new THREE.PerspectiveCamera();
const floorU={t:{value:mirRT.texture},m:{value:new THREE.Matrix4()},uRes:{value:new THREE.Vector2(1,1)}};
const floor=new THREE.Mesh(new THREE.PlaneGeometry(16,10.6),new THREE.ShaderMaterial({uniforms:floorU,vertexShader:`uniform mat4 m;varying vec4 p;varying vec3 w;void main(){vec4 q=modelMatrix*vec4(position,1.);w=q.xyz;p=m*q;gl_Position=projectionMatrix*viewMatrix*q;}`,
fragmentShader:`uniform sampler2D t;varying vec4 p;varying vec3 w; float h(vec2 p){p=fract(p*vec2(234.34,435.35));p+=dot(p,p+34.23);return fract(p.x*p.y);} float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
void main(){ vec2 uv=p.xy/p.w; vec3 v=normalize(cameraPosition-w); vec2 q=w.xz; float f=n(q*1.1)+.5*n(q*2.7+3.)+.25*n(q*6.1); float vein=smoothstep(.05,.0,abs(f-.92))*.6+smoothstep(.02,.0,abs(f-.70))*.4;
  vec2 cell=vec2(q.x,q.y)/1.6; vec2 g=abs(fract(cell)-.5); float joint=smoothstep(.4965,.4985,max(g.x,g.y)); vec2 wob=vec2(n(q*3.)-.5,n(q*3.+9.)-.5)*.0025; float rough=1.2+1.5*n(q*.8+2.)+joint*2.;
  vec3 r=textureLod(t,uv+wob,rough).rgb*.62+textureLod(t,uv+wob,rough+2.).rgb*.38; float fr=.09+.75*pow(1.-max(v.y,0.),4.); vec3 c=r*fr*(1.-.5*joint)+vec3(.0016,.0018,.0022)*(1.+vein*5.); gl_FragColor=vec4(c,1.);}`})); floor.rotation.x=-Math.PI/2; floor.position.set(0,0,5.3); scene.add(floor);
const fill=new THREE.HemisphereLight(0x5a6b86,0x2a1a10,.10), rimL=new THREE.SpotLight(0xb4ccff,0,14,.7,.8,1.2), rimR=new THREE.SpotLight(0xffc890,0,14,.7,.8,1.2); rimL.position.set(-3.0,4.2,-.9); rimR.position.set(3.4,3.6,-.9);
let hero; const heroAt=new THREE.Vector3(0,0,1.35); for(const l of[rimL,rimR]){l.target.position.set(0,1.3,1.35); scene.add(l,l.target);} scene.add(fill);

// ---------- film finish ----------
const comp=new EffectComposer(R,new THREE.WebGLRenderTarget(4,4,{type:THREE.HalfFloatType,samples:phone?2:4})); comp.addPass(new RenderPass(scene,cam)); const bloom=new UnrealBloomPass(new THREE.Vector2(256,256),.34,.75,.62); comp.addPass(bloom);
const fin=new ShaderPass({uniforms:{tDiffuse:{value:null},uT:{value:0},uFade:{value:1},uAsp:{value:1},uExp:{value:1.5}},vertexShader:`varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}`,fragmentShader:`varying vec2 u;uniform sampler2D tDiffuse;uniform float uT,uFade,uAsp,uExp; float h(vec2 p){p=fract(p*vec2(234.34,435.35));p+=dot(p,p+34.23);return fract(p.x*p.y);}
void main(){ vec2 d=u-.5; float r=dot(d,d); vec2 o=d*r*.006; vec3 c=vec3(texture2D(tDiffuse,u+o).r,texture2D(tDiffuse,u).g,texture2D(tDiffuse,u-o).b)*uExp;
  float l=dot(c,vec3(.2126,.7152,.0722)); c=mix(vec3(l),c,1.12); c=mix(c,c*vec3(.86,.99,1.16),smoothstep(.16,.0,l)); c*=1.-1.0*r;
  c=(c*(2.51*c+.03))/(c*(2.43*c+.59)+.14); c=pow(clamp(c,0.,1.),vec3(1./2.2)); c=smoothstep(-.012,1.02,c);
  float g=h(u*vec2(1920.,1080.)+fract(uT)*91.7)-.5; c+=g*.034*(1.-l*.6); gl_FragColor=vec4(c*uFade,1.);}`}); comp.addPass(fin);

// ---------- camera path. s runs 0..1 with the scroll ----------
//      s     position             look at               lens
const K=[[0  ,[-5.60,1.62, .80],[-12.4,2.60,-3.0], 44],
         [.13,[-4.40,1.62, .95],[-8.2,2.45,-5.2],  46],
         [.25,[-2.60,1.58,2.3 ],[-2.6,2.20,-6.0],  49],
         [.36,[-1.10,1.42,5.4 ],[-.55,2.02,-3.0],  50],
         [.47,[ .00,1.28,7.4 ],[-.45,2.04,-3.0],   50],
         [.58,[ .15,1.26,7.8 ],[-.40,2.02,-3.0],   50],
         [.69,[1.15,1.55,7.6 ],[5.0,2.00,1.8],  48],
         [.80,[3.30,1.78,6.3 ],[8.0,1.98,4.75], 46],
         [.90,[4.25,1.92,4.95],[8.0,2.02,4.75], 44],
         [1  ,[4.70,1.98,4.80],[8.0,2.05,4.75], 42]];
const px=K.map(k=>k[0]); function hermite(get,s){ let i=0; while(i<K.length-2&&s>px[i+1])i++; const a=px[i],b=px[i+1],t=clamp((s-a)/(b-a)); const v=j=>get(K[clamp(j,0,K.length-1)]), x=j=>px[clamp(j,0,K.length-1)];
  const sl=j=>j<=0||j>=K.length-1?0:(v(j+1)-v(j-1))/(x(j+1)-x(j-1)); const m0=sl(i)*(b-a),m1=sl(i+1)*(b-a),t2=t*t,t3=t2*t; return (2*t3-3*t2+1)*v(i)+(t3-2*t2+t)*m0+(-2*t3+3*t2)*v(i+1)+(t3-t2)*m1; }
const look=new THREE.Vector3(), ptr={x:0,y:0,tx:0,ty:0}; let asp=1;
function shot(s,t){
  const p=[0,1,2].map(i=>hermite(k=>k[1][i],s)), l=[0,1,2].map(i=>hermite(k=>k[2][i],s)); let f=hermite(k=>k[3],s);
  const tall=clamp((1.5-asp)/1.0); if(tall>0){ f=mix(f,f*1.42,tall); const near=ss(.74,.92,s); p[0]=mix(p[0],p[0]-near*2.1,tall); }
  const br=calm?0:1; cam.position.set(p[0]+Math.sin(t*.31)*.012*br+ptr.x*.10,p[1]+Math.sin(t*.43+1)*.009*br-ptr.y*.04,p[2]); look.set(l[0]+ptr.x*.9,l[1]-ptr.y*.45,l[2]); cam.fov=f; cam.lookAt(look); cam.updateProjectionMatrix();
}
const lines=[...document.querySelectorAll('.line')].map(e=>({e,a:+e.dataset.in,b:+e.dataset.out}));
let score,last=0,sNow=0,entered=false,intro=0,flash=0,nextFlash=9,cityAge=1,ready=false;
function flashAt(t,dt){ if(calm)return 0; nextFlash-=dt; if(nextFlash<0){flash=1;nextFlash=16+Math.random()*14;score?.thunder();} flash*=Math.exp(-dt*1.5); return flash; }
const V=new THREE.Vector3(), Q=new THREE.Matrix4();
function draw(s,t,dt){
  shot(s,t); const name=0;
  panels.forEach((p,i)=>{p.u.uK.value=clamp(ss(.29+i*.009,.37+i*.009,s)+ss(.42+i*.008,.47+i*.008,s),0,2);p.u.uT.value=t;});
  plateU.uT.value=t; plateU.uFlash.value=flashAt(t,dt); glassU.uT.value=t*(calm?.15:1); glassU.uFog.value=mix(.62,.16,ss(.06,.40,s)); const pic=ss(.79,.88,s);
  bake.uKB.value=pic*1.0; bake.uKA.value=mix(1.25,.6,pic); paintU.value=mix(.05,1,pic); rimL.intensity=44; rimR.intensity=9*(1+ss(.42,.48,s)*1.4); glassU.uGain.value=mix(1,.6,pic);
  cityAge+=dt; if(cityAge>(phone?.05:.033)||still){cityAge=0; R.setRenderTarget(cityRT); R.render(cityScene,cityCam);}
  // floor mirror
  mirCam.copy(cam); mirCam.position.set(cam.position.x,-cam.position.y,cam.position.z); mirCam.up.set(0,-1,0); mirCam.lookAt(look.x,-look.y,look.z); mirCam.updateMatrixWorld(); mirCam.projectionMatrix.copy(cam.projectionMatrix); 
  Q.set(.5,0,0,.5,0,.5,0,.5,0,0,.5,.5,0,0,0,1); floorU.m.value.copy(Q).multiply(mirCam.projectionMatrix).multiply(mirCam.matrixWorldInverse); floor.visible=false; R.setRenderTarget(mirRT); R.render(scene,mirCam); floor.visible=true;
  fin.uniforms.uT.value=calm?.3:t; fin.uniforms.uAsp.value=asp; fin.uniforms.uFade.value=intro*(1-ss(.975,1,s)*.0); R.setRenderTarget(null); comp.render();
  for(const{e,a,b}of lines){ const o=ss(a,a+.025,s)*(1-ss(b-.025,b,s))*(entered?1:0); e.style.opacity=o; e.style.visibility=o>.01?'visible':'hidden'; }
}
function size(){ const w=innerWidth,h=canvas.clientHeight||innerHeight; asp=w/h; const pr=Math.min(devicePixelRatio||1,scaleQ); R.setPixelRatio(pr); R.setSize(w,h,false); comp.setPixelRatio(pr); comp.setSize(w,h); cam.aspect=asp; const m=phone?.4:.5; mirRT.setSize(Math.round(w*pr*m),Math.round(h*pr*m)); }
let slow=0; const maxS=()=>document.documentElement.scrollHeight-innerHeight;
function frame(ms){ const t=ms/1000,dt=Math.min(.05,t-last||.016),raw=t-last; last=t; const target=clamp(scrollY/Math.max(1,maxS())); sNow+=(target-sNow)*(1-Math.exp(-dt*(calm?9:2.6))); ptr.x+=(ptr.tx-ptr.x)*(1-Math.exp(-dt*2.2)); ptr.y+=(ptr.ty-ptr.y)*(1-Math.exp(-dt*2.2));
  if(entered) intro=Math.min(1,intro+dt/2.6); draw(sNow,t,dt); score?.at(sNow);
  slow=raw>.030?slow+1:Math.max(0,slow-1); if(slow>45&&scaleQ>.7){scaleQ*=.82;slow=0;size();} requestAnimationFrame(frame); }
addEventListener('pointermove',e=>{ptr.tx=(e.clientX/innerWidth-.5)*2;ptr.ty=(e.clientY/innerHeight-.5)*2;},{passive:true}); addEventListener('resize',size);

// ---------- loading ----------
const say=t=>$('#load').textContent=t; const tl=new THREE.TextureLoader(), gl=new GLTFLoader();
const tex=(f,srgb)=>tl.loadAsync(A+f).then(t=>{t.colorSpace=srgb?THREE.SRGBColorSpace:THREE.NoColorSpace;t.anisotropy=8;return t});
(async()=>{
  const meta=await fetch(A+'meta.json').then(r=>r.json()); BAKE=meta.bake;
  const [pl,a,b,paint,room,man]=await Promise.all([tex(phone?'city-phone.webp':'city.webp'),tex('light-a.webp'),tex('light-b.webp'),tex('painting.webp',true),gl.loadAsync(A+'room.glb'),gl.loadAsync(A+'hero.glb'),document.fonts.load("700 60px 'Archivo Variable'",'FARYAAN')]);
  for(const t of[a,b]){t.flipY=false;} pl.minFilter=THREE.LinearFilter; pl.generateMipmaps=false; plateU.t.value=pl; bake.uA.value=a; bake.uB.value=b; drawNames();
  room.scene.traverse(o=>{ if(o.isMesh) o.material=baked(o.material.name); }); scene.add(room.scene);
  const pm=new THREE.Mesh(new THREE.PlaneGeometry(2.9,1.9),new THREE.MeshBasicMaterial({map:paint})); pm.onBeforeRender=()=>pm.material.color.setScalar(paintU.value*.42); pm.position.set(7.885,2.05,4.75); pm.rotation.y=-Math.PI/2; scene.add(pm);
  hero=man.scene; hero.scale.setScalar(1.07); hero.position.copy(heroAt); hero.rotation.y=Math.PI; hero.traverse(o=>{ if(!o.isMesh)return; const m=o.material; const cloth=/outfit/.test(m.name); m.envMapIntensity=cloth?.12:.5; if(cloth) m.roughness=.95; if(m.transparent||/hair/.test(m.name)){m.transparent=false;m.alphaTest=.42;m.side=THREE.DoubleSide;m.alphaToCoverage=true;} }); scene.add(hero);
  size(); draw(.45,1,0); // one frame first, so the city is ready for the reflections
  const cr=new THREE.WebGLCubeRenderTarget(256,{type:THREE.HalfFloatType}), cc=new THREE.CubeCamera(.1,50,cr); cc.position.set(1.6,1.5,3.6); hero.visible=false; cc.update(R,scene); hero.visible=true; const env=new THREE.PMREMGenerator(R).fromCubemap(cr.texture).texture; room.scene.traverse(o=>{if(o.isMesh)o.material.envMap=env}); hero.traverse(o=>{if(o.isMesh){o.material.envMap=env;o.material.needsUpdate=true}});
  ready=true; document.documentElement.dataset.ready=1; say(''); $('#load').hidden=true; $('#go').hidden=false;
  if(still){ entered=true; intro=1; $('#gate').remove(); $('#bars').style.display=''; window.__shot=(s,t=20)=>{nextFlash=99;for(let i=0;i<2;i++)draw(s,t+i*.03,0);}; return; }
  intro=0; requestAnimationFrame(frame);
})().catch(e=>{console.error(e); say('The scene did not load. Check your connection and reload the page.');});
$('#go').addEventListener('click',e=>{ const b=e.target.closest('button'); if(!b)return; const on=b.dataset.sound==='1'; score=new Score(A,on); entered=true; document.body.classList.remove('locked'); $('#gate').classList.add('off'); $('#gate').inert=true; const m=$('#mute'); m.hidden=false; const lab=()=>m.textContent=score.on?'Sound off':'Sound on'; lab(); m.onclick=()=>{score.toggle();lab();}; });
