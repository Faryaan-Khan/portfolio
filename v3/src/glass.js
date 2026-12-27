// Rain on the window. Works in metres on the pane; bends the view of the city through every drop.
export const glassVert=`varying vec3 vW,vTan; varying vec2 vP; uniform vec2 uSize; void main(){ vP=uv*uSize; vTan=normalize(mat3(modelMatrix)*vec3(1.,0.,0.)); vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`;
export const glassFrag=`precision highp float; varying vec3 vW,vTan; varying vec2 vP;
uniform sampler2D tCity; uniform float uT,uFog,uGain,uWarm; uniform vec4 uF;
float h1(vec2 p){ p=fract(p*vec2(234.34,435.35)); p+=dot(p,p+34.23); return fract(p.x*p.y); }
vec2 h2(vec2 p){ float n=h1(p); return vec2(n,h1(p+n*7.13+1.7)); }
// sliding drops: x = bead height, y = the clean track it leaves
vec2 slide(vec2 p,float t){
  p*=vec2(9.,2.6); float col=floor(p.x); float sp=.35+.9*h1(vec2(col,3.1)); p.y+=t*sp*.55+h1(vec2(col,9.7))*9.;
  vec2 id=vec2(col,floor(p.y)); vec2 r=h2(id+.31); vec2 st=vec2(fract(p.x)-.5,fract(p.y));
  if(r.x<.42) return vec2(0.);
  float ph=fract(t*sp*.21+r.y); float y=.12+.62*(1.-smoothstep(.0,.82,ph)*.9); 
  float x=(r.x-.7)*.9+sin(p.y*7.+r.y*20.)*.05; vec2 d=(st-vec2(x,y))*vec2(1.,3.46); float rad=.10+.09*r.y;
  float bead=smoothstep(rad,rad*.25,length(d));
  float above=smoothstep(y-.01,y+.03,st.y); float w=rad*.62*(1.-.55*(st.y-y)); float track=smoothstep(w,w*.35,abs(st.x-x))*above*smoothstep(1.,.55,st.y);
  float k=fract(st.y*9.)-.5; float bits=smoothstep(.24,.05,length(vec2((st.x-x)*2.6,k*.9)))*above*step(.35,h1(vec2(floor(st.y*9.),r.x*99.)))*smoothstep(1.,.6,st.y);
  return vec2(max(bead,bits*.45),max(track,bead));
}
float dots(vec2 p,float t){ p*=30.; vec2 id=floor(p), st=fract(p)-.5; vec2 r=h2(id); float life=fract(t*.05+r.x*7.); float a=smoothstep(0.,.05,life)*smoothstep(1.,.35,life);
  return smoothstep(.10+.24*r.y,.02,length(st-(r-.5)*.55))*a*step(.60,h1(id+4.4)); }
vec2 wet(vec2 p){ vec2 a=slide(p,uT), b=slide(p*1.83+7.3,uT*1.15); float s=dots(p,uT); return vec2(max(max(a.x,b.x*.8),s*.55),clamp(a.y+b.y*.8,0.,1.)); }
vec3 city(vec3 d,float lod){ d=normalize(d); vec2 q=vec2(atan(d.x,-d.z),asin(clamp(d.y,-1.,1.))); vec2 uv=vec2((q.x-uF.x)/(uF.y-uF.x),(q.y-uF.z)/(uF.w-uF.z)); return textureLod(tCity,clamp(uv,.002,.998),lod).rgb; }
void main(){
  vec3 dir=normalize(vW-cameraPosition); vec2 p=vP+vTan.z*3.7; float dist=length(vW-cameraPosition);
  vec2 e=vec2(.0013+dist*.0013,0.); vec2 c=wet(p); vec2 n=vec2(wet(p+e.xy).x-c.x,wet(p+e.yx).x-c.x)/e.x*.010;
  float mist=uFog*(1.-c.y)*(.75+.25*sin(p.x*1.3+p.y*2.1)); float lod=mix(.0,3.4,mist)*(1.-smoothstep(.1,.5,c.x));
  float far=smoothstep(1.6,6.,dist); n*=mix(1.,.07,far); n*=min(1.,.42/max(length(n),1e-4)); vec3 d2=normalize(dir-vTan*n.x-vec3(0.,n.y,0.)); lod+=c.x*mix(1.2,2.6,far); c.x*=mix(1.,.16,far); vec3 col=city(d2,lod);
  col*=1.-.30*smoothstep(.02,.2,c.x)*(1.-smoothstep(.2,.7,c.x))*(1.-far); col+=city(dir,4.5)*c.x*mix(.30,.16,far);
  col+=mist*city(dir,5.5)*.10; float fr=pow(1.-abs(dot(dir,cross(vTan,vec3(0.,1.,0.)))),4.); col*=1.-.5*fr;
  col+=vec3(1.,.55,.26)*uWarm*.006*smoothstep(3.2,5.,vW.y);
  gl_FragColor=vec4(col*uGain,1.);
}`;
