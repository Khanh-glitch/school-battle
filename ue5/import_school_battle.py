"""Chạy trong Unreal Editor (Python Editor Script Plugin). CHƯA được thử trong Editor."""
import os
import unreal

SKELETON = {  # đường dẫn Skeleton đã nhập từ model của bạn
    "Shino": "/Game/SchoolBattle/Characters/SK_Shino_Skeleton",
    "Rei": "/Game/SchoolBattle/Characters/SK_Shino_Skeleton",
    "Fumi": "/Game/SchoolBattle/Characters/SK_Fumi_Skeleton",
    "Shibu": "/Game/SchoolBattle/Characters/SK_Shibu_Skeleton",
    "Rin": "/Game/SchoolBattle/Characters/SK_Sensei_Skeleton",
    "Sensei": "/Game/SchoolBattle/Characters/SK_Sensei_Skeleton",
}
HERE = os.path.dirname(os.path.abspath(__file__))
tools = unreal.AssetToolsHelpers.get_asset_tools()
for name, path in SKELETON.items():
    skel = unreal.load_asset(path)
    if not skel:
        unreal.log_warning(f"Chưa có Skeleton cho {name}: {path}")
        continue
    ui = unreal.FbxImportUI()
    ui.import_mesh = False
    ui.import_animations = True
    ui.import_as_skeletal = True
    ui.automated_import_should_detect_type = False
    ui.mesh_type_to_import = unreal.FBXImportType.FBXIT_ANIMATION
    ui.skeleton = skel
    task = unreal.AssetImportTask()
    task.filename = os.path.join(HERE, "Animations", f"SB_{name}.fbx")
    task.destination_path = f"/Game/SchoolBattle/Anim/{name}"
    task.automated = task.save = task.replace_existing = True
    task.options = ui
    tools.import_asset_tasks([task])
    unreal.log(f"{name}: {len(task.imported_object_paths)} asset")
