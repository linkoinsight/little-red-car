# The playroom: toys, walls, sunlight. Everything is lit here in Blender (Cycles) and baked, so that the game itself is light to run.
import bpy, bmesh, math, os, json, random, sys
from collections import defaultdict
from mathutils import Vector, Matrix, Euler
HERE=os.path.dirname(os.path.dirname(os.path.abspath(__file__))); random.seed(4)
Q=float(os.environ.get('Q','1'))
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
sc=bpy.context.scene; COL=sc.collection
W,D,H=160,110,62
def lin(h):
    c=[int(h[i:i+2],16)/255 for i in (0,2,4)]; return tuple(x/12.92 if x<=.04045 else ((x+.055)/1.055)**2.4 for x in c)+(1,)
M={}
def mat(h):
    if h in M: return M[h]
    m=bpy.data.materials.new(h)
    if m.node_tree is None: m.use_nodes=True
    b=next(n for n in m.node_tree.nodes if n.type=='BSDF_PRINCIPLED'); b.inputs['Base Color'].default_value=lin(h); b.inputs['Roughness'].default_value=1
    if 'Specular IOR Level' in b.inputs: b.inputs['Specular IOR Level'].default_value=0
    M[h]=m; return m
objs=[]; coll=[]
# game coordinates: x, z on the floor, y up, a = turn about y.   Blender: (x,-z,y)
def fin(bm,parts_mat,name):
    me=bpy.data.meshes.new(name); bmesh.ops.recalc_face_normals(bm,faces=bm.faces); bm.to_mesh(me); bm.free()
    for h in parts_mat: me.materials.append(mat(h))
    o=bpy.data.objects.new(name,me); COL.objects.link(o); return o
def box(sx,sy,sz,c,bev=.15,cuts=0,at=(0,0,0),rot=(0,0,0)):
    bm=bmesh.new(); bmesh.ops.create_cube(bm,size=1); bmesh.ops.scale(bm,vec=(sx,sz,sy),verts=bm.verts)
    ed=list(bm.edges)
    if bev: bmesh.ops.bevel(bm,geom=ed,offset=bev,segments=2,affect='EDGES',profile=.5)
    if cuts:
        lo=[e for e in bm.edges if e.calc_length()>max(1.0,min(sx,sy,sz)*.5)]; bmesh.ops.subdivide_edges(bm,edges=lo,cuts=cuts,use_grid_fill=True)
    o=fin(bm,[c],'box'); o.location=(at[0],-at[2],at[1]); o.rotation_euler=rot; return o
def ball(r,c,at,s=(1,1,1),u=22,v=14):
    bm=bmesh.new(); bmesh.ops.create_uvsphere(bm,u_segments=u,v_segments=v,radius=r); o=fin(bm,[c],'ball'); o.location=(at[0],-at[2],at[1]); o.scale=(s[0],s[2],s[1]); return o
def cyl(r1,r2,h,c,at,seg=20,rot=(0,0,0),rings=3):
    bm=bmesh.new(); rows=[]
    for i in range(rings+1):
        t=i/rings; r=r1+(r2-r1)*t; rows.append([bm.verts.new((r*math.cos(2*math.pi*k/seg),r*math.sin(2*math.pi*k/seg),h*t)) for k in range(seg)])
    for i in range(rings):
        for k in range(seg): bm.faces.new((rows[i][k],rows[i][(k+1)%seg],rows[i+1][(k+1)%seg],rows[i+1][k]))
    for r in(rows[0],rows[-1]):
        c0=bm.verts.new((0,0,r[0].co.z))
        for k in range(seg): bm.faces.new((r[k],r[(k+1)%seg],c0))
    o=fin(bm,[c],'cyl'); o.location=(at[0],-at[2],at[1]); o.rotation_euler=rot; return o
def ring(R,r,c,at,rot=(0,0,0)):
    bm=bmesh.new(); A,B=28,10; g=[[bm.verts.new(((R+r*math.cos(2*math.pi*j/B))*math.cos(2*math.pi*i/A),(R+r*math.cos(2*math.pi*j/B))*math.sin(2*math.pi*i/A),r*math.sin(2*math.pi*j/B))) for j in range(B)] for i in range(A)]
    for i in range(A):
        for j in range(B): bm.faces.new((g[i][j],g[(i+1)%A][j],g[(i+1)%A][(j+1)%B],g[i][(j+1)%B]))
    o=fin(bm,[c],'ring'); o.location=(at[0],-at[2],at[1]); o.rotation_euler=rot; return o
