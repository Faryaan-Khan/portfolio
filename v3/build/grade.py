import sys,numpy as np
from post import exr
from PIL import Image
from scipy.ndimage import gaussian_filter as G, zoom
C=exr('city.exr')[...,:3].copy(); D=exr('dist.exr')[...,0].copy(); H,W=D.shape; LON=np.radians((-100,58)); LAT=np.radians((-36,42))
lon=np.linspace(LON[0],LON[1],W)[None,:].repeat(H,0); lat=np.linspace(LAT[1],LAT[0],H)[:,None].repeat(W,1); sx=lon; sy=np.tan(lat)
sky=D>5e4; dist=np.minimum(D,2e4); z=178+np.sin(lat)*dist
rng=np.random.default_rng(3)
def fbm(u,v,oct=6,seed=0,gain=.52):
    r=np.random.default_rng(seed); g=r.random((256,256)); o=0;a=1;t=0
    for k in range(oct):
        x=(u*2**k)%256; y=(v*2**k)%256; i=np.floor(x).astype(int);j=np.floor(y).astype(int); fx=x-i;fy=y-j; fx=fx*fx*(3-2*fx);fy=fy*fy*(3-2*fy); i2=(i+1)%256;j2=(j+1)%256; i%=256;j%=256
        o=o+a*((g[j,i]*(1-fx)+g[j,i2]*fx)*(1-fy)+(g[j2,i]*(1-fx)+g[j2,i2]*fx)*fy); t+=a;a*=gain
    return o/t
def blur(a,s):
    f=max(1,int(s/3)); 
    if f==1: return G(a,(s,s,0))
    h,w=a.shape[0]//f*f,a.shape[1]//f*f; q=a[:h,:w].reshape(h//f,f,w//f,f,3).mean((1,3)); q=G(q,(s/f,s/f,0),mode='nearest'); return np.dstack([zoom(q[...,k],(a.shape[0]/q.shape[0],a.shape[1]/q.shape[1]),order=1) for k in range(3)])[:a.shape[0],:a.shape[1]]
k=W/1100
# cloud deck at 620 m, lit from below by the city
e=np.maximum(sy,.012); e=np.maximum(sy,.0)+.085; u=np.sin(lon)/e*1.1+30; v=np.cos(lon)/e*1.1+30
n=fbm(u*1.7+40,v*1.7+9,6,1); n2=fbm(u*.6+7,v*.6+80,4,2); den=np.clip((n*.75+n2*.75-.56)*2.5,0,1)**1.3
horizon=np.exp(-np.maximum(sy,0)/.16)[...,None]
near=.45*np.exp(-((sx+.647)**2/.02+(sy-.20)**2/.012))[...,None]+.6*np.exp(-((sx+1.174)**2/.03+(sy-.23)**2/.02))[...,None]+.55*np.exp(-((sx)**2/.16+(sy-.42)**2/.06))[...,None]
cloud=np.array((.0035,.0055,.0100))+den[...,None]*(np.array((.010,.0125,.0185))+near*np.array((.040,.050,.068))+horizon*np.array((.050,.031,.017)))
cloud=cloud*(1-horizon*.25)+horizon**1.5*np.array((.034,.024,.019))
fade=np.clip((sy-.005)/.13,0,1)[...,None]; fade=fade*fade*(3-2*fade); hz=np.array((.034,.0245,.0195)); cloud=cloud*fade+hz*(1-fade)
C=np.where(sky[...,None],cloud,C)
# haze: thicker low down, warm near the streets and blue above; drifting banks of mist
bank=fbm(sx*3.2+3,sy*7+11,5,5)
dens=(1/2100)*(1.25*np.exp(-np.maximum(z,0)/170)+.35)*(.55+.9*bank)
T=np.exp(-dens*dist*(1+np.clip(dist/2600-.6,0,3))); T=np.where(sky,1,T)[...,None]
low=np.exp(-np.maximum(z,0)/120)[...,None]
far=np.clip(dist/3200,0,1)[...,None]; low=low+(1-low)*far**1.5; air=np.array((.009,.0135,.022))*(1-low)+np.array((.034,.0245,.0195))*low
C=C*T+air*(1-T)
# light bleeding into wet air
halo=blur(C,2.2*k)*.10+blur(np.minimum(C,6),7*k)*.12+blur(np.minimum(C,6),22*k)*.13+blur(np.minimum(C,6),70*k)*.16
C=C*.86+halo*.62
np.save('plate.npy',C.astype('f2'))
x=C*1.55; x=(x*(2.51*x+.03))/(x*(2.43*x+.59)+.14); x=np.clip(x,0,1)**(1/2.2)
Image.fromarray((x*255+rng.random(x.shape[:2])[...,None]).clip(0,255).astype('uint8')).save('prev.png')
