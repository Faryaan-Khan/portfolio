"""Pose the CC0 MakeHuman body, suit, shoes and hair, then write one GLB."""
import sys, json, math, numpy as np, bpy, mhpack
from mathutils import Matrix, Vector
A='/tmp/mh/n/ara3d-data/assets/'; OUT='/tmp/kl/build/'
bm,ba=mhpack.load(A+'base.pack'); tm,ta=mhpack.load(A+'targets.pack')
P=ba['positions'].reshape(-1,3).astype(float).copy()
def target(name,w):
    o,n,s=tm['targets'][name]; i=ta['idx'][o:o+n]
    for ax,c in enumerate('xyz'):
        d=(ta[c+'lo'][o:o+n].astype(np.uint16)|(ta[c+'hi'][o:o+n].astype(np.uint16)<<8))
        P[i,ax]+=np.cumsum(d.astype(np.int64)).astype(np.uint16).astype(np.int16)*s*w
for r in ('african','asian','caucasian'): target(f'macrodetails/{r}-male-young',1/3)
for mus,w in (('averagemuscle',.55),('maxmuscle',.45)):
    target(f'macrodetails/universal-male-young-{mus}-averageweight',w)
    target(f'macrodetails/height/male-young-{mus}-averageweight-maxheight',.35*w)
    target(f'macrodetails/proportions/male-young-{mus}-averageweight-idealproportions',.8*w)
bones={b['name']:b for b in bm['bones']}; names=[b['name'] for b in bm['bones']]
J={k:P[v].mean(0) for k,v in bm['joints'].items()}
head={n:J[bones[n]['head']] for n in names}
for n,w in (('torso/torso-scale-horiz-incr',.35),('torso/torso-vshape-incr',.5)):
    if n in tm['targets']: target(n,w)
    else: print('missing',n,[k for k in tm['targets'] if k.startswith('torso')][:30])
J={k:P[v].mean(0) for k,v in bm['joints'].items()}; head={n:J[bones[n]['head']] for n in names}
# world-space rotations (degrees), about each joint, applied down the chain. x right->left of body, y up, z front
R={}
def rot(ax,d): return np.array(Matrix.Rotation(math.radians(d),3,ax))
D=json.load(open('pose.json'))
for b,ops in D.items():
    m=np.eye(3)
    for ax,d in ops: m=rot(ax,d)@m
    R[b]=m
G={}
def glob(n):
    if n in G: return G[n]
    m=np.eye(4); m[:3,:3]=R.get(n,np.eye(3)); h=head[n]; m[:3,3]=h-m[:3,:3]@h
    p=bones[n]['parent']; G[n]=(glob(p)@m) if p else m
    return G[n]
def turn(a,b):
    a=Vector(a).normalized(); b=Vector(b).normalized(); return np.array(a.rotation_difference(b).to_matrix())
def arm(side,wrist,pole):
    S,E,Wr=(head[k+side] for k in('upperarm01.','lowerarm01.','wrist.')); l1=np.linalg.norm(E-S); l2=np.linalg.norm(Wr-E)
    p=glob('shoulder01.'+side); s0=(p@np.append(S,1))[:3]; t=np.array(wrist,float); d=t-s0; L=min(np.linalg.norm(d),(l1+l2)*.998); u=d/np.linalg.norm(d)
    a=(l1*l1-l2*l2+L*L)/(2*L); h=math.sqrt(max(l1*l1-a*a,0)); q=np.array(pole,float); q-=u*(q@u); q/=np.linalg.norm(q)
    e=s0+u*a+q*h; w=s0+u*L
    R['upperarm01.'+side]=turn(E-S,p[:3,:3].T@(e-s0)); G.clear(); g=glob('upperarm02.'+side)
    R['lowerarm01.'+side]=turn(Wr-E,g[:3,:3].T@(w-e)); G.clear()
G.clear(); H=J[bones['upperleg01.L']['head']]
arm('L',(H[0]+1.35,H[1]-.35,H[2]+.35),(.35,0,-1))
arm('R',(-H[0]-.75,H[1]+.55,H[2]+.45),(-.9,0,-.7))
M=np.array([glob(n) for n in names])
nb=len(names); W=np.zeros((len(P),nb)); 
for v in range(len(P)):
    a,b=ba['wOff'][v],ba['wOff'][v+1]; W[v,ba['wBone'][a:b]]=ba['wVal'][a:b]
