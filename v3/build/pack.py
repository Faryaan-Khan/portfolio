"""Turn the renders into web files: city plate, light maps, painting, screens."""
import numpy as np, json, os, sys, math, shutil
from PIL import Image
from scipy.ndimage import median_filter, zoom
OUT='/tmp/kl/site/public/a/'; hi=sys.argv[1] if len(sys.argv)>1 else ''
C=np.load(hi+'plate.npy').astype('f4'); im=np.clip(np.cbrt(C/6),0,1); im=(im*255+np.random.default_rng(1).random(im.shape[:2])[...,None]).clip(0,255).astype('uint8'); I=Image.fromarray(im); print(I.size)
I.save(OUT+'city.webp',quality=95,method=5); I.resize((3072,round(2560*I.height/I.width)),Image.LANCZOS).save(OUT+'city-phone.webp',quality=92,method=5)
bk=[]
for n,o in(('bakeA','light-a'),('bakeB','light-b')):
    a=np.load(n+'.npy'); a=np.dstack([median_filter(a[...,k],3) for k in range(3)]); m=float(np.percentile(a[a.max(2)<2],99.7))*1.6 if n=='bakeA' else float(np.percentile(a.max(2),99.95)); bk.append(m); t=np.sqrt(np.clip(a/m,0,1)); Image.fromarray((t*255+np.random.default_rng(2).random(t.shape[:2])[...,None]*.99).clip(0,255).astype('uint8')).save(OUT+o+'.webp',quality=93,method=5)
json.dump({'bake':[round(x,5) for x in bk]},open(OUT+'meta.json','w')); print(bk)
Image.open('painting.jpg').save(OUT+'painting.webp',quality=86); shutil.copy('room.glb',OUT); shutil.copy('hero.glb',OUT)
# walls that carry a screen, in the page's axes (x right, y up, z towards the viewer), eye at 1.6 m
T1,T2=np.array((-42,-22.)),np.array((40,48.)); cam=np.array((642.,-356.)); f=(T1+T2)/2-cam; f/=np.linalg.norm(f); right=np.array((f[1],-f[0]))
def pt(p,z): d=np.array(p)-cam; return [round(float(d@right),2),round(z-178,2),round(float(-(d@f)),2)]
S=[]
def scr(a,b,t0,t1,z0,z1):
    a,b=np.array(a),np.array(b); L=np.hypot(*(b-a)); p,q=a+(b-a)*t0,a+(b-a)*t1; w=L*(t1-t0); 
    P=[pt(p,z0),pt(q,z0),pt(q,z1),pt(p,z1)]
    if P[0][0]>P[1][0]: P=[P[1],P[0],P[3],P[2]]
    k=1024/max(w,z1-z0); S.append({'p':P,'w':round(w*k),'h':round((z1-z0)*k)}); print(P,round(w),round(z1-z0))
scr((266.8,-513.5),(265.9,-475.3),.08,.92,112,236); scr((-129.6,-253.3),(-110.2,-198.4),.05,.95,86,148); scr((82.4,-475.9),(77.2,-436.3),.06,.94,112,166)
scr((252.4,5.9),(264.1,31.1),.06,.94,165,322); scr((313.2,357.3),(350.7,385.4),.05,.95,84,136); scr((298.6,-626.9),(296.9,-563.2),.05,.95,104,154); scr((273.7,-946.8),(234.0,-920.8),.05,.95,98,142)
json.dump(S,open('/tmp/kl/site/src/screens.json','w'))
print([(f,os.path.getsize(OUT+f)//1000) for f in sorted(os.listdir(OUT))])
