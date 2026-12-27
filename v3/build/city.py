import bpy, sys, math, random, numpy as np, shapely, pyarrow.parquet as pq
from mathutils import Vector
from shapely.geometry import Polygon, LineString, Point
W=int(sys.argv[1]) if len(sys.argv)>1 else 1280; SPP=int(sys.argv[2]) if len(sys.argv)>2 else 12
LAT0,LON0=3.1578,101.7118; KX=111320*math.cos(math.radians(3.157)); KY=110574
def loc(g): return shapely.transform(shapely.from_wkb(g),lambda c:np.c_[(c[:,0]-LON0)*KX,(c[:,1]-LAT0)*KY])
T1,T2=np.array((-42,-22)),np.array((40,48)); MID=(T1+T2)/2; ax=(T2-T1)/np.linalg.norm(T2-T1); out=np.array((ax[1],-ax[0]))
CAM=np.array((642.,-356.,178.)); fwd=(MID-CAM[:2])/np.linalg.norm(MID-CAM[:2]); right=np.array((fwd[1],-fwd[0]))
LON=(-100,58); LAT=(-36,42)
def lonr(d): return math.degrees(math.atan2(d@right,d@fwd))
random.seed(4); rng=np.random.default_rng(4)
bpy.ops.wm.read_factory_settings(use_empty=True); S=bpy.context.scene
V=[];F=[];UV=[];AT=[]   # one big mesh: position, uv (m), seed, kind, height, tier
def quad(a,b,c,d,ua,ub,va,vb,at):
    n=len(V); V.extend((a,b,c,d)); F.append((n,n+1,n+2,n+3)); UV.extend(((ua,va),(ub,va),(ub,vb),(ua,vb))); AT.append(at)
def prism(ring,z0,z1,seed,kind,h=None,tier0=None,roof=True):
    ring=np.asarray(ring); 
    if np.allclose(ring[0],ring[-1]): ring=ring[:-1]
    if Polygon(ring).exterior.is_ccw is False: ring=ring[::-1]
    u=0; h=h or z1
    for i in range(len(ring)):
        a,b=ring[i],ring[(i+1)%len(ring)]; L=math.hypot(*(b-a))
        quad((*a,z0),(*b,z0),(*b,z1),(*a,z1),u,u+L,z0,z1,(seed,kind,h,z0 if tier0 is None else tier0)); u+=L
    if roof:
        n=len(V); V.extend((*p,z1) for p in ring); F.append(tuple(range(n,n+len(ring)))); UV.extend([(0,0)]*len(ring)); AT.append((seed,-1,h,0))
def polys(g): return list(g.geoms) if g.geom_type.startswith('Multi') else [g] if g.geom_type=='Polygon' else []
MK=np.array((-1236.,-1790.)); KLT=np.array(((101.70372-LON0)*KX,(3.15281-LAT0)*KY)); base=pq.read_table('building.parquet').to_pylist(); n=0
c2=CAM[:2]
for i,r in enumerate(base):
    g=loc(r['geometry']); c=np.array(g.centroid.coords[0]); d=c-c2; dist=np.hypot(*d); fz=d@fwd
    if not(LON[0]-6<lonr(d)<LON[1]+6) or dist>5200 or dist<48: continue
    if np.hypot(*(c-MK))<75: continue
    if min(np.hypot(*(c-T1)),np.hypot(*(c-T2)))<48 or np.hypot(*(c-KLT))<45: continue
    a=g.area
    if dist>1500 and a<250: continue
    nm=(r['names'] or {}).get('primary') or ''
    h=r['height'] or (r['num_floors'] or 0)*3.6
    if not h:
        k=random.random()
        h= 5+k*5 if a<220 else (9+k*16 if a<700 else (18+90*k**2.2 if a<2600 else 16+45*k**2))
        if 'KLCC' in nm: h=30
    if 'Mandarin' in nm: h=112
    if dist<330: h=min(h,CAM[2]-75)
    kind=1 if (h>70 and random.random()<.62) else 0
    for p in polys(shapely.simplify(g,.6)):
        prism(p.exterior.coords[:],0,h,i,kind,h)
        if h>60 and a>500 and random.random()<.7:   # plant room so roofs are not all flat
            q=shapely.affinity.scale(p,.5,.5); prism(q.exterior.coords[:],h,h+5+random.random()*7,i,-1,h)
    n+=1