def text(s,size,depth,c,at,rot):
    cu=bpy.data.curves.new('t','FONT'); cu.body=s; cu.size=size; cu.extrude=depth; cu.align_x='CENTER'; cu.align_y='CENTER'; cu.resolution_u=3; cu.offset=size*.02
    o=bpy.data.objects.new('t',cu); COL.objects.link(o); bpy.context.view_layer.update(); me=bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); bpy.data.objects.remove(o)
    me.materials.clear(); me.materials.append(mat(c))
    for p in me.polygons: p.material_index=0
    q=bpy.data.objects.new('t',me); COL.objects.link(q); q.location=(at[0],-at[2],at[1]); q.rotation_euler=rot; return q
def group(name,parts,x=0,z=0,a=0,y=0):
    bpy.context.view_layer.update(); bm=bmesh.new(); ml=[]
    for o in parts:
        me=o.data.copy(); me.transform(o.matrix_world); ix=[]
        for m in me.materials:
            if m not in ml: ml.append(m)
            ix.append(ml.index(m))
        idx=[ix[p.material_index] for p in me.polygons]
        me.materials.clear()
        for m in ml: me.materials.append(m)
        for p,i in zip(me.polygons,idx): p.material_index=i
        bm.from_mesh(me)
    me=bpy.data.meshes.new(name)
    for m in ml: me.materials.append(m)
    bm.to_mesh(me); bm.free()
    for o in parts: bpy.data.objects.remove(o)
    o=bpy.data.objects.new(name,me); COL.objects.link(o); o.location=(x,-z,y); o.rotation_euler=(0,0,a); objs.append(o); return o
def cbox(x,z,w,d,a=0): coll.append(dict(x=x,z=z,w=w/2,d=d/2,a=a))
def cr(x,z,r): coll.append(dict(x=x,z=z,r=r))
RED,BLUE,YEL,GRN,CRM,ORG,TEAL,PINK,WOOD,INK='D8322A','2F7DE1','F4B41A','35A853','FFF0D2','F07F2B','2A9D9D','F08BA8','D9A566','2A2530'
R90=math.pi/2
def letter(ch,c,x,z,a,y=0,s=5.2):
    p=[box(s,s,s,CRM,.35,2,at=(0,s/2,0))]; e=s*.5
    for k in range(4):
        ang=k*R90; n=(math.sin(ang),-math.cos(ang)); p.append(text(ch,s*.9,.09,c,(n[0]*e,s*.5,-n[1]*e),(R90,0,ang)))
        for yy in(.5,s-.5): p.append(box(s-1.1,.36,.14,c,0,0,at=(n[0]*e,yy,-n[1]*e),rot=(0,0,ang)))
    group('block '+ch,p,x,z,a,y)
    if y==0: cbox(x,z,s,s,a)
for ch,c,dx,da in(('R',RED,-6.2,.12),('E',BLUE,0,-.08),('D',GRN,6.3,.2)): letter(ch,c,2+dx,25+abs(dx)*.12,da)
letter('C',YEL,-29,-20,.5); letter('A',RED,-23,-19,.2); letter('R',BLUE,-26.2,-19.8,.32,5.2)
def duck(x,z,a,k=1):
    p=[ball(3.4*k,'FFD02E',(0,2.6*k,0),(1,.82,1.25)),ball(2.1*k,'FFD02E',(0,6.1*k,1.7*k)),cyl(1.7*k,1.5*k,1.8*k,'FFD02E',(0,4*k,1.2*k)),ball(1*k,ORG,(0,5.75*k,3.9*k),(1.05,.35,1)),ball(.34*k,INK,(1.05*k,6.7*k,3.25*k),u=10,v=8),ball(.34*k,INK,(-1.05*k,6.7*k,3.25*k),u=10,v=8),
       ball(1.8*k,'F4B91D',(2.75*k,3*k,-.3*k),(.4,.65,1.2),16,10),ball(1.8*k,'F4B91D',(-2.75*k,3*k,-.3*k),(.4,.65,1.2),16,10),cyl(1.4*k,.1,2.6*k,'FFD02E',(0,3.2*k,-3.1*k),rot=(-R90*.55,0,0))]
    group('duck',p,x,z,a); cr(x,z,3.6*k)
