"""Mesh hiệu ứng: dựng, remesh, tô vertex colour bằng Blender rồi xuất src/assets/generated/vfx.glb. Hệ trục game: tiến = +Z, lên = +Y."""
import bpy, bmesh, math, random, os
from mathutils import Vector, Matrix, noise, Euler
HERE = os.path.dirname(os.path.abspath(__file__))
bpy.ops.wm.read_factory_settings(use_empty=True)
C = bpy.context
random.seed(7)
def G(x,y,z): return Vector((x,-z,y))      # toạ độ game -> Blender
def link(me, n):
    o = bpy.data.objects.new(n, me); C.scene.collection.objects.link(o); return o
def active(o):
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); C.view_layer.objects.active = o
def prim(kind, n='p', loc=(0,0,0), rot=(0,0,0), sc=(1,1,1), **k):
    bm = bmesh.new()
    if kind=='ico': bmesh.ops.create_icosphere(bm, subdivisions=k.get('sub',2), radius=k.get('r',1))
    if kind=='cube': bmesh.ops.create_cube(bm, size=k.get('s',1))
    if kind=='cone': bmesh.ops.create_cone(bm, cap_ends=True, segments=k.get('seg',12), radius1=k.get('r1',1), radius2=k.get('r2',0), depth=k.get('d',1))
    me = bpy.data.meshes.new(n); bm.to_mesh(me); bm.free()
    o = link(me, n); o.matrix_world = Matrix.LocRotScale(G(*loc), Euler([math.radians(a) for a in rot]), Vector((sc[0],sc[2],sc[1])))
    me.transform(o.matrix_world); o.matrix_world = Matrix(); return o
def mod(o, t, **k):
    m = o.modifiers.new(t, t)
    for a,b in k.items(): setattr(m, a, b)
    active(o); bpy.ops.object.modifier_apply(modifier=m.name); return o
def join(os_, n):
    active(os_[0]); [o.select_set(True) for o in os_]; bpy.ops.object.join(); o = os_[0]; o.name = n; o.data.name = n; return o
def fuse(os_, n, vox=.05, ratio=1, smooth=2):
    o = join(os_, n); mod(o,'REMESH',mode='VOXEL',voxel_size=vox)
    if smooth: mod(o,'SMOOTH',factor=.5,iterations=smooth)
    if ratio<1: mod(o,'DECIMATE',ratio=ratio)
    return o
def paint(o, f, smooth=True):
    """f(vị trí theo trục game, pháp tuyến) -> RGB."""
    me = o.data
    if 'Col' in me.color_attributes: me.color_attributes.remove(me.color_attributes['Col'])
    a = me.color_attributes.new('Col','FLOAT_COLOR','POINT')
    for i,v in enumerate(me.vertices):
        p = Vector((v.co.x, v.co.z, -v.co.y)); nn = Vector((v.normal.x, v.normal.z, -v.normal.y))
        a.data[i].color = (*f(p,nn),1)
    me.color_attributes.active_color = a
    for pl in me.polygons: pl.use_smooth = smooth
    return o
def flat(c): return lambda p,n: c
def displace(o, amp, freq, seed=0, k=None):
    for v in o.data.vertices:
        d = noise.fractal(v.co*freq+Vector((seed,)*3), 1.0, 2.0, 3)
        v.co += v.normal*d*amp*(k(v.co) if k else 1)
    o.data.update(); return o
OUT = []
def done(o): OUT.append(o); return o
def lathe(n, pts, seg=32):
    vs, fs = [], []
    for r,y in pts:
        for i in range(seg):
            a = i/seg*math.tau; vs.append(G(math.cos(a)*r, y, math.sin(a)*r))
    for j in range(len(pts)-1):
        for i in range(seg): fs.append((j*seg+i, j*seg+(i+1)%seg, (j+1)*seg+(i+1)%seg, (j+1)*seg+i))
    me = bpy.data.meshes.new(n); me.from_pydata(vs,[],fs); me.update(); return link(me,n)
SKIN=(1,.86,.72); INK=(.10,.07,.15); INK2=(.24,.14,.36); PAPER=(.98,.95,.86); GOLD=(1,.78,.28); WOOD=(.62,.3,.16); RED=(.92,.16,.16)

