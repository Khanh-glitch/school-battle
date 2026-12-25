"""Đưa 130 clip lên khung xương J_Bip_* thật rồi xuất FBX (chỉ xương + animation) cho Unreal.

python3 blender/export_ue5.py <thư mục chứa shino.glb fumi.glb shibu.glb sensei.glb đã bỏ nén meshopt>
"""
import bpy, json, os, struct, sys
from mathutils import Quaternion, Vector
HERE = os.path.dirname(os.path.abspath(__file__)); SRC = sys.argv[-1]
OUT = os.path.join(HERE, '..', 'ue5', 'Animations'); os.makedirs(OUT, exist_ok=True)
raw = open(os.path.join(HERE, '..', 'public', 'game', 'moves.bin'), 'rb').read()
n = struct.unpack('<I', raw[4:8])[0]; H = json.loads(raw[8:8+n]); base = 8+n
J, S = H['joints'], H['scalars']; FR = len(J)*4+len(S)
P = {'hips':'C_Hips','spine':'C_Spine','chest':'C_Chest','neck':'C_Neck','head':'C_Head'}
for s in 'LR':
    P |= {'sh'+s:f'{s}_Shoulder','ua'+s:f'{s}_UpperArm','la'+s:f'{s}_LowerArm','ha'+s:f'{s}_Hand','ul'+s:f'{s}_UpperLeg','ll'+s:f'{s}_LowerLeg','ft'+s:f'{s}_Foot'}
# kênh co giãn -> (xương, trục dọc xương là Y của Blender)
STRETCH = dict(SR='uaR', SL='uaL', LR='ulR', LL='ulL'); UNI = dict(HD='head', FR='haR', FL='haL', TR='ftR', TL='ftL')
CAST = {'Shino':('shino','sh'),'Fumi':('fumi','fu'),'Shibu':('shibu','sb'),'Rin':('sensei','ri'),'Rei':('shino','re'),'Sensei':('sensei','se')}
def game_quat(q): return Quaternion((q[3], q[0], -q[2], q[1]))      # (x,y,z) game -> (x,-z,y) Blender
for name, (model, pre) in CAST.items():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=os.path.join(SRC, model+'.glb'), guess_original_bind_pose=False)
    arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
    for o in list(bpy.data.objects):
        if o is not arm: bpy.data.objects.remove(o)
    arm.name = 'Armature'; sc = bpy.context.scene; sc.render.fps = 30
    # tóc, váy và ngón tay để vật lý / AnimBP trong UE5 lo; giữ khung thân cho FBX nhẹ
    bpy.context.view_layer.objects.active = arm; bpy.ops.object.mode_set(mode='EDIT')
    keep = {'J_Bip_'+x for x in P.values()} | {'J_Bip_L_ToeBase','J_Bip_R_ToeBase'}
    keep |= {a.name for b in arm.data.edit_bones if b.name in keep for a in b.parent_recursive}
    for b in list(arm.data.edit_bones):
        if b.name not in keep: arm.data.edit_bones.remove(b)
    bpy.ops.object.mode_set(mode='OBJECT')
    pb = {j: arm.pose.bones['J_Bip_'+P[j]] for j in J}; toes = [arm.pose.bones[b] for b in ('J_Bip_L_ToeBase','J_Bip_R_ToeBase') if b in arm.pose.bones]
    rest = {j: b.bone.matrix_local.to_quaternion() for j, b in pb.items()}
    sole = min(b.bone.head_local.z for b in (pb['ftL'], pb['ftR'])); toe0 = min((b.bone.head_local.z for b in toes), default=0); hip0 = pb['hips'].bone.head_local.z
    for b in arm.pose.bones: b.rotation_mode = 'QUATERNION'
    arm.animation_data_create(); acts = []
    for clip, c in H['clips'].items():
        if not clip.startswith(pre+'_'): continue
        act = bpy.data.actions.new(f'{name}_{clip[3:]}'); act.use_fake_user = True; arm.animation_data.action = act; acts.append(act)
        for f in range(c['n']):
            v = struct.unpack_from('<%dh' % FR, raw, base+c['o']+f*FR*2); at = f*30/c['fps']
            sv = {k: v[len(J)*4+i]/4096 for i, k in enumerate(S)}
            for i, j in enumerate(J):
                q = game_quat([x/32767 for x in v[i*4:i*4+4]]).normalized(); r = rest[j]
                pb[j].rotation_quaternion = r.inverted() @ q @ r; pb[j].keyframe_insert('rotation_quaternion', frame=at)
            for k, j in STRETCH.items(): pb[j].scale = (1, sv[k], 1); pb[j].keyframe_insert('scale', frame=at)
            for k, j in UNI.items(): pb[j].scale = (sv[k],)*3; pb[j].keyframe_insert('scale', frame=at)
            pb['hips'].location = (0,0,0); bpy.context.view_layer.update()
            low = min([pb[j].head.z-sole for j in ('ftL','ftR')]+[b.head.z-toe0 for b in toes]); g = sv['gnd']
            z = (hip0-low)*g + sv['hy']*(1-g) + sv['y'] - hip0
            pb['hips'].location = rest['hips'].inverted() @ Vector((0,0,z)); pb['hips'].keyframe_insert('location', frame=at)
    if name == 'Shino':   # kiểm tra: mũi tên n1 phải có tay phía trước (+Y) và chân sau phía sau (-Y) ở cùng độ cao
        arm.animation_data.action = bpy.data.actions['Shino_n1']; sc.frame_set(5); bpy.context.view_layer.update()
        print('CHECK n1 hand', [round(x,2) for x in pb['haR'].head], 'rear foot', [round(x,2) for x in pb['ftR'].head], 'front foot', [round(x,2) for x in pb['ftL'].head])
    for b in arm.pose.bones: b.matrix_basis.identity()
    bpy.ops.export_scene.fbx(filepath=os.path.join(OUT, f'SB_{name}.fbx'), object_types={'ARMATURE'}, add_leaf_bones=False, bake_anim=True, bake_anim_use_all_actions=True, bake_anim_use_nla_strips=False, bake_anim_simplify_factor=0.0, axis_forward='-Z', axis_up='Y')
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(HERE, f'anim_{name.lower()}.blend'), compress=True)
    print('DONE', name, len(acts), 'actions')