duck(27,24,.6)
p=[cyl(4,4,1,WOOD,(0,0,0),28),cyl(.8,.6,9.6,WOOD,(0,1,0))]; y=2.1
for R,c in((3.0,RED),(2.6,ORG),(2.25,YEL),(1.9,GRN),(1.55,BLUE)): p.append(ring(R,1.12,c,(0,y,0))); y+=1.75
p.append(ball(1.15,RED,(0,10.8,0))); group('rings',p,-13,-24); cr(-13,-24,4)
group('loose ring',[ring(2.8,1.05,PINK,(0,1.05,0))],-6,-29); cr(-6,-29,3.6)
def crayon(c,x,z,a,L=9,r=.62):
    p=[cyl(r,r,L,c,(0,r,-L/2),12,(R90,0,0)),cyl(r*.99,r*.4,1.3,c,(0,r,L/2),12,(R90,0,0),1),cyl(r*1.03,r*1.03,L*.72,CRM,(0,r,-L*.36),12,(R90,0,0),4)]
    for t in(.33,-.33): p.append(cyl(r*1.07,r*1.07,.35,INK,(0,r,L*t),12,(R90,0,0),1))
    group('crayon',p,x,z,a); cbox(x,z,1.4,L+1.8,a)
crayon(BLUE,38.5,28,1.2,8); crayon(GRN,46,20,-.5,8); crayon(ORG,-14,24,1.9); crayon(PINK,-45,-27,.35); crayon(RED,29,-32.5,1.4,7); crayon(TEAL,-74,3,.2,8)
def pencil(x,z,a,L=15,r=.8):
    p=[cyl(r,r,L,YEL,(0,r*.87,-L/2),6,(R90,0,0),6),cyl(r,.24,2.2,'EBC898',(0,r*.87,L/2),6,(R90,0,0),1),cyl(.26,.02,.6,INK,(0,r*.87,L/2+2.15),6,(R90,0,0),1),cyl(r*1.05,r*1.05,1.2,'C9CED6',(0,r*.87,-L/2-1.2),12,(R90,0,0),1),cyl(r,r*.9,1.4,PINK,(0,r*.87,-L/2-2.6),12,(R90,0,0),1)]
    group('pencil',p,x,z,a); cbox(x,z,1.7,L+4.6,a)
pencil(13,-32,1.62)
def book(w,h,d,c,y,a): return [box(w,h*.14,d,c,.08,2,at=(0,y+h*.07,0),rot=(0,0,a)),box(w,h*.14,d,c,.08,2,at=(0,y+h*.93,0),rot=(0,0,a)),box(w*.95,h*.74,d*.94,'F7EBD0',0,2,at=(0,y+h*.5,0),rot=(0,0,a)),box(.3,h,d,c,.08,1,at=(-math.cos(a)*w/2,y+h/2,math.sin(a)*w/2),rot=(0,0,a))]
group('books',book(13,2.2,9.5,TEAL,0,0)+book(11.5,1.8,8.6,RED,2.2,.22)+book(9.6,2.3,7.4,BLUE,4,-.15),-39,-26,.5); cbox(-39,-26,13.4,9.8,.5)
def beach(x,z,r):
    bm=bmesh.new(); bmesh.ops.create_uvsphere(bm,u_segments=24,v_segments=16,radius=r)
    for f in bm.faces:
        c=f.calc_center_median(); f.material_index=(int((math.atan2(c.y,c.x)+math.pi)/(2*math.pi)*6)%6) if abs(c.z)<r*.965 else 1
    o=fin(bm,[RED,CRM,BLUE,CRM,YEL,CRM],'ball'); o.location=(0,0,r); o.rotation_euler=(.5,.35,0); group('ball',[o],x,z); cr(x,z,r*.86)
beach(56,-11,4.2); beach(-73.5,-48,5)
def gate(x,z):
    p=[]
    for s in(1,-1):
        for k,c in enumerate((BLUE,YEL,RED)): p.append(box(2.7,2.7,2.7,c,.2,1,at=(0,1.35+k*2.7,s*7.6)))
        p.append(cyl(1.9,.05,2.6,GRN,(0,10.4,s*7.6),20)); cbox(x,z+s*7.6,2.7,2.7)
    p.append(box(2.3,2.3,17.9,CRM,.2,4,at=(0,9.25,0)))
    for s in(1,-1):
        for i in range(12):
            for j in range(2):
                if (i+j)%2==0: p.append(box(.12,.72,1.05,INK,0,0,at=(s*1.17,9.25+(j-.5)*.72,(i-5.5)*1.05)))
    group('gate',p,x,z)
