"""The penthouse. Metres, z up. The glass wall is y=0 and looks towards +y (the city). Bakes its light, writes one GLB."""
import bpy, math, random, sys, os, numpy as np
from mathutils import Vector, Matrix
OUT='/tmp/kl/build/'; RES=int(sys.argv[1]) if len(sys.argv)>1 else 1024; SPP=int(sys.argv[2]) if len(sys.argv)>2 else 16
random.seed(11); bpy.ops.wm.read_factory_settings(use_empty=True); S=bpy.context.scene; COL=S.collection
M={}
def mat(n,col,rough=.6,metal=0,em=None,st=0):
    m=bpy.data.materials.new(n); m.use_nodes=True; b=m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value=(*col,1); b.inputs['Roughness'].default_value=rough; b.inputs['Metallic'].default_value=0
    if em: b.inputs['Emission Color'].default_value=(*em,1); b.inputs['Emission Strength'].default_value=st
    M[n]=m; return m
mat('plaster',(.055,.052,.050)); mat('walnut',(.115,.058,.030),.45); mat('blackmetal',(.02,.02,.022),.35); mat('brass',(.55,.36,.14),.25); mat('lacquer',(.012,.012,.014),.06)
mat('leather',(.085,.036,.018),.42); mat('rug',(.045,.040,.036),.95); mat('stone',(.045,.045,.05),.3); mat('ivory',(.62,.58,.50),.3); mat('glass',(.30,.17,.07),.05); mat('ceiling',(.045,.043,.042),.9)
for i,c in enumerate(((.16,.05,.035),(.04,.07,.08),(.17,.12,.06),(.05,.05,.05),(.10,.10,.085))): mat(f'book{i}',c,.7)
mat('glow',(0,0,0),em=(1,.60,.28),st=9)
def add(me,name,m):
    me.materials.append(M[m]); o=bpy.data.objects.new(name,me); COL.objects.link(o); return o
def box(c,s,m,bev=0,rot=0,name='b',seg=2):
    import bmesh; b=bmesh.new(); bmesh.ops.create_cube(b,size=1); bmesh.ops.scale(b,vec=s,verts=b.verts)
    if bev: bmesh.ops.bevel(b,geom=b.edges[:],offset=bev,segments=seg,affect='EDGES',profile=.6)
    me=bpy.data.meshes.new(name); b.to_mesh(me); b.free(); o=add(me,name,m); o.location=c; o.rotation_euler=(0,0,rot)
    if bev: 
        for p in me.polygons: p.use_smooth=True
    return o
def cyl(c,r,h,m,r2=None,seg=24,rx=0,ry=0,name='c'):
    import bmesh; b=bmesh.new(); bmesh.ops.create_cone(b,cap_ends=True,segments=seg,radius1=r,radius2=r if r2 is None else r2,depth=h); me=bpy.data.meshes.new(name); b.to_mesh(me); b.free(); o=add(me,name,m); o.location=c; o.rotation_euler=(rx,ry,0)
    for p in me.polygons: p.use_smooth=len(p.vertices)==4
    return o
def lathe(c,prof,m,seg=32):
    v=[];f=[]
    for r,z in prof: v+=[(r*math.cos(2*math.pi*i/seg),r*math.sin(2*math.pi*i/seg),z) for i in range(seg)]
    for j in range(len(prof)-1): f+=[(j*seg+i,j*seg+(i+1)%seg,(j+1)*seg+(i+1)%seg,(j+1)*seg+i) for i in range(seg)]
    me=bpy.data.meshes.new('l'); me.from_pydata(v,[],f); o=add(me,'l',m); o.location=c
    for p in me.polygons: p.use_smooth=True
    return o
