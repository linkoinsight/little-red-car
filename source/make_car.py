# Builds the little red wind-up car. Run in Blender:
#   blender --factory-startup -P make_car.py            -> builds it on screen, step by step
#   blender -b --factory-startup -P make_car.py -- fast -> builds it at once, without a window
import bpy, bmesh, math, os, sys, time
from mathutils import Vector, Quaternion, Euler, Matrix
FAST = 'fast' in sys.argv
HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.dirname(HERE)
bpy.context.preferences.view.show_splash = False
bpy.context.preferences.filepaths.use_auto_save_temporary_files = False

def srgb(h):
    c=[int(h[i:i+2],16)/255 for i in (0,2,4)]
    return tuple(x/12.92 if x<=.04045 else ((x+.055)/1.055)**2.4 for x in c)+(1,)
MATS={}
def mat(name,hexc,rough=.4,metal=0.0,emit=0):
    m=bpy.data.materials.new(name); c=srgb(hexc)
    m.diffuse_color=c; m.roughness=rough; m.metallic=metal*.6
    if m.node_tree is None: m.use_nodes=True
    b=next(n for n in m.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
    b.inputs['Base Color'].default_value=c
    b.inputs['Roughness'].default_value=rough
    b.inputs['Metallic'].default_value=metal
    if 'Coat Weight' in b.inputs and name=='paint': b.inputs['Coat Weight'].default_value=.6
    if emit:
        b.inputs['Emission Color'].default_value=c; b.inputs['Emission Strength'].default_value=emit
    MATS[name]=m
mat('paint','D81E1E',.25); mat('stripe','FFF6E3',.35); mat('glass','35505F',.08)
mat('dark','1B1C21',.75); mat('chrome','D9DEE3',.18,1.0); mat('tyre','24252B',.85)
mat('lamp','FFF1B8',.2,0,.6); mat('tail','FF5A2A',.3,0,.4); mat('brass','E9B23C',.25,.9)
COL=bpy.context.scene.collection
def obj(name,me,mats,loc=(0,0,0),smooth=True):
    o=bpy.data.objects.new(name,me); COL.objects.link(o); o.location=loc
    for m in mats: me.materials.append(MATS[m])
    if smooth:
        for p in me.polygons: p.use_smooth=True
    return o
def from_bm(name,bm):
    me=bpy.data.meshes.new(name); bmesh.ops.recalc_face_normals(bm,faces=bm.faces); bm.to_mesh(me); bm.free(); return me
def subdiv(o,l):
    m=o.modifiers.new('Subdivision','SUBSURF'); m.levels=l; m.render_levels=l; return m

# ---------- the shapes ----------
def body_mesh():
    n=4.2
    def ang(xf): return math.acos(xf**(n/2))
    q=[math.radians(a) for a in (12,38,62)]+[ang(.45),ang(.17)]
    quad=q+[math.pi-a for a in reversed(q)]
    ring=quad+[a+math.pi for a in quad]
    st=[(-1.53,.50,.40,.60),(-1.47,.70,.31,.72),(-1.28,.80,.27,.81),(-.80,.86,.25,.90),(-.2,.87,.25,.94),
        (.5,.87,.25,.95),(1.0,.86,.25,.93),(1.32,.80,.28,.88),(1.48,.70,.33,.80),(1.54,.50,.42,.68)]
    bm=bmesh.new(); rows=[]
    for y,hw,zb,zt in st:
        zc=(zb+zt)/2; hz=(zt-zb)/2; r=[]
        for a in ring:
            c,s=math.cos(a),math.sin(a)
            r.append(bm.verts.new((hw*math.copysign(abs(c)**(2/n),c),y,zc+hz*math.copysign(abs(s)**(2/n),s))))
        rows.append(r)
    N=len(ring)
    for i in range(len(rows)-1):
        for j in range(N):
            f=bm.faces.new((rows[i][j],rows[i][(j+1)%N],rows[i+1][(j+1)%N],rows[i+1][j]))
            if j==4: f.material_index=1       # the stripe over bonnet and boot
            if 11<=j<=17: f.material_index=2  # underneath
    bm.faces.new(rows[0]); bm.faces.new(rows[-1])
    return from_bm('Body',bm)
def cabin_mesh():
    arch=[(-1,0),(-.985,.13),(-.93,.80),(-.86,.92),(-.70,1),(-.17,1.02)]
    arch=arch+[(-x,z) for x,z in reversed(arch)]
    st=[(-.70,.76,.02),(-.60,.76,.06),(-.22,.72,.50),(-.15,.71,.565),(.27,.71,.605),(.35,.71,.605),(.86,.70,.55),(.93,.70,.50),(1.16,.72,.08),(1.24,.72,.02)]
    bm=bmesh.new(); rows=[]
    for y,hw,h in st:
        rows.append([bm.verts.new((hw*x*(1-.10*z*(h/.6)),y,.88+h*z)) for x,z in arch])
    for i in range(len(rows)-1):
        for j in range(len(arch)-1):
            f=bm.faces.new((rows[i][j],rows[i][j+1],rows[i+1][j+1],rows[i+1][j])); m=0
            if j==5 and i not in(1,7): m=1
            if i in(1,7) and 3<=j<=7: m=2                 # windscreen and rear window
            if i in(3,5) and j in(1,9): m=2               # side windows
            f.material_index=m
    cl=bm.edges.layers.float.new('crease_edge')
    for e in bm.edges:
        if len({f.material_index==2 for f in e.link_faces})==2: e[cl]=1.0
    return from_bm('Cabin',bm)
def lathe(name,prof,seg,axis='X',closed=False):
    """prof: (radius, along, material)"""
    bm=bmesh.new(); rows=[]
    for r,a,_ in prof:
        row=[]
        for k in range(seg):
            t=2*math.pi*k/seg; c,s=r*math.cos(t),r*math.sin(t)
            row.append(bm.verts.new({'X':(a,c,s),'Y':(c,a,s),'Z':(c,s,a)}[axis]))
        rows.append(row)
    for i in range(len(rows)-1):
        for k in range(seg):
            f=bm.faces.new((rows[i][k],rows[i][(k+1)%seg],rows[i+1][(k+1)%seg],rows[i+1][k])); f.material_index=prof[i][2]
    f=bm.faces.new(rows[0]); f.material_index=prof[0][2]
    f=bm.faces.new(rows[-1]); f.material_index=prof[-2][2]
    return from_bm(name,bm)
def tube(name,pts,r,seg=8,flat=1.0,closed=False,upv=None):
    bm=bmesh.new(); rows=[]; P=[Vector(p) for p in pts]; n=len(P)
    for i,p in enumerate(P):
        a=P[(i-1)%n] if (closed or i>0) else p; b=P[(i+1)%n] if (closed or i<n-1) else p
        d=(b-a).normalized(); up=Vector((0,1,0)) if abs(d.y)<.9 and flat!=1.0 else (Vector((0,0,1)) if abs(d.z)<.9 else Vector((1,0,0)))
        if upv: up=Vector(upv)
        u=d.cross(up).normalized(); v=d.cross(u).normalized()
        rows.append([bm.verts.new(p+u*r*math.cos(2*math.pi*k/seg)+v*r*flat*math.sin(2*math.pi*k/seg)) for k in range(seg)])
    for i in range(n if closed else n-1):
        A,B=rows[i],rows[(i+1)%n]
        for k in range(seg): bm.faces.new((A[k],A[(k+1)%seg],B[(k+1)%seg],B[k]))
    if not closed: bm.faces.new(rows[0]); bm.faces.new(rows[-1])
    return from_bm(name,bm)
def ball(name,s,u=16,v=10):
    bm=bmesh.new(); bmesh.ops.create_uvsphere(bm,u_segments=u,v_segments=v,radius=1); bmesh.ops.scale(bm,vec=s,verts=bm.verts); return from_bm(name,bm)
def rbox(name,s,bev=.02):
    bm=bmesh.new(); bmesh.ops.create_cube(bm,size=1); bmesh.ops.scale(bm,vec=s,verts=bm.verts)
    bmesh.ops.bevel(bm,geom=list(bm.edges),offset=bev,segments=2,affect='EDGES',profile=.5); return from_bm(name,bm)

WR=.37; WX=.80; WF=-.93; WB=.93
def wheel(name,x,y):
    s=1 if x>0 else -1; h=.15
    p=[(.10,-h,0),(.30,-h,0),(.355,-h*.75,0),(WR,-h*.35,0),(WR,h*.35,0),(.355,h*.75,0),(.31,h,1),(.245,h,1),(.235,h*.72,2),(.12,h*.80,2),(.10,h*1.08,2),(.03,h*1.2,2)]
    me=lathe(name,[(r,a*s,m) for r,a,m in p],20)
    return obj(name,me,['tyre','stripe','chrome'],(x,y,WR))

# ---------- the steps, in the order they are watched ----------
objs={}
def add(o,how='pop',delay=0.0):
    objs[o.name]=o; anim.append((o,how,delay,o.location.copy(),o.rotation_euler.copy())); return o
anim=[]
def s_body():
    o=obj('Body',body_mesh(),['paint','stripe','dark']); subdiv(o,1); add(o,'morph')
def s_cabin():
    o=obj('Cabin',cabin_mesh(),['paint','stripe','glass']); subdiv(o,1); add(o,'rise')
def s_arches():
    for i,(sx,y) in enumerate([(1,WF),(-1,WF),(1,WB),(-1,WB)]):
        o=obj('Wheel well '+str(i+1),lathe('well',[(.43,-.12,0),(.43,.045,0)],24),['dark'],(sx*.80,y,WR+.02),False)
        if sx<0: o.rotation_euler=(0,0,math.pi)
        add(o,'pop',i*.12)
        pts=[(0,.455*math.cos(t),.455*math.sin(t)) for t in [math.radians(-12+204*k/16) for k in range(17)]]
        add(obj('Fender '+str(i+1),tube('fender',pts,.075,8),['paint'],(sx*.83,y,WR+.02)),'pop',.25+i*.12)
def s_wheels():
    for i,(n,x,y) in enumerate([('wheel_FL',WX+.07,WF),('wheel_FR',-WX-.07,WF),('wheel_BL',WX+.07,WB),('wheel_BR',-WX-.07,WB)]):
        add(wheel(n,x,y),'roll',i*.3)
def s_face():
    for i,x in enumerate((.50,-.50)):
        add(obj('Headlamp rim '+str(i+1),lathe('rim',[(.13,.10,0),(.205,.08,0),(.215,-.02,0),(.19,-.07,0),(.165,-.075,0)],24,'Y'),['chrome'],(x,-1.46,.66)),'pop',i*.25)
        add(obj('Headlamp '+str(i+1),ball('lamp',(.17,.085,.17)),['lamp'],(x,-1.51,.66)),'pop',.2+i*.25)
    pts=[(x,-1.60+.10*(abs(x)/.3)**2*.5,.50+.075*(abs(x)/.3)**2) for x in [-.27+.54*k/12 for k in range(13)]]
    add(obj('Smile',tube('smile',pts,.022,6),['dark']),'pop',.6)
def bumper(y0,s,name):
    pts=[]
    for k in range(17):
        t=-1+2*k/16; x=.80*t; pts.append((x,y0-s*(.13*abs(t)**4),.36))
    return obj(name,tube(name,pts,.062,8),['chrome'])
def s_chrome():
    add(bumper(-1.60,-1,'Front bumper'),'front'); add(bumper(1.60,1,'Back bumper'),'back',.2)
    for i,x in enumerate((.57,-.57)): add(obj('Tail lamp '+str(i+1),ball('tail',(.10,.06,.12)),['tail'],(x,1.475,.64)),'pop',.4+i*.1)
    for i,s in enumerate((1,-1)):
        add(obj('Door handle '+str(i+1),rbox('handle',(.05,.17,.035),.012),['chrome'],(s*.885,.42,.80)),'pop',.6+i*.1)
        add(obj('Mirror '+str(i+1),ball('mirror',(.09,.06,.075),12,8),['chrome'],(s*.86,-.42,1.02)),'pop',.7+i*.1)
def s_key():
    me=tube('shaft',[(0,-.14,0),(0,.34,0)],.045,10); k=obj('Key shaft',me,['brass'])
    parts=[k]
    for s in (1,-1):
        c=Vector((s*.25,.36,0)); pts=[c+Vector((.19*math.cos(t),0,.19*math.sin(t))) for t in [2*math.pi*i/24 for i in range(24)]]
        parts.append(obj('loop',tube('loop',pts,.062,8,1.0,True,(0,1,0)),['brass']))
    parts.append(obj('hub',ball('hub',(.10,.07,.10),12,8),['brass'],(0,.36,0)))
    j=join(parts,'key'); j.location=(0,1.60,.80); j.scale=(1.15,)*3; bpy.context.view_layer.update(); add(j,'key')
def join(parts,name):
    bm=bmesh.new(); ml=[]
    for o in parts:
        ev=o.evaluated_get(bpy.context.evaluated_depsgraph_get()); me=ev.to_mesh(); t=me.copy(); ev.to_mesh_clear()
        t.transform(Matrix.LocRotScale(o.location,o.rotation_euler,o.scale))
        idx=[]
        for m in o.data.materials:
            if m not in ml: ml.append(m)
            idx.append(ml.index(m))
        for p in t.polygons: p.material_index=idx[p.material_index] if idx else 0
        bm.from_mesh(t); bpy.data.meshes.remove(t)
    me=bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    for m in ml: me.materials.append(m)
    for o in parts: bpy.data.objects.remove(o)
    o=bpy.data.objects.new(name,me); COL.objects.link(o)
    for p in me.polygons: p.use_smooth=True
    return o
STEPS=[(None,1.6,'It starts with a plain cube'),(s_body,5.0,'Stretch it and push it into a car body'),(s_cabin,3.6,'Raise the roof and cut the windows'),
 (s_arches,3.0,'Room for the wheels, and round fenders'),(s_wheels,3.4,'Four fat little wheels'),(s_face,3.0,'Big eyes and a smile'),
 (s_chrome,3.2,'Chrome bumpers, lamps, mirrors'),(s_key,4.2,'And a wind-up key, for later...'),(None,6.0,'The little red car. Now for the game!')]

def finish():
    for sc in list(bpy.data.objects):
        if sc.name in('Cube',): bpy.data.objects.remove(sc)
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT,'Little red car (Blender).blend'),check_existing=False)
    # one joined copy for the game: body, four wheels, key
    src=[o for o in objs.values() if not(o.name.startswith('wheel_') or o.name=='key')]
    cp=[]
    dg=bpy.context.evaluated_depsgraph_get()
    for o in src:
        c=o.copy(); c.data=o.data.copy(); COL.objects.link(c); cp.append(c)
    bpy.context.view_layer.update()
    b=join(cp,'car_body')
    bpy.ops.object.select_all(action='DESELECT')
    for o in [b]+[x for x in objs.values() if x.name.startswith('wheel_') or x.name=='key']: o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=os.path.join(HERE,'car.glb'),use_selection=True,export_format='GLB',export_apply=True,export_yup=True,export_texcoords=False,export_animations=False)
    tris=sum(len(p.vertices)-2 for o in bpy.context.selected_objects for p in o.data.polygons)
    bpy.data.objects.remove(b); print('EXPORTED tris',tris); bpy.ops.object.select_all(action='DESELECT')