print('buildings',n,'cam',CAM)
# Petronas: two overlaid squares with rounded lobes between the points
def star(area,rot,m=96):
    t=np.linspace(0,2*math.pi,m,endpoint=False); sq=lambda a:1/np.maximum(np.abs(np.cos(a)),np.abs(np.sin(a)))
    r=np.maximum(sq(t),sq(t+math.pi/4)); r=np.minimum(r,1.36)
    lobe=1.0823+.12*np.cos(8*t+math.pi)*0; k=np.cos((np.mod(t,math.pi/4)-math.pi/8)*0)
    r=np.maximum(r,1.13+.10*np.abs(np.cos(4*(t-math.pi/8)))**1.5)
    p=np.c_[r*np.cos(t+rot),r*np.sin(t+rot)]; return p*math.sqrt(area/Polygon(p).area)
def circ(r,m=32): t=np.linspace(0,2*math.pi,m,endpoint=False); return np.c_[r*np.cos(t),r*np.sin(t)]
rot=math.atan2(ax[1],ax[0]); tiers=[(0,240,2223),(240,295,1864),(295,325,1475),(325,355,934),(355,370,426),(370,380,180),(380,390,96),(390,400,38),(400,410,19)]
for k,T in enumerate((T1,T2)):
    for z0,z1,a in tiers: prism(star(a,rot)+T,z0,z1,900+k,9,z1,z0)
    for j in range(10): prism(circ(1.9-.17*j,12)+T,410+j*4.4,414.4+j*4.4,1,8,460,1.5)
    for j in range(8):
        y=-1+(j+.5)/4; prism(circ(4.2*math.sqrt(1-y*y),16)+T,424+y*4.2-.6,424+y*4.2+.6,1,8,460,1.3)
    B=T+(np.array((-24,36)) if k==0 else np.array((-33,28)))
    prism(circ(11.3,40)+B,0,180,910+k,9,180,0)
mid=[T1+ax*24,T2-ax*24]
q=np.array([mid[0]+out*2.6,mid[1]+out*2.6,mid[1]-out*2.6,mid[0]-out*2.6]); prism(q,170,179,920,9,179,170)
C=(T1+T2)/2
for s,e in ((-1,T1+ax*22),(1,T2-ax*22)):
    for w in (-2.2,2.2):
        a=np.array((*(e+out*w),118)); b=np.array((*(C+ax*s*1.0+out*w),170)); 
        for dv in (out*.8,ax*.8): quad(tuple(a-[*dv,0]),tuple(a+[*dv,0]),tuple(b+[*dv,0]),tuple(b-[*dv,0]),0,1,0,1,(1,8,460,.8))
# KL Tower on its hill
z=55
for r0,z0,z1,kd,t in ((7.5,0,276,8,.42),(13,276,282,8,1.6),(18,282,290,8,2.2),(20,290,300,9,0),(18,300,308,8,1.9),(12,308,318,8,1.2),(5,318,335,8,.6),(2.2,335,421,8,.9)): prism(circ(r0,32)+KLT,z+z0,z+z1,930,kd,z+z1,t if kd==8 else z+z0)
# Merdeka 118: a folded glass crystal that narrows, leans to one side at the top and ends in a long spire
def crystal(th,r,tw): 
    a=np.array([0,40,90,130,180,220,270,310])*math.pi/180+tw; k=np.array([1,.86,1,.86,1,.86,1,.86]); return np.c_[np.cos(a)*r*k,np.sin(a)*r*k*.92]
lv=[(20,43,0),(120,46,.10),(250,42,.24),(380,37,.40),(470,31,.52),(545,22,.60)]; sh=np.array((7.,4.))
def face3(a,b,c,at):
    n=len(V); V.extend((a,b,c)); F.append((n,n+1,n+2)); UV.extend(((0,a[2]),(1,b[2]),(.5,c[2]))); AT.append(at)