H=5.0; X=8.0; Y=10.5
# ceiling with a recessed slot of light, back and side walls
box((0,-Y/2,H+.1),(2*X+.4,Y+.4,.2),'ceiling'); box((-X+.55,-Y/2,H-.16),(1.1,Y,.10),'ceiling'); box((X-.55,-Y/2,H-.16),(1.1,Y,.10),'ceiling')
box((-X-.1,-Y/2,H/2),(.2,Y,H),'plaster'); box((0,-Y-.1,H/2),(2*X+.4,.2,H),'plaster')
# the painting's wall: walnut fins either side of a plain panel
y=-Y+.1
while y<-.35:
    if not(-6.75<y<-2.75): box((-X+.05,y,H/2-.1),(.10,.075,H-.2),'walnut')
    y+=.15
PC=(-X+.10,-4.75,2.05); PW,PH=2.9,1.9
box((-X+.03,-4.75,H/2),(.06,3.7,H),'plaster')
for dy,dz,sy,sz in ((0,PH/2+.035,PW+.14,.07),(0,-PH/2-.035,PW+.14,.07),(PW/2+.035,0,.07,PH),(-PW/2-.035,0,.07,PH)): box((PC[0]+.02,PC[1]+dy,PC[2]+dz),(.10,sy,sz),'brass',.008)
cyl((PC[0]+.34,PC[1],PC[2]+PH/2+.30),.022,1.5,'brass',rx=math.pi/2,seg=12); 
for s in(-.5,.5): cyl((PC[0]+.17,PC[1]+s,PC[2]+PH/2+.30),.010,.36,'brass',ry=math.pi/2,seg=8)
# console below it: decanter, glasses, watch box, one framed photograph turned away
box((-X+.42,-4.75,.62),(.44,3.0,.05),'lacquer',.01); box((-X+.42,-4.75,.40),(.36,2.8,.03),'lacquer')
for s in(-1.42,1.42): box((-X+.42,-4.75+s,.31),(.40,.03,.62),'brass')
dec=[(.0,.0),(.085,.0),(.095,.02),(.095,.13),(.05,.19),(.028,.21),(.028,.27),(.04,.28),(.0,.28)]
lathe((-X+.42,-3.72,.645),dec,'glass'); lathe((-X+.42,-3.72,.925),[(0,0),(.03,.0),(.042,.035),(.03,.07),(0,.075)],'glass')
for dy in(.24,.40): lathe((-X+.46,-3.72+dy,.645),[(0,0),(.036,0),(.042,.09),(.038,.09),(.033,.012),(0,.012)],'glass')
box((-X+.42,-5.55,.70),(.20,.28,.11),'leather',.012)
# window frame: tall panes, thin black mullions
for x in np.linspace(-X,X,6): box((x,-.03,H/2),(.055,.16,H),'blackmetal')
box((0,-.03,.03),(2*X,.16,.06),'blackmetal'); box((0,-.03,H-.05),(2*X,.16,.10),'blackmetal')
for y in np.linspace(-Y,-.03,5): box((X,y,H/2),(.16,.055,H),'blackmetal')
box((X,-Y/2,.03),(.16,Y,.06),'blackmetal'); box((X,-Y/2,H-.05),(.16,Y,.10),'blackmetal')
# grand piano near the glass, on the right
def piano(ox,oy,rot):
    out=[(0,0),(1.5,0),(1.5,.55)]+[(1.5-.02-.62*(1-math.cos(t*math.pi))/2-.10*t,.55+1.35*t) for t in np.linspace(.08,.92,14)]+[(.72,1.98),(.55,2.12),(.32,2.18),(.12,2.14),(.02,2.0),(0,1.85)]
    grp=[]
    def slab(z0,z1,m,sc=1):
        n=len(out); v=[(x,y,z0) for x,y in out]+[(x,y,z1) for x,y in out]; f=[tuple(range(n))[::-1],tuple(range(n,2*n))]+[(i,(i+1)%n,n+(i+1)%n,n+i) for i in range(n)]; me=bpy.data.meshes.new('p'); me.from_pydata(v,[],f); o=add(me,'p',m); grp.append(o); return o
    slab(.68,1.0,'lacquer'); lid=slab(0,.025,'lacquer'); grp.pop(); 
    base=Matrix.Translation((ox,oy,0))@Matrix.Rotation(rot,4,'Z')
    lid.matrix_world=base@Matrix.Translation((0,0,1.0))@Matrix.Rotation(-math.radians(36),4,'Y')
    for o in grp: o.matrix_world=base
    def at(o): o.matrix_world=base@Matrix.Translation(o.location)@o.rotation_euler.to_matrix().to_4x4(); return o
    at(box((.75,-.13,.72),(1.5,.28,.10),'lacquer',.01)); at(box((.75,-.15,.785),(1.24,.15,.02),'ivory')); 
    for i in range(36):
        if i%7 not in(2,6): at(box((.15+i*.0345,-.115,.80),(.014,.09,.018),'lacquer'))
    at(box((.75,.12,1.14),(.72,.02,.26),'lacquer',.005)); 
    for lx,ly in((.12,.05),(1.38,.05),(.55,1.75)): at(cyl((lx,ly,.36),.055,.66,'lacquer',.04,12)); at(cyl((lx,ly,.02),.03,.04,'brass',seg=10))
    at(cyl((1.18,.95,1.35),.010,.80,'brass',ry=math.radians(-8),seg=8)); at(box((.75,-.72,.47),(.78,.34,.09),'leather',.03)); 
    for lx in(.42,1.08): at(box((lx,-.72,.21),(.05,.28,.42),'lacquer'))