def ease(t): t=max(0,min(1,t)); return t*t*(3-2*t)
def back(t):
    t=max(0,min(1,t)); s=1.9; t-=1; return t*t*((s+1)*t+s)+1
if FAST:
    c=bpy.data.objects.get('Cube'); 
    if c: bpy.data.objects.remove(c)
    for f,_,_ in STEPS:
        if f: f()
    bpy.context.view_layer.update(); finish()
else:
    import blf
    S={'i':-1,'t0':0,'cap':'','last':time.time(),'yaw':math.radians(38),'morph':None,'done':False,'wait':time.time()+2.0}
    for n in('Light','Camera'):
        o=bpy.data.objects.get(n)
        if o: bpy.data.objects.remove(o)
    def view():
        for w in bpy.context.window_manager.windows:
            for a in w.screen.areas:
                if a.type=='VIEW_3D': return w,a
        return None,None
    def caption():
        a=bpy.context.area; r=bpy.context.region
        if not S['cap'] or not r: return
        f=0; blf.size(f,30); tw,th=blf.dimensions(f,S['cap']); x=(r.width-tw)/2; y=46
        blf.enable(f,blf.SHADOW); blf.shadow(f,5,0,0,0,.8); blf.color(f,1,1,1,1); blf.position(f,x,y,0); blf.draw(f,S['cap']); blf.disable(f,blf.SHADOW)
    bpy.types.SpaceView3D.draw_handler_add(caption,(),'WINDOW','POST_PIXEL')
    def setup():
        w,a=view(); sp=a.spaces.active
        sp.shading.type='SOLID'; sp.shading.color_type='MATERIAL'; sp.shading.light='STUDIO'; sp.shading.show_cavity=True; sp.shading.show_shadows=True
        sp.shading.show_specular_highlight=True; sp.overlay.show_cursor=False; sp.overlay.show_relationship_lines=False; sp.overlay.show_object_origins=False
        sp.show_gizmo=False; sp.lens=50
        S['r3d']=sp.region_3d; S['r3d'].view_perspective='PERSP'
        S['area']=a
        c=bpy.data.objects.get('Cube')
        if c: c.location=(0,0,.8); c.scale=(.8,.8,.8); c.select_set(False)
    def cam(dt):
        r=S['r3d']; S['yaw']+=dt*math.radians(S.get('spin',11)); r.view_location=Vector((0,0,.62)); r.view_distance=S.get('dist',7.5)
        r.view_rotation=Euler((math.radians(68),0,S['yaw'])).to_quaternion()
    def start(i):
        S['i']=i; S['t0']=time.time(); f,d,cap=STEPS[i]; S['cap']=cap
        anim.clear()
        if f: f()
        for o,how,dl,loc,rot in anim:
            if how=='morph':
                c=bpy.data.objects.get('Cube')
                if c: bpy.data.objects.remove(c)
                B=[v.co.copy() for v in o.data.vertices]; A=[]
                for p in B:
                    q=Vector((p.x/.87,p.y/1.54,(p.z-.6)/.35)); m=max(abs(q.x),abs(q.y),abs(q.z)); A.append(Vector((q.x/m*.8,q.y/m*.8,.8+q.z/m*.8)))
                S['morph']=(o,A,B); pose(o,how,0,loc,rot)
            else: pose(o,how,0,loc,rot)
    def pose(o,how,t,loc,rot):
        if how=='morph':
            _,A,B=S['morph']; a=ease(t/.45); b=ease((t-.45)/.5)
            for v,p,q in zip(o.data.vertices,A,B):
                box=Vector((p.x*1.09,p.y*1.92,.6+(p.z-.8)*.44)); v.co=p.lerp(box,a).lerp(q,b)
            o.data.update()
        elif how=='rise': k=max(.001,back(t)); o.scale=(1,1,k); o.location=(loc.x,loc.y,loc.z+.88*(1-k))
        elif how=='roll': e=ease(t); o.location=loc+Vector((math.copysign(2.4,loc.x)*(1-e),0,0)); o.rotation_euler=(0,0,0); o.scale=(1,1,1) if t>0 else (.001,)*3; o.location.z=loc.z+.5*abs(math.sin(t*math.pi*2))*(1-t)
        elif how in('front','back'): o.location=loc+Vector((0,(-1.6 if how=='front' else 1.6)*(1-ease(t)),0)); o.scale=(1,1,1) if t>0 else (.001,)*3
        elif how=='key': o.location=loc+Vector((0,1.7*(1-ease(t/.4)),0)); o.rotation_euler=(0,ease((t-.4)/.6)*math.pi*4,0); o.scale=(1,1,1) if t>0 else (.001,)*3
        else: o.scale=(max(.001,back(t)),)*3
        if o.name=='key' and t>0: o.scale=(1.15,)*3
    def tick():
        try:
            now=time.time(); dt=min(.15,now-S['last']); S['last']=now
            if 'r3d' not in S:
                if now<S['wait']: return .1
                setup(); start(0)
            f,d,cap=STEPS[S['i']]; t=now-S['t0']
            for o,how,dl,loc,rot in anim:
                L={'morph':3.9,'rise':1.6,'roll':1.1,'key':3.2}.get(how,.6)
                pose(o,how,max(0,min(1,(t-dl)/L)),loc,rot)
            S['spin']=11 if S['i']<8 else 34
            cam(dt); S['area'].tag_redraw()
            if t>d:
                if S['i']+1<len(STEPS):
                    for o,how,dl,loc,rot in anim: pose(o,how,1,loc,rot)
                    start(S['i']+1)
                else:
                    S['cap']='Little red car'; finish(); open(os.path.join(HERE,'watched.txt'),'w').write('done %.1f'%now); return None
            return 1/30
        except Exception as e:
            import traceback; open(os.path.join(HERE,'watch_error.txt'),'w').write(traceback.format_exc()); return None
    bpy.app.timers.register(tick,first_interval=.5)


