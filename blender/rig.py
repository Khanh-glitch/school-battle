"""Control rig cho School Battle, chạy bằng Blender (bpy).

Mỗi khớp là một Empty mang Euler theo đúng hệ trục của game, nên F-curve thật của Blender
(EXPO / BACK / ELASTIC / BOUNCE, xoay liên tục quá 360 độ, noise, lệch pha từng chi) quyết định chuyển động.
"""
import bpy, json, math, os, struct
HERE = os.path.dirname(os.path.abspath(__file__))
BASE = json.load(open(os.path.join(HERE, 'base_poses.json')))
J = ['hips','spine','chest','neck','head','shL','uaL','laL','haL','shR','uaR','laR','haR','ulL','llL','ftL','ulR','llR','ftR']
# tên ngắn -> khớp
K = dict(h='hips',s='spine',c='chest',n='neck',e='head',aL='uaL',eL='laL',wL='haL',aR='uaR',eR='laR',wR='haR',tL='ulL',kL='llL',fL='ftL',tR='ulR',kR='llR',fR='ftR',zL='shL',zR='shR')
# kênh vô hướng: nắm tay, chỉ tay, cao độ, rồi tới co giãn (smear) của tay/chân/đầu/bàn tay/bàn chân
S = ['fl','fr','ptL','ptR','y','gnd','hy','SR','SL','LR','LL','HD','FR','FL','TR','TL']
S0 = dict(fl=.3,fr=.3,ptL=0,ptR=0,y=0,gnd=1,hy=.95,SR=1,SL=1,LR=1,LL=1,HD=1,FR=1,FL=1,TR=1,TL=1)

def p(base=None, **o):
    """Tư thế = một tư thế gốc + phần chỉnh."""
    if base is None: r = dict(uaL=[6,0,74],laL=[0,-14,0],uaR=[6,0,-74],laR=[0,14,0])
    elif isinstance(base, str):
        r = {}
        for k, v in BASE[base].items():
            r[k] = (1 if v else 0) if k == 'gnd' else v
        if r.get('gnd', 1) == 1: r.pop('hy', None)
    else: r = dict(base)
    for k, v in o.items():
        r[K.get(k, k)] = list(v) if isinstance(v, (tuple, list)) else v
        if k == 'hy': r['gnd'] = 0
        if k == 'g': r['gnd'] = 1; r.pop('g', None)
    return r

def mir(q):
    o = {}
    for k, v in q.items():
        nk = {'fl':'fr','fr':'fl','SR':'SL','SL':'SR','LR':'LL','LL':'LR','FR':'FL','FL':'FR','TR':'TL','TL':'TR'}.get(k)
        if nk is None: nk = k[:-1]+('R' if k[-1]=='L' else 'L') if k[-1] in 'LR' and k not in S or k in ('ptL','ptR') else k
        o[nk] = [v[0], -v[1], -v[2]] if isinstance(v, list) else v
    return o

EASE = dict(lin=('LINEAR','AUTO'), hold=('CONSTANT','AUTO'), snap=('EXPO','EASE_IN'), out=('EXPO','EASE_OUT'), io=('SINE','EASE_IN_OUT'),
            back=('BACK','EASE_OUT'), wind=('BACK','EASE_IN'), spring=('ELASTIC','EASE_OUT'), bounce=('BOUNCE','EASE_OUT'), quad=('QUAD','EASE_OUT'), acc=('CUBIC','EASE_IN'))
CLIPS = {}
def clip(name, *keys, fps=24, loop=False, drag=None, noise=None):
    """keys: (t giây, pose, ease đi VÀO key này). drag: {khớp: giây trễ}. noise: (biên độ, chu kỳ khung, khớp...)."""
    CLIPS[name] = dict(keys=keys, fps=fps, loop=loop, drag=drag or {}, noise=noise)

FLOW = {'uaR':.035,'laR':.06,'haR':.085,'uaL':.03,'laL':.055,'haL':.08,'head':.04,'neck':.02}
FLOP = {'uaR':.05,'laR':.1,'haR':.15,'uaL':.04,'laL':.09,'haL':.14,'head':.07,'llR':.03,'llL':.03}