piano(4.7,-3.7,math.radians(-14))
# lounge chair and side table in the foreground, left
def chair(cx,cy,r):
    base=Matrix.Translation((cx,cy,0))@Matrix.Rotation(r,4,'Z')
    for c,s,b,tilt in (((0,0,.36),(.72,.74,.20),.07,-4),((0,-.40,.72),(.74,.20,.78),.08,-14),((-.43,-.04,.46),(.16,.80,.44),.065,0),((.43,-.04,.46),(.16,.80,.44),.065,0)):
        o=box(c,s,'leather',b,seg=5); o.matrix_world=base@Matrix.Translation(c)@Matrix.Rotation(math.radians(tilt),4,'X')
    for x in(-.40,.40):
        for y in(-.36,.32): o=cyl((x,y,.11),.018,.22,'brass',seg=10); o.matrix_world=base@Matrix.Translation((x,y,.11))
chair(-3.15,-5.0,math.radians(-28)); chair(-4.7,-2.6,math.radians(-72))
cyl((-3.75,-3.75,.50),.26,.02,'stone',seg=40); cyl((-3.75,-3.75,.25),.02,.5,'brass',seg=12); cyl((-3.75,-3.75,.01),.17,.02,'brass',seg=32)
lathe((-3.70,-3.80,.51),[(0,0),(.036,0),(.042,.09),(.038,.09),(.033,.012),(0,.012)],'glass')
box((-2.9,-3.7,.012),(4.6,3.6,.024),'rug',.008,math.radians(-3))
cyl((-6.6,-1.7,.02),.16,.03,'brass',seg=32); cyl((-6.6,-1.7,.85),.013,1.7,'brass',seg=10); cyl((-6.6,-1.7,1.72),.20,.26,'ivory',.15,32); box((-X+.24,-4.75,.588),(.03,2.7,.010),'glow')
STATIC=[o for o in COL.objects if o.type=='MESH']
# floor is only here to bounce light; the page draws its own mirror-polished one
fl=box((0,-Y/2,-.05),(2*X,Y,.1),'stone')
bpy.ops.wm.save_as_mainfile(filepath=OUT+'room.blend')
S.render.engine='CYCLES'; S.cycles.samples=SPP; S.cycles.max_bounces=5; S.cycles.sample_clamp_indirect=4
w=bpy.data.worlds.new('w'); S.world=w; w.use_nodes=True; w.node_tree.nodes['Background'].inputs[1].default_value=0
def light(name,kind,loc,rot,e,col,size=1,sy=None):
    l=bpy.data.lights.new(name,kind); l.energy=e; l.color=col
    if kind=='AREA': l.shape='RECTANGLE'; l.size=size; l.size_y=sy or size
    o=bpy.data.objects.new(name,l); COL.objects.link(o); o.location=loc; o.rotation_euler=rot; return o
