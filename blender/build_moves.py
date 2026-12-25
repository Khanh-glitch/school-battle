"""python3 blender/build_moves.py  (hoặc: blender -b -P blender/build_moves.py)"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
bpy.ops.wm.read_factory_settings(use_empty=True)
import rig, choreo_a, choreo_b
out = os.path.join(rig.HERE, '..', 'src', 'assets', 'generated', 'moves.bin')
os.makedirs(os.path.dirname(out), exist_ok=True)
h = rig.build(out)
ts = ' | '.join("'%s'" % k for k in h)
open(os.path.join(rig.HERE, '..', 'src', 'game', 'moves.gen.ts'), 'w').write(f"// Sinh tự động từ blender/build_moves.py\nexport type MoveName = {ts};\n")