def curves(act, ob):
    """Blender 5: action phân lớp (slot + channelbag)."""
    # Blender 4.3 uses legacy Action.fcurves; newer versions use layered actions.
    if not hasattr(ob.animation_data, "action_slot"):
        return list(act.fcurves)
    slot = ob.animation_data.action_slot
    for l in act.layers:
        for st in l.strips:
            bag = st.channelbag(slot)
            if bag: return list(bag.fcurves)
    return []

def build(out):
    sc = bpy.context.scene
    rig = {}
    par = dict(spine='hips',chest='spine',neck='chest',head='neck',shL='chest',uaL='shL',laL='uaL',haL='laL',shR='chest',uaR='shR',laR='uaR',haR='laR',ulL='hips',llL='ulL',ftL='llL',ulR='hips',llR='ulR',ftR='llR')
    for j in J:
        o = bpy.data.objects.new('CTL_'+j, None); sc.collection.objects.link(o)
        o.empty_display_size = .06; o.rotation_mode = 'ZYX'   # = 'XYZ' nội tại của three.js
        rig[j] = o
    for a, b in par.items(): rig[a].parent = rig[b]
    data = bpy.data.objects.new('CTL_scalars', None); sc.collection.objects.link(data)
    for s in S: data[s] = float(S0[s])
    head, blob = {}, bytearray()
    for name, c in CLIPS.items():
        FR = 120.0
        for o in list(rig.values())+[data]:
            o.animation_data_clear(); o.animation_data_create()
            a = bpy.data.actions.new(f'{name}|{o.name[4:]}'); o.animation_data.action = a
        keys = c['keys']; end = keys[-1][0]
        for ki, kk in enumerate(keys):
            t, q = kk[0], kk[1]
            for j in J:
                d = c['drag'].get(j, 0) if 0 < ki and not c['loop'] else 0
                rig[j].rotation_euler = [math.radians(x) for x in q.get(j, [0,0,0])]
                rig[j].keyframe_insert('rotation_euler', frame=(t+d)*FR)
            for s in S:
                data[s] = float(q.get(s, S0[s])); data.keyframe_insert(f'["{s}"]', frame=t*FR)
        for o in list(rig.values())+[data]:
            for fc in curves(o.animation_data.action, o):
                for i, kp in enumerate(fc.keyframe_points):
                    nx = keys[i+1] if i+1 < len(keys) else None
                    e = nx[2] if nx and len(nx) > 2 else 'lin'
                    kp.interpolation, kp.easing = EASE[e]
                    if e == 'back' or e == 'wind': kp.back = 2.1
                    if e == 'spring': kp.amplitude = .0; kp.period = max(4, (nx[0]-keys[i][0])*FR*.42)
                if c['noise'] and o is not data and o.name[4:] in c['noise'][2:]:
                    m = fc.modifiers.new('NOISE'); m.strength = math.radians(c['noise'][0])*2; m.scale = c['noise'][1]*FR/60; m.phase = hash_(name+o.name+str(fc.array_index))
        n = max(1, int(round(end*c['fps'])) + (0 if c['loop'] else 1 + int(math.ceil(max(c['drag'].values(), default=0)*c['fps']))))
        head[name] = dict(o=len(blob), n=n, fps=c['fps'], loop=c['loop'])
        for f in range(n):
            fr = f/c['fps']*FR
            for j in J:
                fcs = curves(rig[j].animation_data.action, rig[j]); e = [0,0,0]
                for fc in fcs: e[fc.array_index] = fc.evaluate(fr)
                rig[j].rotation_euler = e
                q = rig[j].rotation_euler.to_quaternion()
                blob += struct.pack('<4h', *[max(-32767, min(32767, int(round(v*32767)))) for v in (q.x,q.y,q.z,q.w)])
            v = {fc.data_path[2:-2]: fc.evaluate(fr) for fc in curves(data.animation_data.action, data)}
            blob += struct.pack('<%dh' % len(S), *[int(round(max(-7.9,min(7.9,v[s]))*4096)) for s in S])
    j = json.dumps(dict(joints=J, scalars=S, clips=head)).encode()
    j += b' '*((4-len(j) % 4) % 4)
    open(out, 'wb').write(struct.pack('<4sI', b'SBMV', len(j)) + j + bytes(blob))
    print('clips', len(head), 'bytes', len(blob))
    return head

def hash_(s):
    h = 7
    for ch in s: h = (h*31+ord(ch)) % 9973
    return h/10.0
