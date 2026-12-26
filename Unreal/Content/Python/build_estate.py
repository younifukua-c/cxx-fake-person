"""Create the cutaway estate in an empty world, preserving any existing artist map."""
import json
import math
import os
import sys
from pathlib import Path
import unreal as ue

sys.path.insert(0, str(Path(__file__).parent))
import estate_father
import estate_livestock

LEVEL = "/Game/Pineveil/Manor/Manor"
root = Path(os.environ["UE_PINEVEIL_OUTPUT"])
spec = json.loads((root / "Estate.json").read_text())
meshes = json.loads((root / "meshes.json").read_text())
scale = spec["unit"] * 100
depth = 2320 / math.hypot(2320, 4500)
slope = math.sqrt(1 - depth * depth)
api = ue.EditorLoadingAndSavingUtils
actors = ue.get_editor_subsystem(ue.EditorActorSubsystem)


def vector(at):
    x, up, z = at
    return ue.Vector(x * scale, z * scale, up * scale)


def place(kind, tag, pos, rotation=ue.Rotator()):
    actor = actors.spawn_actor_from_class(kind, pos, rotation)
    if not actor:
        raise RuntimeError(tag)
    actor.set_actor_label(tag)
    actor.set_editor_property("tags", ["Pineveil", tag])
    return actor


def camera(tag, x, y, width, active=False):
    position = vector((x, 4500 * depth, y / depth + 4500 * slope))
    direction = ue.MathLibrary.find_look_at_rotation(position, vector((x, 0, y / depth)))
    actor = place(ue.CameraActor, tag, position, direction)
    lens = actor.get_component_by_class(ue.CameraComponent)
    lens.set_projection_mode(ue.CameraProjectionMode.ORTHOGRAPHIC)
    lens.set_ortho_width(width * scale)
    lens.set_aspect_ratio(16 / 9)
    lens.set_editor_property("constrain_aspect_ratio", False)
    post = lens.get_editor_property("post_process_settings")
    for key, value in [("auto_exposure_method", ue.AutoExposureMethod.AEM_MANUAL),
                       ("auto_exposure_bias", .45), ("auto_exposure_apply_physical_camera_exposure", False)]:
        post.set_editor_property("override_" + key, True)
        post.set_editor_property(key, value)
    lens.set_editor_property("post_process_settings", post)
    if active:
        actor.set_editor_property("auto_activate_for_player", ue.AutoReceiveInput.PLAYER0)
    return actor


def directional(tag, yaw, pitch, rgb, intensity):
    source = place(ue.DirectionalLight, tag, ue.Vector(750, 800, 1200), ue.Rotator(yaw=yaw, pitch=pitch))
    light = source.get_component_by_class(ue.DirectionalLightComponent)
    light.set_mobility(ue.ComponentMobility.MOVABLE)
    light.set_light_color(ue.LinearColor(*rgb))
    light.set_intensity(intensity)
    light.set_cast_shadows(tag == "Cloudbreak")


def build():
    if ue.EditorAssetLibrary.does_asset_exist(LEVEL):
        raise RuntimeError("Preserving existing level " + LEVEL)
    if set(spec["pivots"]) != set(meshes):
        raise RuntimeError("Mismatched pivot and mesh manifest")
    world = api.new_blank_map(False)
    if not world:
        raise RuntimeError("No empty world")
    for name, source in meshes.items():
        mesh = ue.load_asset(source)
        if not mesh:
            raise RuntimeError(source)
        actor = place(ue.StaticMeshActor, name, vector(spec["pivots"][name]))
        part = actor.get_component_by_class(ue.StaticMeshComponent)
        part.set_mobility(ue.ComponentMobility.MOVABLE)
        part.set_static_mesh(mesh)
        if name == "FarmhouseFront":
            actor.set_actor_hidden_in_game(True)
        if name not in {"GateLeft", "GateRight", "Crank", "Cow"} and not name.startswith("Plot_"):
            part.set_mobility(ue.ComponentMobility.STATIC)
        if name in {"Pine_grove", "Understory", "Woven_rug"}:
            part.set_collision_enabled(ue.CollisionEnabled.NO_COLLISION)
    for i, bulb in enumerate(spec["lights"]):
        source = place(ue.PointLight, "Practical_%02d" % i, vector(bulb["at"]))
        light = source.get_component_by_class(ue.PointLightComponent)
        light.set_mobility(ue.ComponentMobility.MOVABLE)
        light.set_light_color(ue.LinearColor(*bulb["color"]))
        light.set_source_radius(9)
        light.set_attenuation_radius(bulb["radius"] * scale)
        light.set_intensity_units(ue.LightUnits.CANDELAS)
        light.set_intensity((scale / 100) ** 2 * bulb["power"])
    directional("Cloudbreak", 49, -54, (.64, .78, 1), 2.2)
    directional("Cloud fill", -108, -28, (.88, .81, .7), 1.85)
    directional("Sky bounce", 95, -68, (.46, .64, .98), 2.25)
    estate_father.place_father().set_actor_scale3d(ue.Vector(.88, .88, .88))
    estate_livestock.place_cow(location=(1901, 1201, -14.4))
    camera("Manor", 1000, 570, 1086, True)
    camera("Orchard", 626, 1600, 1330)
    camera("Creek", 13140, 1370, 1720)
    camera("Trail", 7070, 1270, 1520)
    camera("PaddockView", 2376, 623, 640)
    camera("Father", 900, 637, 565)
    camera("Hearth", 641, 441, 970)
    camera("Kitchen", 790, 282, 635)
    camera("Threshold", 1506, 742, 902)
    camera("Visitor", 2300, 930, 932)
    place(ue.PlayerStart, "Hall start", vector((1012, 125, 672/depth)))
    if not api.save_map(world, LEVEL):
        raise RuntimeError("Failed saving " + LEVEL)
    print("PINEVEIL saved", LEVEL, len(meshes), "meshes")


build()
