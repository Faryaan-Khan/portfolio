"""An oil-style painting of a mountain over a lagoon at dusk (Le Morne, Mauritius). Original, drawn stroke by stroke."""
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
r=np.random.default_rng(8); W,H=1536,1004
def lerp(a,b,t): return tuple(a[i]+(b[i]-a[i])*t for i in range(3))
def ridge(x):  # massif silhouette, fraction of height
    p=[(0,.60),(.10,.585),(.22,.565),(.30,.52),(.345,.40),(.372,.285),(.40,.262),(.47,.250),(.545,.246),(.60,.258),(.632,.272),(.655,.36),(.69,.42),(.74,.50),(.82,.555),(.92,.585),(1,.60)]
    return np.interp(x,*zip(*p))
x=np.linspace(0,1,W); R=ridge(x)+.006*np.sin(x*61)+.004*np.sin(x*143+1)
T=np.zeros((H,W,3))
yy,xx=np.mgrid[0:H,0:W]; fy=yy/H; fx=xx/W
sky=[(0,(26,34,62)),(.25,(70,58,92)),(.42,(176,96,88)),(.54,(236,158,92)),(.61,(250,205,140))]
for c in range(3): T[...,c]=np.interp(fy,[a for a,_ in sky],[b[c] for _,b in sky])
sun=np.exp(-(((fx-.80)/.16)**2+((fy-.56)/.10)**2)); T+=sun[...,None]*np.array((50,45,30))
cl=np.sin(fx*9+np.sin(fy*30)*1.2)*np.sin(fy*46+fx*4); T+=(np.clip(cl,0,1)*np.exp(-((fy-.36)/.13)**2))[...,None]*np.array((60,20,8))
m=(fy>R[None])&(fy<.62); lit=np.clip((np.gradient(R)*W/H)[None]*-.0+ (fx-.35)*1.6,0,1); rock=np.sin(fx*170+np.sin(fy*40)*2)*.5+.5
mc=np.array((40,38,54))*(1-lit[...,None])+np.array((150,86,62))*lit[...,None]; mc=mc*(.72+.4*rock[...,None]); veg=np.clip((fy-.47)/.13,0,1)[...,None]; mc=mc*(1-veg)+np.array((34,52,44))*veg; T=np.where(m[...,None],mc,T)
sea=fy>=.61; d=(fy-.61)/.39; S=np.stack([np.interp(d,[0,.1,.35,.7,1],v) for v in ((238,96,40,26,18),(178,120,112,82,46),(120,120,122,98,62))],-1)
gl=np.exp(-((fx-.80)/(.05+.25*np.clip(d,0,1)))**2)*(np.sin(fy*520+fx*14)>.1); S=S+gl[...,None]*np.array((130,80,30)); T=np.where(sea[...,None],S,T); T=T.clip(0,255)
im=Image.fromarray(T.astype('uint8')).filter(ImageFilter.GaussianBlur(5)); 
for size,n in ((46,5200),(26,14000),(13,34000),(7,42000)):
    dr=ImageDraw.Draw(im); 
    for _ in range(n):
        X=int(r.integers(W));Y=int(r.integers(H)); f=Y/H; c=T[Y,X]+r.normal(0,9,3)+r.normal(0,7)
        a=(r.normal(0,.12) if f>.61 else (r.normal(1.35,.25) if m[Y,X] else r.normal(-.1,.35))); L=size*r.uniform(.8,2.2); w=max(2,int(size*.34))
        dx,dy=np.cos(a)*L/2,np.sin(a)*L/2; dr.line((X-dx,Y-dy,X+dx,Y+dy),fill=tuple(int(v) for v in c.clip(0,255)),width=w)
dr=ImageDraw.Draw(im) # a lone pirogue with a sail
bx,by=430,772; dr.polygon([(bx-52,by),(bx+58,by),(bx+42,by+13),(bx-40,by+13)],fill=(18,16,20)); dr.polygon([(bx+4,by-4),(bx+4,by-118),(bx+50,by-12)],fill=(232,190,148)); dr.line((bx+2,by,bx+2,by-124),fill=(20,16,18),width=3); dr.ellipse((bx-22,by-22,bx-12,by-10),fill=(16,14,18)); dr.rectangle((bx-22,by-12,bx-12,by+2),fill=(16,14,18))
a=np.asarray(im,float); g=a.mean(2); e=np.asarray(Image.fromarray(g.astype('uint8')).filter(ImageFilter.EMBOSS),float)-128; weave=np.sin(xx*2.1)*np.sin(yy*2.1)*2.2
Image.fromarray((a+e[...,None]*.22+weave[...,None]).clip(0,255).astype('uint8')).save('painting.jpg',quality=88)