# --- nắm đấm khổng lồ (đấm theo +Z)
def rbox(loc, sc, c, rot=(0,0,0), b=.3):
    o = prim('cube', sc=(1,1,1)); mod(o,'BEVEL',width=b,segments=3); o.data.transform(Matrix.LocRotScale(G(*loc),Euler([math.radians(a) for a in rot]),Vector((sc[0],sc[2],sc[1])))); o.data.update()
    return paint(o, flat(c))
P = [rbox((0,0,-.12),(1.0,.86,.62),SKIN)]
for i in range(4):
    x = -.375+i*.25; h=.02*(1.5-abs(i-1.5))
    P += [rbox((x,.17+h,.27),(.25,.5,.42),(1,.74,.6),b=.34), rbox((x,-.17,.23),(.24,.34,.4),SKIN,b=.34)]     # đốt gập và khớp ngón ửng đỏ
P += [rbox((.2,-.3,.4),(.62,.24,.26),SKIN,rot=(0,14,0),b=.36), rbox((0,0,-.62),(.6,.6,.55),SKIN), rbox((0,0,-.95),(.82,.78,.3),(.97,.97,1)), rbox((0,0,-.95),(.84,.8,.09),(.95,.2,.14),b=.2)]
done(join(P,'fist'))
# --- lưỡi lửa: 3 biến thể
for k in range(3):
    o = lathe(f'flame{k}', [(.02,-.1),(.3,0),(.42,.22),(.36,.5),(.26,.8),(.15,1.1),(.05,1.4),(.005,1.6)], 18)
    for v in o.data.vertices:
        y=v.co.z; a=y*2.2+k*2.1; s=max(0,y)
        v.co.x += math.sin(a)*.16*s; v.co.y += math.cos(a*1.3)*.12*s
    mod(o,'SUBSURF',levels=1); displace(o,.16,2.4,k*9)
    done(paint(o, lambda p,n: (1,.97,.62) if p.y<.25 else ((1,.72,.16) if p.y<.75 else ((1,.38,.08) if p.y<1.15 else (.86,.12,.1)))))
# --- vương miện mực bắn
def crown(n, spikes, h, seed):
    random.seed(seed); P=[]
    for i in range(spikes):
        a=i/spikes*math.tau+random.uniform(-.1,.1); hh=h*random.uniform(.55,1.2)
        for j in range(7):
            t=j/6; r=.72+t*.5+t*t*.22; s=.17*(1-t*.75); P.append(prim('ico',loc=(math.cos(a)*r,hh*t*(1.25-.35*t),math.sin(a)*r),sc=(s,s*1.3,s),sub=2))
        if random.random()<.8: s=random.uniform(.05,.1); P.append(prim('ico',loc=(math.cos(a)*1.55,hh*1.12,math.sin(a)*1.55),sc=(s,s*1.4,s),sub=2))
    for i in range(26):
        a=i/26*math.tau; P.append(prim('ico',loc=(math.cos(a)*.72,.05,math.sin(a)*.72),sc=(.2,.2,.2),sub=1))
    return fuse(P,n,.055,.5,2)
done(paint(crown('crown',11,.95,3), lambda p,n: INK2 if n.y>.45 else INK))
# --- giọt "dấu chấm" đại tướng
o = prim('ico','period',sub=4);
for v in o.data.vertices:
    if v.co.z>.55: v.co.z += (v.co.z-.55)*1.5*max(0,1-1.4*math.hypot(v.co.x,v.co.y))
displace(o,.05,1.6,3)
P=[o]
for i in range(9):
    a=i/9*math.tau; P.append(prim('ico',loc=(math.cos(a)*.8,-.62-random.random()*.35,math.sin(a)*.8),sc=(.09,.26,.09),sub=2))
done(paint(fuse(P,'period',.07,.6,2), lambda p,n: PAPER if (p-Vector((-.42,.42,.78))).length<.2 else (INK2 if n.y>.55 else INK)))
# --- đầu rồng mực (nhìn về +Z)
P=[prim('ico',loc=(0,.1,-.3),sc=(.62,.52,.75),sub=3), prim('ico',loc=(0,.08,.5),sc=(.4,.27,.62),sub=3), prim('ico',loc=(0,.3,.95),sc=(.24,.16,.2),sub=2),
   prim('ico',loc=(0,-.42,.36),rot=(16,0,0),sc=(.34,.12,.62),sub=3)]