gate(8,43)
for i in range(9):
    t=i/8; x=31+t*14; z=-9.5-math.sin(t*math.pi)*2.0; a=.45*math.cos(t*math.pi)+R90
    p=[box(3,5.4,.9,INK if i%2 else CRM,.12,1,at=(0,2.7,0))]; d='FFF0D2' if i%2 else 'D8322A'
    pick=random.sample([(-.8,1.6),(.8,1.6),(0,1.35),(-.8,.8),(.8,.8)],3+i%3)
    for s in(1,-1):
        p.append(box(2.4,.16,.06,d,0,0,at=(0,2.7,s*.46)))
        for q in pick:
            for e in(1,-1): p.append(cyl(.27,.27,.06,d,(e*q[0],2.7+e*q[1],s*.47+.03),8,(R90,0,0),1))
    group('domino',p,x,z,a); cr(x,z,1.3)
for x,z,r,c in((-24,24,1.3,BLUE),(-20.5,27.5,1.0,GRN),(-26,28,1.1,RED),(18,-8,1.1,TEAL),(75,34,1.4,ORG),(75,-20,1.2,PINK)): group('marble',[ball(r,c,(0,r,0),u=16,v=10)],x,z); cr(x,z,r)
def teddy(x,z,a,k=1):
    F,L='B9793F','E8C08A'; p=[ball(5*k,F,(0,5*k,0),(1,1.08,.92)),ball(3.7*k,L,(0,5*k,1.75*k),(.9,.95,.85)),ball(3.9*k,F,(0,13*k,.4*k)),ball(1.75*k,L,(0,12.2*k,3.6*k),(1,.8,.8),16,10),ball(.6*k,INK,(0,12.9*k,4.9*k),(1.2,.8,.7),10,8)]
    for s in(1,-1): p+=[ball(1.45*k,F,(s*3*k,16*k,.2*k),(1,1,.6),14,10),ball(.95*k,L,(s*3*k,16*k,.85*k),(1,1,.5),12,8),ball(.42*k,INK,(s*1.4*k,13.9*k,3.95*k),u=10,v=8),ball(2*k,F,(s*4.9*k,6.8*k,1.6*k),(.85,1.7,.9),16,10),ball(2.3*k,F,(s*3.4*k,2*k,5*k),(.85,.85,1.7),16,10),ball(1.5*k,L,(s*3.4*k,2.1*k,8.5*k),(.9,.95,.35),14,10)]
    p+=[box(3*k,1.5*k,1*k,RED,.3,1,at=(s*1.6*k,9.4*k,4*k),rot=(0,s*.35,0)) for s in(1,-1)]+[ball(.75*k,RED,(0,9.4*k,4.2*k),u=10,v=8)]
    group('teddy',p,x,z,a); cr(x,z,5*k)
teddy(73.5,-48.5,-.75,.95)
def wall(w,h,hole=None,upper='BFD3C6',lower='F3E6CB'):
    st=2.5; xs=[-w/2+i*w/round(w/st) for i in range(round(w/st)+1)]; ys=[0,1.8,3.6]+[3.6+(h-3.6)*i/22 for i in range(1,23)]
    if hole:
        for v in hole[:2]: xs[min(range(len(xs)),key=lambda q:abs(xs[q]-v))]=v
        for v in hole[2:]: ys[min(range(3,len(ys)),key=lambda q:abs(ys[q]-v))]=v
        xs.sort(); ys.sort()
    ys[min(range(3,len(ys)),key=lambda q:abs(ys[q]-18))]=18
    bm=bmesh.new(); g=[[bm.verts.new((x,0,y)) for x in xs] for y in ys]
    for i in range(len(ys)-1):
        for j in range(len(xs)-1):
            mx,my=(xs[j]+xs[j+1])/2,(ys[i]+ys[i+1])/2
            if hole and hole[0]<mx<hole[1] and hole[2]<my<hole[3]: continue
            f=bm.faces.new((g[i][j],g[i][j+1],g[i+1][j+1],g[i+1][j])); f.material_index=0 if my>18 else 1
    o=fin(bm,[upper,lower],'wall')
    for f in o.data.polygons:
        if f.normal.y>0: o.data.flip_normals(); break
    return [o,box(w,3.4,.8,'FFFFFF',.2,3,at=(0,1.7,.4)),box(w,.9,.9,'FFFFFF',.15,3,at=(0,18,.45))]
