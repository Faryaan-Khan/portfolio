"""Original sound for the shot, made from scratch: rain on glass, a low drone, a pulse, one hit, one piano figure, far thunder."""
import numpy as np, subprocess, sys
from scipy.signal import butter,sosfilt,fftconvolve
SR=44100; r=np.random.default_rng(5); t_=lambda s:np.arange(int(s*SR))/SR
def bp(x,lo=None,hi=None,o=2):
    if lo: x=sosfilt(butter(o,lo,'hp',fs=SR,output='sos'),x)
    if hi: x=sosfilt(butter(o,hi,'lp',fs=SR,output='sos'),x)
    return x
def room(d,seed,dark=3500): n=t_(d); return bp(np.random.default_rng(seed).normal(size=len(n))*np.exp(-n*6.9/d),120,dark)
def st(f): return np.stack([f(0),f(1)])
def wet(x,d,m,dark=3000): 
    y=np.stack([fftconvolve(x[c],room(d,40+c,dark)) for c in(0,1)]); y/=np.abs(y).max()+1e-9; z=np.zeros_like(y); z[:,:x.shape[1]]=x/ (np.abs(x).max()+1e-9); return z*(1-m)+y*m
def loop(x,f=2.0):
    n=int(f*SR); a=np.sqrt(np.linspace(0,1,n)); x=x.copy(); h=x[:,:n]*a+x[:,-n:]*a[::-1]; return np.concatenate([h,x[:,n:-n]],1)
def save(n,x,peak=.8):
    x=x/np.abs(x).max()*peak; subprocess.run(['ffmpeg','-y','-loglevel','error','-f','f32le','-ar',str(SR),'-ac','2','-i','-','-b:a','112k','/tmp/kl/site/public/a/'+n+'.mp3'],input=x.T.astype('<f4').tobytes(),check=True)
def rain(c):
    q=np.random.default_rng(c); L=26*SR; x=bp(q.normal(size=L),350,5200)*.16+bp(q.normal(size=L),60,260)*.5
    for _ in range(2600):   # single drops ticking on the pane
        i=q.integers(0,L-1200); f=q.uniform(900,3600); n=np.arange(1100)/SR; x[i:i+1100]+=np.sin(2*np.pi*f*n*(1+n*6))*np.exp(-n*q.uniform(130,420))*q.uniform(.02,.20)**1.2
    return x
save('rain',loop(wet(st(rain),.5,.25,5000)),.7)
def drone(c):
    t=t_(34); x=0
    for f,a in((36.71,.9),(55,.7),(73.42,.65),(110,.22),(146.83,.12),(174.61,.10),(220,.05)):
        for k in range(3): d=1+(k-1)*.0024+c*.0007; x=x+a*np.sin(2*np.pi*f*d*t+r.uniform(0,6))*(.65+.35*np.sin(2*np.pi*t*r.uniform(.03,.09)+r.uniform(0,6)))
    n=bp(r.normal(size=len(t)),70,420)*(.4+.3*np.sin(2*np.pi*t/11.3+c)); return np.tanh(x*.32)+n*.35
save('drone',loop(wet(st(drone),4,.35,1400),3),.8)
def pulse(c):
    B=60/72; t=t_(B*16); x=np.zeros(len(t))
    for b in range(16):
        for o,a in((0,1),(.27,.6)):
            i=int((b+o)*B*SR); n=t_(.5); y=np.sin(2*np.pi*(46*n-6*n*n+3*(1-np.exp(-n*50))))*np.exp(-n*9)*a; e=min(len(y),len(x)-i); x[i:i+e]+=y[:e]
        for q_ in range(4):  # low bowed strings, ticking upward
            i=int((b+q_/4)*B*SR); n=t_(.16); f=[73.42,73.42,87.31,77.78][b//4]*2; y=sum(np.sign(np.sin(2*np.pi*f*(1+d)*n))*.3 for d in(-.004,.003)); y=bp(y,120,900)*np.minimum(1,n*90)*np.exp(-n*16)*(.35 if q_ else .6); e=min(len(y),len(x)-i); x[i:i+e]+=y[:e]*.55
    return x
p=st(pulse); L=p.shape[1]; w=wet(p,1.6,.3,1800); w2=w[:,:L].copy(); w2[:,:w.shape[1]-L]+=w[:,L:]; save('pulse',w2,.8)
def hit(c):
    t=t_(5); x=np.sin(2*np.pi*(34*t+26*(1-np.exp(-t*9))/9*2))*np.exp(-t*1.1)*1.3
    for f in(73.42,110,146.83,174.61): x+=bp(np.sign(np.sin(2*np.pi*f*(1+c*.002)*t))+np.sign(np.sin(2*np.pi*f*1.004*t)),50,420+500*0)*np.exp(-t*1.5)*np.minimum(1,t*30)*.22
    return np.tanh(x+bp(r.normal(size=len(t)),40,900)*np.exp(-t*22)*1.2)
save('hit',wet(st(hit),4.5,.45,2200),.9)
def key(c):
    t=t_(9); x=np.zeros(len(t))
    for i,(f,a) in enumerate(((293.66,1),(440,.8),(349.23,.9),(587.33,.55),(146.83,.8))):
        s=[0,.9,1.8,3.1,3.1][i]; n=t_(9-s); y=sum(a*np.sin(2*np.pi*f*k*(1+.00035*k*k)*n+c*.2)*np.exp(-n*(.7+.55*k))/k**1.7 for k in range(1,9))*np.minimum(1,n*300); x[len(t)-len(y):]+=y
    return bp(x,60,2600)
save('key',wet(st(key),4.2,.5,2600),.8)
save('thunder',wet(st(lambda c:bp(np.random.default_rng(70+c).normal(size=6*SR),25,160)*np.interp(t_(6),[0,.25,.6,1.1,1.9,3,6],[0,1,.45,.8,.35,.2,0])),3,.4,500),.8)