A=[light('city','AREA',(0,.25,2.4),(math.radians(-90),0,0),95,(.62,.74,1),15.8,4.6), light('side','AREA',(X+.25,-Y/2,2.4),(0,math.radians(90),0),48,(.66,.76,1),4.6,Y-.4), light('street','AREA',(0,.3,.5),(math.radians(-115),0,0),26,(1,.62,.36),15.8,1.0),
   light('lamp','AREA',(-6.6,-1.7,1.56),(0,0,0),16,(1,.62,.32),.3), light('coveL','AREA',(-X+.55,-Y/2,H-.05),(math.radians(180),0,0),60,(1,.60,.30),.5,Y-.4), light('coveR','AREA',(X-.55,-Y/2,H-.05),(math.radians(180),0,0),26,(1,.60,.30),.5,Y-.4)]
B=[light('picture','AREA',(PC[0]+.36,PC[1],PC[2]+PH/2+.27),(0,math.radians(38),0),60,(1,.76,.50),.06,1.9)]
bpy.ops.object.select_all(action='DESELECT')
for o in STATIC: o.select_set(True)
bpy.context.view_layer.objects.active=STATIC[0]; bpy.ops.object.convert(target='MESH'); bpy.ops.object.join(); R=bpy.context.object; R.name='room'
bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
# the room is built left-handed; mirror it so the painting is on the right and the second glass wall on the left
R.scale=(-1,1,1); bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.normals_make_consistent(inside=False); bpy.ops.object.mode_set(mode='OBJECT')
for l in A+B:
    m=l.matrix_world.copy(); l.location.x*=-1; d=(m.to_3x3()@Vector((0,0,-1))); d.x*=-1; l.rotation_euler=d.to_track_quat('-Z','Y').to_euler()
for l in A+B:
    if l.data.shape=='RECTANGLE' and l.name in('side','coveL','coveR','picture'): pass
for l in list(R.data.uv_layers): R.data.uv_layers.remove(l)
R.data.uv_layers.new(name='UVMap'); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=math.radians(60),island_margin=.0008,area_weight=0,correct_aspect=True,scale_to_bounds=False); bpy.ops.object.mode_set(mode='OBJECT')
def bake(name,on,off):
    for l in on: l.hide_render=False
    for l in off: l.hide_render=True
    M['glow'].node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value=9 if on is A else 0
    im=bpy.data.images.new(name,RES,RES,float_buffer=True,alpha=False)
    for m in R.data.materials:
        t=m.node_tree; n=t.nodes.get('bk') or t.nodes.new('ShaderNodeTexImage'); n.name='bk'; n.image=im; t.nodes.active=n; n.select=True
    S.render.bake.use_pass_glossy=False if hasattr(S.render.bake,'use_pass_glossy') else None
    S.render.bake.margin=3
    bpy.ops.object.bake(type='COMBINED',pass_filter={'EMIT','DIRECT','INDIRECT','DIFFUSE'})
    a=np.empty(RES*RES*4,'f'); im.pixels.foreach_get(a); return a.reshape(RES,RES,4)[::-1,:,:3].copy()
bpy.context.view_layer.update()
import time; t=time.time()
a=bake('A',A,B); b=bake('B',B,A); print('bake s',round(time.time()-t))
np.save(OUT+'bakeA.npy',a); np.save(OUT+'bakeB.npy',b)
for l in A+B: bpy.data.objects.remove(l)
bpy.data.objects.remove(fl)
bpy.ops.object.select_all(action='DESELECT'); R.select_set(True)
for m in R.data.materials:
    n=m.node_tree.nodes.get('bk'); m.node_tree.nodes.remove(n)
bpy.ops.export_scene.gltf(filepath=OUT+'room.glb',export_format='GLB',use_selection=True,export_materials='EXPORT',export_yup=True)
print('room kB',os.path.getsize(OUT+'room.glb')//1000,'faces',len(R.data.polygons))