for (z0,r0,t0),(z1,r1,t1) in zip(lv,lv[1:]):
    A=crystal(0,r0,t0)+MK+sh*(z0/545)**2; B=crystal(0,r1,t1)+MK+sh*(z1/545)**2; u=0
    for i in range(8):
        j=(i+1)%8; L=np.hypot(*(A[j]-A[i])); quad((*A[i],z0),(*A[j],z0),(*B[j],z1),(*B[i],z1),u,u+L,z0,z1,(941,7,545,i)); u+=L
        e=A[i];g=B[i]; o=(e-MK)/np.hypot(*(e-MK))*.5; s_=np.array((-o[1],o[0]))*2.4; quad((*(e+o-s_),z0),(*(e+o+s_),z0),(*(g+o+s_),z1),(*(g+o-s_),z1),0,1,0,1,(1,8,460,.32+.55*(z1/545)**2))
tip=MK+sh*2.2
for i in range(8): 
    B=crystal(0,22,.60)+MK+sh; j=(i+1)%8; p,q=(*B[i],545),(*B[j],545); n=len(V); V.extend((p,q,(*tip,606))); F.append((n,n+1,n+2)); UV.extend(((0,545),(18,545),(9,606))); AT.append((941,7,606,i))
for j in range(16): z0=596+j*5.7; prism(circ(2.6-.14*j,10)+tip,z0,z0+5.7,1,8,700,2.0)
me=bpy.data.meshes.new('city'); me.from_pydata(V,[],F); uv=me.uv_layers.new(name='UVMap'); uv.data.foreach_set('uv',np.array(UV,'f').ravel())
AT=np.array(AT,'f')
for i,nm in enumerate(('seed','kind','bh','tier')): me.attributes.new(nm,'FLOAT','FACE').data.foreach_set('value',AT[:,i])
city=bpy.data.objects.new('city',me); S.collection.objects.link(city)
def osl(mname,path,attrs,extra=None):
    m=bpy.data.materials.new(mname); m.use_nodes=True; t=m.node_tree; b=t.nodes['Principled BSDF']; s=t.nodes.new('ShaderNodeScript'); s.mode='EXTERNAL'; s.filepath=path; s.update() if hasattr(s,'update') else None
    u=t.nodes.new('ShaderNodeUVMap'); t.links.new(u.outputs[0],s.inputs['uv'])
    for a,i in attrs.items(): 
        n=t.nodes.new('ShaderNodeAttribute'); n.attribute_name=a; t.links.new(n.outputs['Fac'],s.inputs[i])
    t.links.new(s.outputs['Emit'],b.inputs['Emission Color']); b.inputs['Emission Strength'].default_value=1
    for o,i in (('Base','Base Color'),('Rough','Roughness'),('Metal','Metallic')):
        if o in s.outputs: t.links.new(s.outputs[o],b.inputs[i])
    return m
S.render.engine='CYCLES'; S.cycles.shading_system=True
import os
me.materials.append(osl('facade',os.path.abspath('facade.osl'),{'seed':'seed','kind':'kind','bh':'height','tier':'tier'}))
# roads
RV=[];RF=[];RU=[];RA=[]; lamps=[]
width={'motorway':16,'trunk':15,'primary':14,'secondary':12,'tertiary':9,'residential':6,'unclassified':6,'service':4}
for i,r in enumerate(pq.read_table('segment.parquet').to_pylist()):
    w=width.get(r['class']); 
    if not w or r['subtype']!='road': continue
    g=loc(r['geometry']); 
    if g.geom_type!='LineString': continue
    P=np.array(g.coords); d=P-c2; 
    if np.hypot(*d.T).min()>4000 or not any(LON[0]-10<lonr(q)<LON[1]+10 for q in d): continue
    dd=np.gradient(P,axis=0); nn=np.c_[-dd[:,1],dd[:,0]]; nn/=np.linalg.norm(nn,axis=1,keepdims=True)+1e-9
    s=np.r_[0,np.cumsum(np.hypot(*np.diff(P,axis=0).T))]; zz={'motorway':9}.get(r['class'],.25)
    for j in range(len(P)-1):
        k=len(RV); 
        for p,q,sv,yv in ((P[j]-nn[j]*w/2,0,s[j],0),(P[j+1]-nn[j+1]*w/2,0,s[j+1],0),(P[j+1]+nn[j+1]*w/2,0,s[j+1],w),(P[j]+nn[j]*w/2,0,s[j],w)): RV.append((*p,zz)); RU.append((sv,yv))
        RF.append((k,k+1,k+2,k+3)); RA.append((w,i))
    if w>=6:
        for t in np.arange(8,s[-1],34): 
            q=g.interpolate(t); lamps.append((q.x+random.uniform(-w/2,w/2),q.y,zz+9))
