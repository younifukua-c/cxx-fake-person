"""In-memory Dusk component probe. Never save a level or load a player slot."""
import json
import os
from pathlib import Path
import traceback
import unreal as ue

OUT = Path(os.environ["PINEVEIL_CHECK_DIR"])
ROOT = "/Game/Pineveil/Outdoors"
report = {"ok": False, "rendered": False}


def ground(actor, samples):
    if len(samples) != 4 or not (samples[0] == 0 < samples[1] < samples[2] <= 1 and
                                 0 < samples[3] < samples[2]):
        raise RuntimeError("Missing dry, onset, post-rain or drying state")
    component = actor.get_component_by_class(ue.StaticMeshComponent)
    index = component.get_material_index("PineFinish0")
    if index < 0:
        raise RuntimeError("Estate_soil has lost its ground slot")
    old = component.get_material(index)
    wet = ue.load_object(None, ROOT + "/M_Litter.M_Litter")
    if not isinstance(wet, ue.Material):
        raise RuntimeError("Missing litter surface")
    mid = component.create_dynamic_material_instance(index, wet)
    try:
        report["wetness"] = []
        for value in [*samples, 1., 0.]:
            mid.set_scalar_parameter_value("SurfaceWetness", value)
            reading = component.get_material(index).get_scalar_parameter_value("SurfaceWetness")
            if not 0 <= reading <= 1 or abs(reading-value) > .00001:
                raise RuntimeError(f"Failed to set wetness {value} on {actor.get_name()}")
            report["wetness"].append(reading)
        report["wetLimits"] = report["wetness"][-2:]
        report["wetness"] = report["wetness"][:-2]
    finally:
        component.set_material(index, old)
    if component.get_material(index) != old:
        raise RuntimeError("Ground material not restored")
    report["restored"] = old.get_path_name()


def vegetation(tagged):
    assets = ue.AssetRegistryHelpers.get_asset_registry()
    hard = ue.AssetRegistryDependencyOptions()
    hard.set_editor_property("include_hard_package_references", True)
    hard.set_editor_property("include_soft_package_references", False)
    pending, textures = {}, {}
    for tag in ("Pine_grove", "Understory", "Apple_orchard", "Garden_margin", "Kitchen_garden", "Forest_trail"):
        component = tagged[tag].get_component_by_class(ue.StaticMeshComponent)
        materials = {m.get_path_name().split(".")[0] for m in component.get_materials() if m}
        sizes = {}
        for material in materials:
            if material not in pending:
                pending[material] = list(assets.get_dependencies(material, hard) or [])
            for dep in pending[material]:
                for data in assets.get_assets_by_package_name(dep):
                    if str(data.asset_class_path.asset_name) != "Texture2D":
                        continue
                    name = str(data.package_name)
                    if name not in textures:
                        tex = data.get_asset()
                        textures[name] = [tex.blueprint_get_size_x(), tex.blueprint_get_size_y()]
                    sizes[name] = textures[name]
        report[tag] = dict(slots=len(materials), directMaps=sizes)


def support(world, center, soil):
    # The engine marks BreakHitResult as Blueprint-internal. Use the same
    # isolated collision trace as the main map check and bracket its height.
    ignored = [a for a in ue.GameplayStatics.get_all_actors_of_class(world, ue.Actor) if a != soil]
    top = center + ue.Vector(0, 0, 70)
    def intersects(z):
        return ue.SystemLibrary.line_trace_single(world, top, ue.Vector(center.x, center.y, z),
            ue.TraceTypeQuery.ECC_VISIBILITY, True, ignored, ue.DrawDebugTrace.NONE, False)
    low, high = center.z-70, top.z
    if not intersects(low):
        raise RuntimeError(f"No soil support beside paddock at {center}")
    for _ in range(15):
        mid = (low+high)/2
        if intersects(mid):
            low = mid
        else:
            high = mid
    return ue.Vector(center.x, center.y, high)


def paddock(world, tagged):
    # Sample actual physical ground beside the cow. This temporary test
    # point is never used as a design coordinate or saved in either house.
    actor = tagged["DairyCow"]
    origin = actor.get_actor_location()
    center = origin + ue.Vector(0, 145, 0)
    point = support(world, center, tagged["Estate_soil"])
    report["support"] = "Estate_soil"
    report["pointCm"] = [point.x, point.y, point.z]
    base = ROOT + "/Poultry/FarmHen/SkeletalMeshes/FarmHen"
    hen = ue.load_object(None, base + ".FarmHen")
    if not isinstance(hen, ue.SkeletalMesh):
        raise RuntimeError("Hen not available in uncooked world")
    # Exercise the already registered livestock component in this disposable
    # world. Restore its cow before exit. No authored actor is changed.
    part = actor.skeletal_mesh_component
    old_mesh = part.get_skeletal_mesh_asset()
    old_pose = actor.get_actor_transform()
    old_collision = part.get_collision_enabled()
    old_take = part.get_editor_property("animation_data").get_editor_property("anim_to_play")
    old_time = part.get_position()
    if not old_take or "graze" not in old_take.get_name().lower():
        raise RuntimeError("Unexpected paddock component")
    try:
        part.set_collision_enabled(ue.CollisionEnabled.NO_COLLISION)
        part.stop()
        part.set_skeletal_mesh_asset(hen)
        part.set_animation_mode(ue.AnimationMode.ANIMATION_SINGLE_NODE)
        actor.set_actor_transform(ue.Transform(location=point), False, True)
        if abs(actor.get_actor_location().z - point.z) > .01 or abs(actor.get_actor_transform().scale3d.z-1) > .001:
            raise RuntimeError("Poultry placement or scale does not match the support")
        if not part.does_socket_exist("Bill") or not part.get_material(0):
            raise RuntimeError("Lost poultry rig")
        report["clips"] = []
        for name in ("Peck", "Sip", "Roost"):
            clip = ue.load_object(None, base + name + ".FarmHen" + name)
            part.play_animation(clip, False)
            position = clip.get_play_length()*.5
            part.set_position(position, False)
            if not part.is_playing() or abs(part.get_position()-position) > .001:
                raise RuntimeError("Failed to start " + name)
            report["clips"].append(name)
    finally:
        part.stop()
        part.set_skeletal_mesh_asset(old_mesh)
        actor.set_actor_transform(old_pose, False, True)
        part.set_collision_enabled(old_collision)
        part.play_animation(old_take, True)
        part.set_position(old_time, False)
    if part.get_skeletal_mesh_asset() != old_mesh or not part.is_playing():
        raise RuntimeError("Failed to restore paddock")
    report["restoredCow"] = old_mesh.get_name()


try:
    world = ue.find_object(None, "/Game/Pineveil/Daily/Dusk.Dusk")
    actors = ue.GameplayStatics.get_all_actors_of_class(world, ue.Actor)
    tags = {str(t): a for a in actors for t in a.tags if str(t) != "Pineveil"}
    ground(tags["Estate_soil"], json.loads((OUT / "ecology.json").read_text())["surface"])
    vegetation(tags)
    paddock(world, tags)
    report["ok"] = True
except Exception:
    report["error"] = traceback.format_exc()
    ue.log_warning(report["error"])
finally:
    (OUT / "outdoor-world.json").write_text(json.dumps(report, indent=2), encoding="utf8")