for s in(-1,1):
    P += [prim('ico',loc=(s*.36,.46,.1),sc=(.2,.16,.26),sub=2)]
    for j in range(9):   # sừng
        t=j/8; P.append(prim('ico',loc=(s*(.3+t*.34),.5+t*.75-t*t*.1,-.45-t*.75),sc=[.13*(1-t*.75)]*3,sub=2))
    for j in range(12):  # râu
        t=j/11; P.append(prim('ico',loc=(s*(.32+math.sin(t*3)*.55),.02-t*.25+math.sin(t*7)*.12,1.0-t*1.3),sc=[.06*(1-t*.6)]*3,sub=1))
    for j in range(5):   # bờm
        P.append(prim('cone',loc=(s*(.5+.04*j),.35-.2*j,-.7),rot=(-60,s*-30,0),r1=.17,r2=0,d=.95,seg=8))
h = fuse(P,'dh',.05,.45,2); paint(h, lambda p,n: INK2 if n.y>.5 else INK)
E2=[]
for s in(-1,1):
    e=prim('ico',loc=(s*.36,.42,.3),sc=(.13,.13,.11),sub=2); paint(e,flat((1,.92,.35))); E2.append(e)
    e=prim('ico',loc=(s*.37,.42,.4),sc=(.045,.1,.04),sub=2); paint(e,flat((.9,.1,.12))); E2.append(e)
    for j in range(5):
        e=prim('cone',loc=(s*.27,-.1,.95-j*.17),rot=(180,0,0),r1=.055,r2=0,d=.22,seg=6); paint(e,flat(PAPER),False); E2.append(e)
        e=prim('cone',loc=(s*.24,-.27,.85-j*.16),r1=.05,r2=0,d=.18,seg=6); paint(e,flat(PAPER),False); E2.append(e)
done(join([h]+E2,'dragon_head'))
o=lathe('dragon_seg',[(.34,-.5),(.5,-.25),(.54,.05),(.42,.42),(.3,.55)],14)
o.data.transform(Matrix.Rotation(math.radians(90),4,'X'))
P=[o, prim('cone',loc=(0,.72,0),rot=(-28,0,0),sc=(.35,1,1),r1=.3,r2=0,d=.75,seg=6)]
done(paint(join(P,'dragon_seg'), lambda p,n: (.72,.62,.8) if p.y<-.3 else (INK2 if p.y>.35 else INK)))
# --- mây nấm đầu lâu đeo kính bảo hộ
P=[]
for i in range(26):
    a=i/26*math.tau*3.1; r=.95+.25*math.sin(i*2.3); P.append(prim('ico',loc=(math.cos(a)*r,2.5+.4*math.sin(i*1.7),math.sin(a)*r),sc=[.62+.16*math.sin(i*3.1)]*3,sub=2))
P.append(prim('ico',loc=(0,2.8,0),sc=(1.35,1,1.3),sub=3))
for i in range(16):
    a=i*2.4; t=i/15; P.append(prim('ico',loc=(math.cos(a)*.34,t*2.2,math.sin(a)*.34),sc=[.5-.1*math.sin(t*3.1)]*3,sub=2))
for i in range(18):
    a=i/18*math.tau; P.append(prim('ico',loc=(math.cos(a)*1.25,.12,math.sin(a)*1.25),sc=(.42,.3,.42),sub=2))
P += [prim('ico',loc=(0,1.75,1.05),sc=(.62,.42,.5),sub=2)]
m=fuse(P,'mk',.1,.6,2); displace(m,.08,1.7,5)
paint(m, lambda p,n: (1,.96,.7) if n.y>.5 else ((1,.7,.3) if n.y>-.1 else (.86,.36,.24)))
E2=[]
for s in(-1,1):
    e=prim('ico',loc=(s*.55,2.45,1.42),sc=(.46,.46,.22),sub=3); paint(e,flat((.12,.1,.16))); E2.append(e)
    e=prim('ico',loc=(s*.55,2.45,1.56),sc=(.36,.36,.16),sub=3); paint(e,lambda p,n:(.45,1,.55) if n.y>-.1 else (.2,.75,.4)); E2.append(e)
e=prim('cube',loc=(0,2.45,1.5),sc=(.3,.1,.1)); paint(e,flat((.12,.1,.16)),False); E2.append(e)
for i in range(6):
    e=prim('cube',loc=(-.35+i*.14,1.72,1.52),sc=(.11,.3,.08)); paint(e,flat(PAPER),False); E2.append(e)