p=wall(D,H,(-22,22,20,52))
for x in(-22,22): p.append(box(1.6,33.6,1.6,'FFFFFF',.2,0,at=(x,36,.3)))
for y in(20,52): p.append(box(47,1.6,2.4 if y==20 else 1.6,'FFFFFF',.2,0,at=(0,y,.6)))
for x in(-7.3,7.3): p.append(box(.9,32,.9,'FFFFFF',.1,0,at=(x,36,0)))
p.append(box(44,.9,.9,'FFFFFF',.1,0,at=(0,36,0)))
for s in(1,-1):
    bm=bmesh.new(); g=[[bm.verts.new((s*(25+i*.75),-(1.2+.75*math.sin(i*1.7)),y)) for i in range(13)] for y in(7,14,22,30,38,46,55)]
    for a_ in range(6):
        for b_ in range(12): bm.faces.new((g[a_][b_],g[a_][b_+1],g[a_+1][b_+1],g[a_+1][b_]))
    c_=fin(bm,['E8705A'],'curtain')
    if sum(f.normal.y for f in c_.data.polygons)>0: c_.data.flip_normals()
    p.append(c_)
p.append(cyl(.5,.5,76,WOOD,(-38,55.6,1.6),10,(0,R90,0),1)); group('wall window',p,W/2,0,-R90)
def frame(x,y,w,h,c,bg): return [box(w,h,.7,c,.15,0,at=(x,y,.35)),box(w-1.8,h-1.8,.2,bg,0,0,at=(x,y,.75))]
p=wall(W,H)+frame(-38,34,20,15,WOOD,'9BD0E8')+[ball(2.2,YEL,(-43,37,.8),(1,1,.08),16,8),box(18.2,3.4,.1,GRN,0,0,at=(-38,29.3,.92))]
p+=frame(-8,35,13,17,RED,CRM)+[text('GO',6.5,.08,RED,(-8,35.4,.92),(R90,0,0))]
p+=frame(20,33,18,13,'FFFFFF','F7D6C4')+[ball(3,RED,(20,32,.86),(1.5,.7,.06),16,8),ball(2.1,RED,(20,33.8,.86),(1.1,.9,.06),16,8),ball(1.3,INK,(17.2,30.4,.98),(1,1,.06),14,8),ball(1.3,INK,(22.8,30.4,.98),(1,1,.06),14,8)]
group('wall top',p,0,-D/2,0)
p=wall(D,H)+[box(27,50,.8,'FFFFFF',.2,2,at=(4,25,.4)),box(23,48,.7,'C98F55',.15,3,at=(4,24,.75))]
for yy in(12,35): p+=[box(16,18,.35,'B97F47',.1,2,at=(4,yy,1.15))]
p+=[ball(1.3,'E9C46A',(13,23,2.4),u=14,v=10)]; group('wall door',p,-W/2,0,R90)
p=wall(W,H)+[box(70,1.4,7,WOOD,.2,5,at=(-10,30,3.5))]
for i in range(15): hh=random.uniform(8,12.5); p.append(box(1.9,hh,5.2,random.choice([RED,BLUE,GRN,YEL,TEAL,ORG,PINK]),.15,1,at=(-40+i*2.1,30.7+hh/2,3)))
p+=[ball(3,BLUE,(2,33.7,3.4)),box(5,5,5,RED,.3,1,at=(10,33.2,3.5)),box(5,5,5,YEL,.3,1,at=(16,33.2,3.5)),box(5,5,5,GRN,.3,1,at=(13,38.2,3.5))]
p+=frame(46,36,16,20,BLUE,'FBE7A8')+[text('1 2 3',5.4,.08,BLUE,(46,38.5,.92),(R90,0,0)),ring(2.4,.4,RED,(46,31.5,.9),(R90,0,0))]
group('wall bottom',p,0,D/2,math.pi)
bpy.context.view_layer.update()
print('objects',len(objs),'tris',sum(len(q.vertices)-2 for o in objs for q in o.data.polygons),flush=True)
json.dump({'colliders':[{k:round(v,3) for k,v in c.items()} for c in coll]},open(os.path.join(HERE,'props.json'),'w'))
bpy.ops.mesh.primitive_plane_add(size=1); fl=bpy.context.object; fl.scale=(W+2,D+2,1); fl.data.materials.append(mat('D9A874'))
X=W/2+.6
for a in([(X,-55,-1),(X,-22,-1),(X,-22,200),(X,-55,200)],[(X,22,-1),(X,300,-1),(X,300,200),(X,22,200)],[(X,-23,-1),(X,23,-1),(X,23,20),(X,-23,20)],[(X,-23,52),(X,23,52),(X,23,200),(X,-23,200)],[(X,-300,-1),(X,-55,-1),(X,-55,200),(X,-300,200)]):
    bm=bmesh.new(); bm.faces.new([bm.verts.new(v) for v in a]); fin(bm,['BFD3C6'],'shade')
