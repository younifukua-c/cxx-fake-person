"""Non-destructive, seat-relative registration of the Poly Haven armchair."""
import hashlib
import math
from pathlib import Path

import unreal as ue

from daily_space import rotate, UNIT


# https://polyhaven.com/a/ArmChair_01 • CC0. The 2K glTF references the
# common binary (listed in the 4K directory) and three relative JPEGs.
SOURCE = Path("E:/temp/Pineveil/VisualSystem/Sources/ArmChair_01")
DEST = "/Game/Pineveil/Daily/Furniture/ArmChair_01_2k"
MODEL = "ArmChair_01_2k.gltf"
FILES = {
    MODEL: "fef57c24069f77767605f865332cb6b4bfa4b78352b230ce75ee66ed5566a9eb",
    "ArmChair_01.bin": "42a4206ea8bb3f7c3c1500ca3e408e084e8687cd3cc9cbf095b3344e215e0db6",
    "textures/Armchair_01_diff_2k.jpg": "d45d6f6328a924b5099deb7ed88023ab066128a376ee2d16f48149872cec47de",
    "textures/Armchair_01_nor_gl_2k.jpg": "0bce11bc21a3259e13429e65bedc1cf28d2a672fc6dde6dc86f45e8b8f8a9af4",
    "textures/Armchair_01_arm_2k.jpg": "9f5011595cfc5ba523ac385b0bf978c5e455dcf9f9fb6f53d4bfcb4159224e39",
}


def prepare():
    lib = ue.EditorAssetLibrary
    if not lib.does_directory_exist(DEST) or not lib.list_assets(DEST):
        for name, expected in FILES.items():
            if hashlib.sha256((SOURCE/name).read_bytes()).hexdigest() != expected:
                raise ValueError("Armchair source changed: "+name)
        task = ue.AssetImportTask()
        task.set_editor_property("filename", str(SOURCE/MODEL))
        task.set_editor_property("destination_path", DEST)
        task.set_editor_property("automated", True)
        task.set_editor_property("replace_existing", False)
        task.set_editor_property("save", True)
        ue.AssetToolsHelpers.get_asset_tools().import_asset_tasks([task])
    content = [ue.load_asset(path) for path in lib.list_assets(DEST)]
    mesh, = [item for item in content if isinstance(item, ue.StaticMesh)]
    textures = [item for item in content if isinstance(item, ue.Texture2D)]
    if len(textures) != 3 or not mesh.get_material(0):
        raise RuntimeError("Missing PBR channels or asset material on the armchair")
    bounds = mesh.get_bounding_box()
    size = bounds.max - bounds.min
    dimensions = (size.x, size.y, size.z)
    if math.dist(dimensions, (84.84, 76.58, 106.51)) > 1.0:
        raise RuntimeError("Unexpected chair dimensions (cm): "+str(dimensions))
    print("DAILY chair", mesh.get_path_name(), dimensions)
    return mesh


def install(editor, original, mesh):
    # The original pad center is 13 units toward the front of the seat.
    # Use its seat height and heading, not a non-uniform box fit. For this
    # source the center line 10 cm forward is 50 cm above the foot plane.
    floor = mesh.get_bounding_box().min.z
    scale = (47+11)*UNIT/(50-floor)
    yaw = -.36
    x, y = rotate(0, 13*UNIT-10*scale, yaw)
    offset = ue.Vector(5*UNIT+x, 62*UNIT+y, -floor*scale)
    chair = editor.spawn_actor_from_class(ue.StaticMeshActor, original.get_actor_location()+offset,
                                           ue.Rotator(yaw=math.degrees(yaw)))
    if not chair:
        raise RuntimeError("Cannot create fireside chair")
    chair.set_actor_label("Fireside_ArmChair_01")
    chair.set_editor_property("tags", ["Pineveil", "Fireside_ArmChair_01"])
    part = chair.static_mesh_component
    part.set_mobility(ue.ComponentMobility.MOVABLE)
    part.set_static_mesh(mesh)
    chair.set_actor_scale3d(ue.Vector(scale, scale, scale))
    if part.static_mesh != mesh:
        raise RuntimeError("Armchair not applied")
    part.set_collision_enabled(ue.CollisionEnabled.NO_COLLISION)
    part.set_mobility(ue.ComponentMobility.STATIC)
    original.set_actor_hidden_in_game(True)
    return dict(mesh=mesh.get_path_name(), scale=scale, seatCm=58*UNIT, source=FILES)