done(join([m]+E2,'mushroom'))
# --- nón âm thanh: hơi nước quanh thân khi vượt tường âm (trục +Z)
o=lathe('sonic',[(.86,.1),(1.0,.02),(1.16,-.12),(1.24,-.24),(1.14,-.16),(.98,-.04),(.86,.1)],44)
o.data.transform(Matrix.Rotation(math.radians(90),4,'X')); displace(o,.13,3.6,2)
done(paint(o, lambda p,n: (1,1,1) if (p.x**2+p.y**2)**.5<1.05 else (1,.86,.55)))
# --- búa toà án khổng lồ: đầu búa ngang trục X, cán theo -Z, đáy đầu búa ở y=0
def cyl(loc,rot,r1,r2,d,c,seg=28,sc=(1,1,1)):
    o=prim('cone',loc=loc,rot=rot,r1=r1,r2=r2,d=d,seg=seg,sc=sc); mod(o,'BEVEL',width=.025,segments=2); return paint(o,flat(c),False)
P=[cyl((0,.62,0),(0,0,0),.52,.52,.75,WOOD)]
for s in(-1,1): P += [cyl((0,.62+s*.44,0),(0,0,0),.62,.62,.18,(.5,.2,.12)), cyl((0,.62+s*.3,0),(0,0,0),.56,.56,.08,GOLD)]
P += [cyl((0,.62,-1.55),(90,0,0),.12,.15,2.3,(.5,.2,.12)), cyl((0,.62,-2.75),(90,0,0),.2,.2,.2,GOLD), cyl((0,.62,-.56),(90,0,0),.2,.2,.14,GOLD)]
done(join(P,'gavel'))
# --- khối nhầy phản ứng
P=[prim('ico',sc=(.6,.52,.6),sub=3)]
random.seed(11)
for i in range(13):
    d=Vector((random.gauss(0,1),random.gauss(0,1),random.gauss(0,1))).normalized(); r=.55+random.random()*.55; s=.3*(1.25-r*.7)
    P += [prim('ico',loc=d*r,sc=(s,s,s),sub=2), prim('ico',loc=d*r*.7,sc=(s*.7,s*.7,s*.7),sub=1)]
done(paint(fuse(P,'goo',.06,.5,3), lambda p,n: (1,1,1) if n.y>.72 and p.y>.2 else ((.9,.9,.9) if n.y>-.2 else (.62,.62,.7))))
# --- ngôi sao nổ
def star(n,sp,seed):
    random.seed(seed); o=prim('ico',n,sub=2,r=.5); bm=bmesh.new(); bm.from_mesh(o.data)
    fs=bmesh.ops.poke(bm,faces=bm.faces[:])['verts']
    for v in fs: v.co *= random.uniform(1.0,2.6) if random.random()<sp else .95
    bm.to_mesh(o.data); bm.free(); return o
done(paint(star('star',.32,4), lambda p,n: (1,1,.86) if p.length<.62 else ((1,.8,.2) if p.length<.95 else (1,.34,.12)), False))
# --- nét cọ hình lưỡi liềm, đuôi xơ sợi
def brush(n, arc, r, w, bristles, seed, rise=0):
    random.seed(seed); vs,fs=[],[]; N=44
    for b in range(bristles):
        u=(b+.5)/bristles; end=.55+.4*math.sin(u*math.pi)+random.uniform(-.2,.05); st=random.uniform(0,.05); th=.018; base=len(vs)
        for i in range(N+1):
            t=st+(end-st)*i/N; a=-arc/2+arc*t; wid=w*(math.sin(min(1,t*1.15+.05)*math.pi*.86)**.7); rr=r+(u-.6)*wid*2; hw=wid/bristles*(1.25 if t<.55 else 1.25*(1-(t-.55)*1.7))
            hw=max(.003,hw); y=rise*t+th*math.sin(t*math.pi)*.6
            for dx,dy in((-hw,0),(0,th*.8),(hw,0),(0,-th*.5)): R=rr+dx; vs.append(G(math.sin(a)*R,y+dy,math.cos(a)*R))
        for i in range(N):
            for k in range(4): p0=base+i*4; fs.append((p0+k,p0+(k+1)%4,p0+4+(k+1)%4,p0+4+k))
    me=bpy.data.meshes.new(n); me.from_pydata(vs,[],fs); me.update(); return link(me,n)