wd=bpy.data.worlds.new('w'); sc.world=wd
if wd.node_tree is None: wd.use_nodes=True
bg=next(n for n in wd.node_tree.nodes if n.type=='BACKGROUND'); bg.inputs[0].default_value=(1,.95,.93,1); bg.inputs[1].default_value=.86
L=bpy.data.lights.new('sun','SUN'); L.energy=2.1; L.angle=.02; L.color=(1,.84,.6); lo=bpy.data.objects.new('sun',L); COL.objects.link(lo)
el=math.radians(40); d=Vector((-math.cos(el)*math.cos(.22),math.cos(el)*math.sin(.22),-math.sin(el))); lo.rotation_euler=d.to_track_quat('-Z','Y').to_euler()
sc.render.engine='CYCLES'; sc.cycles.max_bounces=4; sc.view_settings.view_transform='Standard'
if 'light' in sys.argv or 'all' in sys.argv:
    old=fl.data.materials[0]; fl.data.materials[0]=mat('E7E7E7'); sc.view_settings.exposure=math.log2(1/lin('E7E7E7')[0])
    for o in bpy.data.objects:
        if o is not fl: o.visible_camera=False
    c=bpy.data.cameras.new('c'); c.type='ORTHO'; c.ortho_scale=W; c.clip_end=500; co=bpy.data.objects.new('c',c); co.location=(0,0,300); COL.objects.link(co); sc.camera=co
    k=.5 if Q<1 else 1; sc.render.resolution_x=int(2048*k); sc.render.resolution_y=int(1408*k); sc.cycles.samples=int(64*Q); sc.cycles.use_denoising=True
    sc.render.image_settings.file_format='JPEG'; sc.render.image_settings.quality=88; sc.render.filepath=os.path.join(HERE,'light.jpg'); bpy.ops.render.render(write_still=True); print('LIGHT OK',flush=True)
    fl.data.materials[0]=old
if 'props' in sys.argv or 'all' in sys.argv:
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        a=o.data.color_attributes.new('Col','FLOAT_COLOR','CORNER'); o.data.color_attributes.active_color=a; o.data.color_attributes.render_color_index=0; o.select_set(True)
    bpy.context.view_layer.objects.active=objs[0]; sc.cycles.samples=int(160*Q); sc.cycles.use_denoising=False
    bpy.ops.object.bake(type='DIFFUSE',target='VERTEX_COLORS',pass_filter={'DIRECT','INDIRECT','COLOR'}); print('BAKED',flush=True)
    # calm the grain: corners that meet, with the same paint and nearly the same direction, share their light
    for o in objs:
        me=o.data; at=me.color_attributes['Col'].data; acc=defaultdict(list); new={}
        for p in me.polygons:
            for li in p.loop_indices: acc[(me.loops[li].vertex_index,p.material_index)].append((li,p.normal.copy()))
        for ls in acc.values():
            for li,n in ls:
                c=Vector((0,0,0)); k=0
                for lj,m2 in ls:
                    if n.dot(m2)>.72: c+=Vector(at[lj].color[:3]); k+=1
                new[li]=c/max(k,1)
        for li,c in new.items(): at[li].color=(min(1,c.x),min(1,c.y),min(1,c.z),1)
    one=mat('ffffff')
    for o in objs:
        for p in o.data.polygons: p.material_index=0
        o.data.materials.clear(); o.data.materials.append(one)
    kw=dict(filepath=os.path.join(HERE,'world.glb'),use_selection=True,export_format='GLB',export_normals=False,export_texcoords=False,export_animations=False,export_yup=True)
    if 'export_vertex_color' in bpy.ops.export_scene.gltf.get_rna_type().properties.keys(): kw['export_vertex_color']='ACTIVE'
    bpy.ops.export_scene.gltf(**kw); print('WORLD OK',flush=True)