rm=bpy.data.meshes.new('roads'); rm.from_pydata(RV,[],RF); rm.uv_layers.new(name='UVMap').data.foreach_set('uv',np.array(RU,'f').ravel())
for i,nm in enumerate(('w','seed')): rm.attributes.new(nm,'FLOAT','FACE').data.foreach_set('value',np.array(RA,'f')[:,i])
S.collection.objects.link(bpy.data.objects.new('roads',rm)); rm.materials.append(osl('road',os.path.abspath('road.osl'),{'w':'width','seed':'seed'}))
def simple(nm,col,rough=.8,em=None,st=1,metal=0):
    m=bpy.data.materials.new(nm); m.use_nodes=True; b=m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value=(*col,1); b.inputs['Roughness'].default_value=rough; b.inputs['Metallic'].default_value=metal
    if em: b.inputs['Emission Color'].default_value=(*em,1); b.inputs['Emission Strength'].default_value=st
    return m
def scatter(name,pts,r,sub,mt,squash=1):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=sub,radius=1); o=bpy.context.object; b=np.array([v.co[:] for v in o.data.vertices]); f=np.array([p.vertices[:] for p in o.data.polygons]); bpy.data.objects.remove(o)
    pts=np.asarray(pts,float); r=np.broadcast_to(np.asarray(r,float),(len(pts),)); nb=len(b)
    jit=1+rng.normal(0,.14 if sub>1 else 0,(len(pts),nb,1)); vv=(pts[:,None]+b[None]*jit*r[:,None,None]*np.array((1,1,squash))).reshape(-1,3); ff=(f[None]+np.arange(len(pts))[:,None,None]*nb).reshape(-1,3)
    m=bpy.data.meshes.new(name); m.from_pydata(vv.tolist(),[],ff.tolist()); m.materials.append(mt); S.collection.objects.link(bpy.data.objects.new(name,m))
scatter('lamps',lamps,.8,1,simple('lamp',(0,0,0),em=(1,.58,.24),st=22)); print('lamps',len(lamps))
# KLCC park between the towers and the penthouse
bld=shapely.STRtree([loc(r['geometry']) for r in base]); wat=[g for g in (loc(r['geometry']) for r in pq.read_table('water.parquet').to_pylist()) if 'Polygon' in g.geom_type]; wt=shapely.STRtree(wat)
tr=[];rr=[];pl=[]
while len(tr)<1500:
    q=CAM[:2]+fwd*random.uniform(150,690)+right*random.uniform(-260,200); p=Point(q)
    if len(bld.query(p,'within')) or len(wt.query(p,'within')): continue
    r=random.uniform(3,6.5); tr.append((*q,r*.9)); rr.append(r)
    if random.random()<.12: pl.append((*(q+rng.normal(0,4,2)),random.uniform(3,6)))
scatter('trees',tr,rr,2,simple('leaf',(.035,.06,.025),.6),.85); scatter('parklamps',pl,.45,1,simple('pl',(0,0,0),em=(1,.8,.5),st=45))
def flat(name,geoms,z,m):
    v=[];f=[]
    for g in geoms:
        for p in polys(g):
            k=len(v); c=list(p.exterior.coords)[:-1]; v+=[(*q[:2],z) for q in c]; f.append(tuple(range(k,k+len(c))))
    e=bpy.data.meshes.new(name); e.from_pydata(v,[],f); e.materials.append(m); S.collection.objects.link(bpy.data.objects.new(name,e))