done(paint(brush('brush',3.7,1.42,.2,7,5), lambda p,n: (.55,.32,.85) if (p.x**2+p.z**2)**.5>1.5 else (INK2 if n.y>.3 else INK)))
done(paint(brush('swirl',9.6,1.0,.2,5,8,1.5), lambda p,n: (1,1,1) if n.y>.2 else (.8,.8,.86)))
# --- sàn trồi: vành phiến vuông bật lên
P=[]; random.seed(2)
for ring,(r,cn,h) in enumerate([(.75,8,.5),(1.35,13,.75),(2.0,18,.42)]):
    for i in range(cn):
        a=i/cn*math.tau+ring*.2; s=random.uniform(.8,1.2)
        o=prim('cube',loc=(0,0,0),sc=(.34*s,h*s,.16)); o.data.transform(Matrix.Rotation(math.radians(-34),4,'X')); mod(o,'BEVEL',width=.02,segments=1)
        o.data.transform(Matrix.Translation(G(0,h*.28,r))); o.data.transform(Matrix.Rotation(a,4,'Z')); P.append(o)
done(paint(join(P,'quake'), lambda p,n: (.98,.9,.78) if n.y>.55 else (.66,.46,.4), False))
# --- đồng hồ lớp học (mặt nhìn +Z) và hai kim
P=[cyl((0,0,-.06),(90,0,0),1.12,1.12,.16,(.16,.3,.26),48), cyl((0,0,.03),(90,0,0),1.0,1.0,.06,PAPER,48)]
for i in range(60):
    a=i/60*math.tau; b=i%5==0; o=prim('cube',sc=(.05 if b else .018,.16 if b else .07,.03)); o.data.transform(Matrix.Translation(G(0,.84 if b else .9,.08))); o.data.transform(Matrix.Rotation(-a,4,'Y')); P.append(paint(o,flat(RED if i%15==0 else INK),False))
P.append(cyl((0,0,.12),(90,0,0),.07,.07,.08,RED))
done(join(P,'clock'))
for n,l,w,c in(('hand_h',.5,.07,INK),('hand_m',.78,.045,INK)):
    o=prim('cube',n,sc=(w,l,.03)); o.data.transform(Matrix.Translation(G(0,l*.42,.1))); done(paint(o,flat(c),False))
# --- viên phấn gãy đầu (dọc +Z)
o=prim('cone',seg=14,r1=.05,r2=.043,d=.5,rot=(90,0,0)); mod(o,'BEVEL',width=.008,segments=1)
done(paint(join([o],'chalk'), lambda p,n: (1.05,1.04,1) if abs(p.z)<.22 else (.86,.86,.82), False))
# --- mảnh đa diện (Shino): khối tứ diện / bát diện khung dây
def wire(n,o,t=.03): mod(o,'WIREFRAME',thickness=t,use_even_offset=True); o.name=n; o.data.name=n; return paint(o,flat((.95,.98,1)),False)
done(wire('w_ico',prim('ico',sub=1,r=1)));  done(wire('w_cube',prim('cube',s=1.4)))
done(wire('w_tet',prim('cone',seg=3,r1=1,r2=0,d=1.4))); done(wire('w_pyr',prim('cone',seg=4,r1=1,r2=0,d=1.3)))
# --- xuất
bpy.ops.object.select_all(action='DESELECT')
for o in OUT: o.data.name=o.name; o.select_set(True)
tot=sum(len(p.vertices)-2 for o in OUT for p in o.data.polygons)
os.makedirs(os.path.join(HERE,'..','src','assets','generated'),exist_ok=True)
bpy.ops.export_scene.gltf(filepath=os.path.join(HERE,'..','src','assets','generated','vfx.glb'),use_selection=True,export_yup=True,export_materials='NONE',export_vertex_color='ACTIVE',export_normals=True,export_texcoords=False,export_animations=False)
print('meshes',len(OUT),'tris',tot,{o.name:sum(len(p.vertices)-2 for p in o.data.polygons) for o in OUT})
for i,o in enumerate(OUT): o.location.x=(i%7)*4; o.location.y=(i//7)*5
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(HERE,'school_battle_vfx.blend'),compress=True)