W/=np.maximum(W.sum(1,keepdims=True),1e-9)
def skin(p,w):
    T=np.tensordot(w,M,1); return np.einsum('nij,nj->ni',T[:,:3,:3],p)+T[:,:3,3]
def proxy(f):
    m,a=mhpack.load(A+'proxies/'+f); ref=a['refs'].reshape(-1,3); w=a['weights'].reshape(-1,3); o=a['offsets'].reshape(-1,3)
    s=[1,1,1]
    for ax,x in enumerate(m['scale']):
        if x: s[ax]=abs(P[x[0],ax]-P[x[1],ax])/x[2]
    p=np.einsum('nk,nkj->nj',w,P[ref])+o*np.array(s)
    ww=np.einsum('nk,nkj->nj',w,W[ref]); ww=np.clip(ww,0,None); ww/=ww.sum(1,keepdims=True)
    return m,a,p,ww
bpy.ops.wm.read_factory_settings(use_empty=True)
def mesh(name,p,sizes,fv,fu,uv,drop=()):
    drop=set(drop); f=[];l=[];i=0
    for s in (sizes if sizes is not None else [4]*(len(fv)//4)):
        s=int(s); q=list(dict.fromkeys(int(x) for x in fv[i:i+s])); u=fu[i:i+s]
        if len(q)>=3 and not all(x in drop for x in q): f.append(q); l+=[tuple(uv[int(k)*2:int(k)*2+2]) for k in u[:len(q)]]
        i+=s
    me=bpy.data.meshes.new(name); q=p*0.1; me.from_pydata([(x,-z,y) for x,y,z in q],[],f)
    lay=me.uv_layers.new(); 
    for k,c in enumerate(l): lay.data[k].uv=(c[0],c[1])
    ob=bpy.data.objects.new(name,me); bpy.context.collection.objects.link(ob)
    bpy.context.view_layer.objects.active=ob; ob.select_set(True); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.delete_loose(); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.normals_make_consistent(); bpy.ops.object.mode_set(mode='OBJECT'); bpy.ops.object.shade_smooth(); ob.select_set(False)
    import bmesh; b=bmesh.new(); b.from_mesh(me); bad=[f for f in b.faces if max(e.calc_length() for e in f.edges)>.13]; bmesh.ops.delete(b,geom=bad,context='FACES'); b.to_mesh(me); b.free(); return ob
def mat(ob,base=None,nor=None,col=(1,1,1),rough=.7,alpha=False,mul=None):
    m=bpy.data.materials.new(ob.name); m.use_nodes=True; n=m.node_tree; b=n.nodes['Principled BSDF']; b.inputs['Roughness'].default_value=rough; b.inputs['Base Color'].default_value=(*col,1)
    if base:
        t=n.nodes.new('ShaderNodeTexImage'); t.image=bpy.data.images.load(base); n.links.new(t.outputs[0],b.inputs['Base Color'])
        if alpha: n.links.new(t.outputs[1],b.inputs['Alpha'])
    if nor:
        t=n.nodes.new('ShaderNodeTexImage'); t.image=bpy.data.images.load(nor); t.image.colorspace_settings.name='Non-Color'; k=n.nodes.new('ShaderNodeNormalMap'); n.links.new(t.outputs[0],k.inputs[1]); n.links.new(k.outputs[0],b.inputs['Normal'])
    m.use_backface_culling=not alpha; ob.data.materials.append(m)
T=A+'textures/'
drop=set(); parts=[]
for f in ('outfit_toigo_male_double-breasted_suit','shoes_'+D.get('_shoes','shoes02') if '_shoes' in D else 'shoes_shoes03','hair_'+HAIR if (HAIR:=(sys.argv[1] if len(sys.argv)>1 else 'short02')) else ''):
    m,a,p,w=proxy(f+'.pack'); drop|=set(a['deleteVerts'].tolist())
    q=skin(p,w)
    if f.startswith('outfit'):   # tailor it: straighter waist, squarer shoulder, arms moved out with it
        arm_=sum(w[:,i] for i,n in enumerate(names) if n.startswith(('upperarm','lowerarm','wrist','finger','metacarpal','shoulder'))); t=q[:,1]; b=lambda c,k:np.exp(-((t-c)/k)**2)
        hy=J[bones['upperleg01.L']['head']][1]; wy=hy+2.3; sy=head['upperarm01.L'][1]
        g=1+(.20*b(wy,1.25)+.06*b(sy-1.2,1.3)-.05*b(hy-.2,.9))*(1-arm_); q[:,0]*=g; q[:,2]=(q[:,2]-q[:,2].mean())*(1+.05*b(wy,1.2)*(1-arm_))+q[:,2].mean()
    parts.append((f,m,a,q))
body=mesh('body',skin(P,W),None,ba['faceVerts'],ba['faceUVs'],ba['uvs'],drop)
# keep only the skin, not the helper geometry
import bmesh
b=bmesh.new(); b.from_mesh(body.data); bmesh.ops.delete(b,geom=[],context='VERTS')
seen=set(); best=[]
b.verts.ensure_lookup_table()
print('parts',[p[0] for p in parts],'height m',(P[:13380,1].max()-P[:13380,1].min())*.1)
b.free(); np.save('body_regions.npy',ba['regions'])
mat(body,OUT+'skin.jpg',rough=.5)
for f,m,a,p in parts:
    ob=mesh(f.split('_')[0],p,a.get('faceSizes'),a['faceVerts'],a['faceUVs'],a['uvs'])
    d=m['material']
    if f.startswith('outfit'): mat(ob,T+'outfit_toigo_male_double-breasted_suit.jpg',T+'outfit_toigo_male_double-breasted_suit_normal.jpg',rough=.62)
    elif f.startswith('hair'): mat(ob,T+d['diffuse'],rough=.4,alpha=True)
    else: mat(ob,T+d['diffuse'].replace('shoes_','outfit_') if d.get('diffuse') else None,rough=.25,col=(.02,.02,.02))
bpy.ops.wm.save_as_mainfile(filepath=OUT+'hero.blend')
# black suit: keep the weave, drop the stripes' blue. shoes black, hair near-black. write a web-size GLB
from PIL import Image; from PIL import ImageOps
def small(src,dst,size,fn=None):
    im=Image.open(src); im=im.convert('RGBA' if dst.endswith('png') else 'RGB').resize((size,size),Image.LANCZOS)
    if fn: im=fn(im)
    im.save(dst,quality=85); return dst
def suit(im):
    a=np.asarray(im,float); l=a.mean(2,keepdims=True); shirt=(l>120)
    d=np.concatenate([l*.30,l*.31,l*.36],2); return Image.fromarray(np.where(shirt,a*np.array([.95,.95,.97]),d).clip(0,255).astype('uint8'))
def hair(im):
    a=np.asarray(im,float).copy(); l=a[...,:3].mean(2,keepdims=True); a[...,:3]=l*np.array([.34,.30,.28]); return Image.fromarray(a.clip(0,255).astype('uint8'))
S='outfit_toigo_male_double-breasted_suit'
tex={'outfit':(small(T+S+'.jpg',OUT+'suit.jpg',1024,suit),small(T+S+'_normal.jpg',OUT+'suit_n.jpg',1024)),'hair':(small(T+'hair_'+HAIR+'.png',OUT+'hair.png',1024,hair),None)}
for ob in list(bpy.data.objects):
    nt=ob.data.materials[0].node_tree; im=[n for n in nt.nodes if n.type=='TEX_IMAGE']
    if ob.name in tex:
        for n,p in zip(im,tex[ob.name]):
            if p:
                cs=n.image.colorspace_settings.name; n.image=bpy.data.images.load(p); n.image.colorspace_settings.name=cs
    if ob.name=='shoes':
        for n in im: nt.nodes.remove(n)
        nt.nodes['Principled BSDF'].inputs['Base Color'].default_value=(.008,.008,.009,1); nt.nodes['Principled BSDF'].inputs['Roughness'].default_value=.18
lo=min(v.co.z for o in bpy.data.objects for v in o.data.vertices)
for o in bpy.data.objects:
    for v in o.data.vertices: v.co.z-=lo
bpy.ops.wm.save_as_mainfile(filepath=OUT+'hero.blend')
bpy.ops.export_scene.gltf(filepath=OUT+'hero.glb',export_format='GLB',export_image_format='WEBP',export_image_quality=80)
import os; print('glb kB height',os.path.getsize(OUT+'hero.glb')//1000)