flat('water',wat,.4,simple('water',(.01,.015,.02),.04)); 
flat('ground',[Polygon([(-9000,-9000),(9000,-9000),(9000,9000),(-9000,9000)])],0,simple('ground',(.03,.03,.033),.45))
w=bpy.data.worlds.new('w'); S.world=w; w.use_nodes=True; w.node_tree.nodes['Background'].inputs[0].default_value=(.030,.036,.052,1)
cd=bpy.data.cameras.new('c'); co=bpy.data.objects.new('c',cd); S.collection.objects.link(co); S.camera=co; co.location=CAM
co.rotation_euler=Vector((*fwd,0)).to_track_quat('-Z','Y').to_euler(); cd.clip_end=20000
cd.type='PANO'; T_=cd if hasattr(cd,'panorama_type') else cd.cycles; T_.panorama_type='EQUIRECTANGULAR'; T_.latitude_min=math.radians(LAT[0]); T_.latitude_max=math.radians(LAT[1]); T_.longitude_min=math.radians(LON[0]); T_.longitude_max=math.radians(LON[1]); AS=(LAT[1]-LAT[0])/(LON[1]-LON[0])
S.render.resolution_x=W; S.render.resolution_y=round(W*AS); S.cycles.samples=SPP; S.cycles.max_bounces=3; S.cycles.use_denoising=True; S.cycles.sample_clamp_indirect=3
v=S.view_layers[0]; v.use_pass_z=True
if os.environ.get('SAVE'): bpy.ops.wm.save_as_mainfile(filepath='/tmp/kl/build/city.blend')
S.render.image_settings.file_format='OPEN_EXR'
S.view_settings.view_transform='Raw'; S.render.filepath='/tmp/kl/build/city.exr'
if os.environ.get('EDGES'):
    seen=set()
    for (i0,i1,i2,i3),(sd,kd,h,_) in zip([f for f in F if len(f)==4],[a for f,a in zip(F,AT.tolist()) if len(f)==4]):
        a,b=np.array(V[i0]),np.array(V[i1]); L=np.hypot(*(b-a)[:2]); m=(a+b)[:2]/2; d=m-c2; z=np.hypot(*d)
        nrm=np.array((b[1]-a[1],-(b[0]-a[0])))/max(L,.1); cosv=-(nrm@d)/np.hypot(*d)
        if 0<=kd<2 and L>18 and h>90 and z<1500 and LON[0]<lonr(d)<LON[1] and cosv>.35: print('EDGE',int(sd),'h',round(h),'L',round(L),'dist',round(z),'lon',round(lonr(d),1),'top',round(math.degrees(math.atan((h-CAM[2])/z)),1),'cos',round(cosv,2),a.round(1).tolist(),b.round(1).tolist())
import time; t=time.time(); bpy.ops.render.render(write_still=True); print('render s',round(time.time()-t,1),S.render.image_settings.file_format)

# distance pass
m=bpy.data.materials.new('dist'); m.use_nodes=True; t=m.node_tree; t.nodes.clear(); e=t.nodes.new('ShaderNodeEmission'); k=t.nodes.new('ShaderNodeCameraData'); o=t.nodes.new('ShaderNodeOutputMaterial'); t.links.new(k.outputs['View Distance'],e.inputs[1]); t.links.new(e.outputs[0],o.inputs[0])
S.view_layers[0].material_override=m; w.node_tree.nodes['Background'].inputs[0].default_value=(1e5,1e5,1e5,1); S.cycles.samples=1; S.cycles.use_denoising=False; S.cycles.max_bounces=0; S.cycles.sample_clamp_indirect=0; S.cycles.pixel_filter_type='BOX'; S.cycles.filter_width=.01
S.render.filepath='/tmp/kl/build/dist.exr'; bpy.ops.render.render(write_still=True)
